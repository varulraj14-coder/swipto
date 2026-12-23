import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { BUSINESS_POLICY, USER_ROLES } from '../shared/constants';
import {
  CommissionStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  SettlementStatus,
  getKolkataBusinessDate,
  getKolkataDayRangeUtc,
  paiseToRupees,
} from '../shared/database';
import { SOCKET_EVENTS } from '../shared/types';
import {
  updatePartnerLocationSchema,
  verifyOtpSchema,
  verifyPickupOtpSchema,
} from '../shared/validation';
import { PrismaService } from '../prisma/prisma.module';
import { CommissionsModule, CommissionsService } from '../commissions/commissions.module';
import { DispatchModule, DispatchService } from '../dispatch/dispatch.module';
import { haversineDistanceKm } from '../checkout/checkout.module';
import { RealtimeEmitterService } from '../realtime/realtime-bus.module';
import { CurrentUser, Roles, type AuthenticatedUser } from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { serializeOrder, serializeSettlement } from '../common/serializers';

@Injectable()
export class DeliveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly commissionsService: CommissionsService,
    private readonly dispatchService: DispatchService,
    private readonly realtime: RealtimeEmitterService,
  ) {}

  async getStatus(partnerId: string) {
    const profile = await this.prisma.deliveryPartnerProfile.findUnique({
      where: { userId: partnerId },
    });
    return {
      isOnline: profile?.isOnline ?? false,
      isAvailable: profile?.isAvailable ?? false,
    };
  }

  async toggleStatus(partnerId: string, isOnline: boolean) {
    const profile = await this.prisma.deliveryPartnerProfile.upsert({
      where: { userId: partnerId },
      update: { isOnline, isAvailable: isOnline },
      create: { userId: partnerId, isOnline, isAvailable: isOnline },
    });

    if (!isOnline) {
      this.realtime.removePartnerCompletely(partnerId);
    }

    this.realtime.emitToAdmin(SOCKET_EVENTS.PARTNER_STATUS_CHANGED, {
      partnerId,
      isOnline,
    });

    if (isOnline) {
      const stuck = await this.prisma.order.findMany({
        where: {
          status: {
            in: [OrderStatus.PACKED, OrderStatus.BROADCASTING, OrderStatus.ASSIGNMENT_FAILED],
          },
          deliveryPartnerId: null,
        },
        select: { id: true },
        take: 5,
      });
      for (const o of stuck) {
        void this.dispatchService.assignDeliveryPartner(o.id);
      }
    }

    return { isOnline: profile.isOnline, isAvailable: profile.isAvailable };
  }

  async updateLocation(
    partnerId: string,
    input: { lat: number; lng: number; accuracy?: number; orderId?: string },
  ) {
    const now = new Date();
    await this.prisma.deliveryPartnerProfile.updateMany({
      where: { userId: partnerId },
      data: { currentLat: input.lat, currentLng: input.lng, lastLocationAt: now },
    });

    if (input.orderId) {
      const order = await this.prisma.order.findFirst({
        where: {
          id: input.orderId,
          deliveryPartnerId: partnerId,
          status: { in: [OrderStatus.ASSIGNED, OrderStatus.PICKED_UP, OrderStatus.ON_THE_WAY] },
        },
        include: { addressSnapshot: true },
      });
      if (order) {
        let remainingDistanceKm: number | null = null;
        if (order.addressSnapshot?.lat != null && order.addressSnapshot?.lng != null) {
          remainingDistanceKm = haversineDistanceKm(
            input.lat,
            input.lng,
            order.addressSnapshot.lat,
            order.addressSnapshot.lng,
          );
          await this.prisma.order.update({
            where: { id: order.id },
            data: { remainingDistanceKm },
          });
        }
        const payload = {
          orderId: order.id,
          partnerId,
          lat: input.lat,
          lng: input.lng,
          accuracy: input.accuracy,
          remainingDistanceKm,
          timestamp: now.toISOString(),
        };
        this.realtime.emitToOrder(order.id, SOCKET_EVENTS.LOCATION_UPDATE, payload);
        this.realtime.emitToAdmin(SOCKET_EVENTS.LOCATION_UPDATE, payload);
      }
    }

    return { success: true, timestamp: now.toISOString() };
  }

  async markArrivedAtStore(partnerId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deliveryPartnerId: partnerId, status: OrderStatus.ASSIGNED },
    });
    if (!order) throw new NotFoundException('Assigned order not found');
    const now = new Date();
    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        arrivedAtStoreAt: now,
        statusHistory: {
          create: {
            previousStatus: order.status,
            status: order.status,
            note: 'Delivery partner arrived at store',
            updatedById: partnerId,
            updatedByRole: USER_ROLES.DELIVERY_PARTNER,
          },
        },
      },
    });
    this.realtime.emitToOrder(orderId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId,
      orderNumber: order.orderNumber,
      status: order.status,
      message: 'Delivery partner arrived at the store.',
    });
    return { success: true, arrivedAtStoreAt: now.toISOString() };
  }

  async startDelivery(partnerId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, deliveryPartnerId: partnerId },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== OrderStatus.PICKED_UP && order.status !== OrderStatus.ON_THE_WAY) {
      throw new BadRequestException(`Verify pickup OTP first (current status: ${order.status})`);
    }
    const now = new Date();
    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: OrderStatus.ON_THE_WAY,
        outForDeliveryAt: order.outForDeliveryAt ?? now,
        statusHistory:
          order.status !== OrderStatus.ON_THE_WAY
            ? {
                create: {
                  previousStatus: order.status,
                  status: OrderStatus.ON_THE_WAY,
                  note: 'Delivery partner started trip to customer',
                  updatedById: partnerId,
                  updatedByRole: USER_ROLES.DELIVERY_PARTNER,
                },
              }
            : undefined,
      },
    });
    const msg = 'Your order is out for delivery!';
    this.realtime.emitToUser(order.customerId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId,
      orderNumber: order.orderNumber,
      status: OrderStatus.ON_THE_WAY,
      partnerId,
      message: msg,
    });
    this.realtime.emitToOrder(orderId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId,
      orderNumber: order.orderNumber,
      status: OrderStatus.ON_THE_WAY,
      partnerId,
      message: msg,
    });
    this.realtime.emitToAdmin(SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId,
      orderNumber: order.orderNumber,
      status: OrderStatus.ON_THE_WAY,
      partnerId,
      message: msg,
    });
    return { success: true, status: OrderStatus.ON_THE_WAY };
  }

  async markArrivedAtCustomer(partnerId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        deliveryPartnerId: partnerId,
        status: { in: [OrderStatus.PICKED_UP, OrderStatus.ON_THE_WAY] },
      },
    });
    if (!order) throw new NotFoundException('Active delivery order not found');
    const now = new Date();
    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        arrivedAtCustomerAt: now,
        statusHistory: {
          create: {
            previousStatus: order.status,
            status: order.status,
            note: 'Delivery partner arrived at customer location',
            updatedById: partnerId,
            updatedByRole: USER_ROLES.DELIVERY_PARTNER,
          },
        },
      },
    });
    this.realtime.emitToOrder(orderId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId,
      orderNumber: order.orderNumber,
      status: order.status,
      message: 'Your delivery partner has arrived!',
    });
    this.realtime.emitToUser(order.customerId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId,
      orderNumber: order.orderNumber,
      status: order.status,
      message: 'Your delivery partner has arrived! Share OTP after receiving your order.',
    });
    return { success: true, arrivedAtCustomerAt: now.toISOString() };
  }

  async getStats(partnerId: string) {
    const todayBizDate = getKolkataBusinessDate();
    const { startUtc: todayStart, endUtc: todayEnd } = getKolkataDayRangeUtc(todayBizDate);

    // Month start in Asia/Kolkata
    const monthStartBizDate = `${todayBizDate.slice(0, 7)}-01`;
    const { startUtc: monthStart } = getKolkataDayRangeUtc(monthStartBizDate);

    const [todayAgg, monthAgg, totalAgg, pendingAgg, todayCodOrders, settlement] =
      await Promise.all([
        this.prisma.commission.aggregate({
          where: {
            deliveryPartnerId: partnerId,
            creditedAt: { gte: todayStart, lte: todayEnd },
          },
          _sum: { commissionAmountPaise: true },
          _count: { id: true },
        }),
        this.prisma.commission.aggregate({
          where: {
            deliveryPartnerId: partnerId,
            creditedAt: { gte: monthStart },
          },
          _sum: { commissionAmountPaise: true },
        }),
        this.prisma.commission.aggregate({
          where: { deliveryPartnerId: partnerId },
          _sum: { commissionAmountPaise: true },
        }),
        this.prisma.commission.aggregate({
          where: { deliveryPartnerId: partnerId, status: CommissionStatus.PENDING },
          _sum: { commissionAmountPaise: true },
        }),
        this.prisma.order.findMany({
          where: {
            deliveryPartnerId: partnerId,
            status: OrderStatus.DELIVERED,
            deliveredAt: { gte: todayStart, lte: todayEnd },
            payment: { method: PaymentMethod.COD },
          },
          select: { totalPaise: true },
        }),
        this.prisma.dailySettlement.findUnique({
          where: {
            partnerId_businessDate: { partnerId, businessDate: todayBizDate },
          },
        }),
      ]);

    // Real 7-day earnings breakdown in Asia/Kolkata
    const weeklyEarnings: Array<{ day: string; earnings: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const bizDate = getKolkataBusinessDate(d);
      const { startUtc, endUtc } = getKolkataDayRangeUtc(bizDate);
      const dayAgg = await this.prisma.commission.aggregate({
        where: { deliveryPartnerId: partnerId, creditedAt: { gte: startUtc, lte: endUtc } },
        _sum: { commissionAmountPaise: true },
      });
      const label = new Intl.DateTimeFormat('en-US', {
        timeZone: BUSINESS_POLICY.BUSINESS_TIMEZONE,
        weekday: 'short',
      }).format(d);
      weeklyEarnings.push({
        day: label,
        earnings: paiseToRupees(dayAgg._sum.commissionAmountPaise ?? 0),
      });
    }

    const todayCodPaise = todayCodOrders.reduce((s, o) => s + o.totalPaise, 0);

    return {
      todayOrders: todayAgg._count.id,
      todayEarnings: paiseToRupees(todayAgg._sum.commissionAmountPaise ?? 0),
      monthEarnings: paiseToRupees(monthAgg._sum.commissionAmountPaise ?? 0),
      totalEarned: paiseToRupees(totalAgg._sum.commissionAmountPaise ?? 0),
      pendingPayout: paiseToRupees(pendingAgg._sum.commissionAmountPaise ?? 0),
      todayCodCollected: paiseToRupees(todayCodPaise),
      settlementStatus: settlement?.status ?? SettlementStatus.OPEN,
      weeklyEarnings,
    };
  }

  async getAvailableOrders(partnerId: string) {
    const orders = await this.prisma.order.findMany({
      where: {
        status: { in: [OrderStatus.BROADCASTING, OrderStatus.PACKED] },
        deliveryPartnerId: null,
        ignoredPartners: { none: { partnerId } },
      },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true } },
        items: true,
        addressSnapshot: true,
        payment: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return orders.map((o) =>
      serializeOrder(o, { includeDeliveryOtp: false, includePickupOtp: false }),
    );
  }

  async getActiveOrders(partnerId: string) {
    const orders = await this.prisma.order.findMany({
      where: {
        deliveryPartnerId: partnerId,
        status: { in: [OrderStatus.ASSIGNED, OrderStatus.PICKED_UP, OrderStatus.ON_THE_WAY] },
      },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true } },
        deliveryPartner: {
          select: {
            id: true,
            name: true,
            phone: true,
            avatar: true,
            deliveryProfile: { select: { currentLat: true, currentLng: true } },
          },
        },
        items: true,
        addressSnapshot: true,
        payment: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return orders.map((o) =>
      serializeOrder(o, { includeDeliveryOtp: false, includePickupOtp: true }),
    );
  }

  async getOrderHistory(partnerId: string, limit?: number) {
    const orders = await this.prisma.order.findMany({
      where: {
        deliveryPartnerId: partnerId,
        status: OrderStatus.DELIVERED,
      },
      include: {
        items: true,
        addressSnapshot: true,
        payment: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { deliveredAt: 'desc' },
      ...(limit ? { take: limit } : {}),
    });

    return orders.map((o) =>
      serializeOrder(o, { includeDeliveryOtp: false, includePickupOtp: false }),
    );
  }

  async getMySettlements(partnerId: string) {
    const rows = await this.prisma.dailySettlement.findMany({
      where: { partnerId },
      orderBy: { businessDate: 'desc' },
      take: 30,
    });
    return rows.map(serializeSettlement);
  }

  async verifyPickupOtp(partnerId: string, orderId: string, otp: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.deliveryPartnerId !== partnerId) {
      throw new ForbiddenException('You are not assigned to this order');
    }
    if (order.status !== OrderStatus.ASSIGNED) {
      throw new BadRequestException(`Cannot verify pickup for order in status ${order.status}`);
    }
    if (order.pickupOtpAttempts >= BUSINESS_POLICY.MAX_OTP_ATTEMPTS) {
      throw new BadRequestException('Maximum pickup OTP attempts exceeded. Contact store admin.');
    }
    if (!order.pickupOtpExpiry || new Date() > order.pickupOtpExpiry) {
      throw new BadRequestException('Pickup OTP has expired. Please contact the store.');
    }
    if (order.pickupOtp !== otp) {
      await this.prisma.order.update({
        where: { id: orderId },
        data: { pickupOtpAttempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid pickup OTP. Please try again.');
    }

    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: OrderStatus.PICKED_UP,
        pickedUpAt: new Date(),
        outForDeliveryAt: new Date(),
        pickupOtp: null,
        pickupOtpExpiry: null,
        pickupOtpAttempts: 0,
        statusHistory: {
          create: {
            previousStatus: order.status,
            status: OrderStatus.PICKED_UP,
            note: 'Order picked up by delivery partner',
            updatedById: partnerId,
            updatedByRole: USER_ROLES.DELIVERY_PARTNER,
          },
        },
      },
    });

    const msg = 'Your order has been picked up! The partner is heading to you.';
    this.realtime.emitToUser(order.customerId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: OrderStatus.PICKED_UP,
      partnerId,
      message: msg,
    });
    this.realtime.emitToOrder(order.id, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: OrderStatus.PICKED_UP,
      partnerId,
      message: msg,
    });
    this.realtime.emitToAdmin(SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: OrderStatus.PICKED_UP,
      partnerId,
      message: msg,
    });

    return { success: true, message: 'OTP verified. Order marked as picked up.' };
  }

  async verifyDelivery(partnerId: string, orderId: string, otp: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { payment: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.deliveryPartnerId !== partnerId) {
      throw new ForbiddenException('You are not assigned to this order');
    }
    if (order.status === OrderStatus.DELIVERED) {
      throw new BadRequestException('Order is already delivered');
    }
    if (order.status !== OrderStatus.PICKED_UP && order.status !== OrderStatus.ON_THE_WAY) {
      throw new BadRequestException(
        `Order must be picked up or on the way before delivery verification (current: ${order.status})`,
      );
    }
    if (order.deliveryOtpAttempts >= BUSINESS_POLICY.MAX_OTP_ATTEMPTS) {
      throw new BadRequestException('Maximum delivery OTP attempts exceeded. Contact admin.');
    }
    if (order.deliveryOtpExpiresAt && new Date() > order.deliveryOtpExpiresAt) {
      throw new BadRequestException('Delivery OTP has expired. Ask admin to regenerate it.');
    }
    if (!order.deliveryOtp || order.deliveryOtp !== otp) {
      await this.prisma.order.update({
        where: { id: orderId },
        data: { deliveryOtpAttempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid delivery OTP');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      // Guard against concurrent double-delivery completion and invalidate one-time OTP
      const updated = await tx.order.updateMany({
        where: {
          id: orderId,
          deliveryPartnerId: partnerId,
          status: { in: [OrderStatus.PICKED_UP, OrderStatus.ON_THE_WAY] },
        },
        data: {
          status: OrderStatus.DELIVERED,
          deliveredAt: new Date(),
          deliveryOtp: null,
          deliveryOtpVerifiedAt: new Date(),
          deliveryOtpAttempts: 0,
          remainingDistanceKm: 0,
        },
      });

      if (updated.count === 0) {
        throw new BadRequestException('Order delivery already completed');
      }

      await tx.orderStatusHistory.create({
        data: { orderId, status: OrderStatus.DELIVERED },
      });

      if (order.payment?.method === PaymentMethod.COD && order.payment.status !== PaymentStatus.COMPLETED) {
        await tx.payment.update({
          where: { id: order.payment.id },
          data: { status: PaymentStatus.COMPLETED, verifiedAt: new Date() },
        });
      }

      const profile = await tx.deliveryPartnerProfile.findUnique({
        where: { userId: partnerId },
      });
      const rate = profile?.commissionRate ?? BUSINESS_POLICY.DEFAULT_COMMISSION_RATE;

      const comm = await this.commissionsService.recordDeliveryCommissionTx(tx, {
        partnerId,
        orderId,
        orderTotalPaise: order.totalPaise,
        commissionRate: rate,
      });

      const activeRemaining = await tx.order.count({
        where: {
          deliveryPartnerId: partnerId,
          status: { in: [OrderStatus.ASSIGNED, OrderStatus.PICKED_UP, OrderStatus.ON_THE_WAY] },
        },
      });

      const maxOrders = profile?.maxActiveOrders ?? 1;
      await tx.deliveryPartnerProfile.updateMany({
        where: { userId: partnerId },
        data: { isAvailable: Boolean(profile?.isOnline) && activeRemaining < maxOrders },
      });

      return comm;
    });

    const msg = 'Order delivered! Enjoy your order.';
    this.realtime.emitToUser(order.customerId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: OrderStatus.DELIVERED,
      partnerId,
      message: msg,
    });
    this.realtime.emitToOrder(order.id, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: OrderStatus.DELIVERED,
      partnerId,
      message: msg,
    });
    this.realtime.emitToAdmin(SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: OrderStatus.DELIVERED,
      partnerId,
      message: msg,
    });

    return {
      success: true,
      message: 'Order delivered successfully',
      commission: paiseToRupees(result.commissionAmountPaise),
    };
  }
}

@ApiTags('Delivery')
@ApiBearerAuth()
@Roles(USER_ROLES.DELIVERY_PARTNER)
@Controller('delivery')
export class DeliveryController {
  constructor(private readonly deliveryService: DeliveryService) {}

  @Get('status')
  @ApiOperation({ summary: 'Get delivery partner online/available status' })
  getStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.deliveryService.getStatus(user.id);
  }

  @Patch('toggle-status')
  @ApiOperation({ summary: 'Toggle delivery partner online status' })
  toggleStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Body('isOnline') isOnline: boolean,
  ) {
    return this.deliveryService.toggleStatus(user.id, Boolean(isOnline));
  }

  @Patch('location')
  @ApiOperation({ summary: 'Update delivery partner GPS location' })
  updateLocation(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updatePartnerLocationSchema))
    body: { lat: number; lng: number; accuracy?: number; orderId?: string },
  ) {
    return this.deliveryService.updateLocation(user.id, body);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Get delivery partner earnings and today stats (IST)' })
  async getStats(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, stats: await this.deliveryService.getStats(user.id) };
  }

  @Get('available-orders')
  @ApiOperation({ summary: 'List orders currently available to accept' })
  async getAvailable(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, orders: await this.deliveryService.getAvailableOrders(user.id) };
  }

  @Get('active-order')
  @ApiOperation({ summary: 'List active orders assigned to this partner' })
  async getActive(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, orders: await this.deliveryService.getActiveOrders(user.id) };
  }

  @Get('orders')
  @ApiOperation({ summary: 'Get delivered order history for this partner' })
  async getOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Query('limit') limit?: string,
  ) {
    return {
      success: true,
      orders: await this.deliveryService.getOrderHistory(
        user.id,
        limit ? Number(limit) : undefined,
      ),
    };
  }

  @Get('settlements')
  @ApiOperation({ summary: 'List daily settlements for this partner' })
  async getMySettlements(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, settlements: await this.deliveryService.getMySettlements(user.id) };
  }

  @HttpCode(HttpStatus.OK)
  @Post('verify-pickup-otp')
  @ApiOperation({ summary: 'Verify store pickup OTP and mark order PICKED_UP' })
  verifyPickupOtp(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(verifyPickupOtpSchema))
    body: { orderId: string; otp: string },
  ) {
    return this.deliveryService.verifyPickupOtp(user.id, body.orderId, body.otp);
  }

  @HttpCode(HttpStatus.OK)
  @Post('order/:id/arrive-store')
  @ApiOperation({ summary: 'Mark partner arrived at dark store' })
  arriveStore(@CurrentUser() user: AuthenticatedUser, @Param('id') orderId: string) {
    return this.deliveryService.markArrivedAtStore(user.id, orderId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('order/:id/start-delivery')
  @ApiOperation({ summary: 'Mark order ON_THE_WAY after pickup' })
  startDelivery(@CurrentUser() user: AuthenticatedUser, @Param('id') orderId: string) {
    return this.deliveryService.startDelivery(user.id, orderId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('order/:id/arrive-customer')
  @ApiOperation({ summary: 'Mark partner arrived at customer drop location' })
  arriveCustomer(@CurrentUser() user: AuthenticatedUser, @Param('id') orderId: string) {
    return this.deliveryService.markArrivedAtCustomer(user.id, orderId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('order/:id/verify-delivery')
  @ApiOperation({ summary: 'Verify customer delivery OTP, complete delivery, and credit commission' })
  verifyDelivery(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') orderId: string,
    @Body(new ZodValidationPipe(verifyOtpSchema)) body: { otp: string },
  ) {
    return this.deliveryService.verifyDelivery(user.id, orderId, body.otp);
  }
}

@Module({
  imports: [CommissionsModule, DispatchModule],
  controllers: [DeliveryController],
  providers: [DeliveryService],
  exports: [DeliveryService],
})
export class DeliveryModule {}
