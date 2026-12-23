import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'node:crypto';
import { BUSINESS_POLICY, USER_ROLES, type OrderStatusType } from '../shared/constants';
import {
  CommissionStatus,
  OrderStatus,
  PaymentStatus,
  Prisma,
  UserRole,
  getKolkataBusinessDate,
  getKolkataDayRangeUtc,
  paiseToRupees,
} from '../shared/database';
import { SOCKET_EVENTS } from '../shared/types';
import { createDeliveryPartnerSchema, updateOrderStatusSchema } from '../shared/validation';
import { PrismaService } from '../prisma/prisma.module';
import { DispatchModule, DispatchService } from '../dispatch/dispatch.module';
import { OrdersModule, OrdersService } from '../orders/orders.module';
import { RealtimeEmitterService } from '../realtime/realtime-bus.module';
import { Roles } from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  serializeCommission,
  serializeOrder,
  serializeProduct,
  serializeUser,
} from '../common/serializers';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatchService: DispatchService,
    private readonly ordersService: OrdersService,
    private readonly realtime: RealtimeEmitterService,
  ) {}

  async getAllOrders(query: {
    status?: string;
    paymentStatus?: string;
    from?: string;
    to?: string;
    search?: string;
    page?: string;
    limit?: string;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const where: Prisma.OrderWhereInput = {};

    if (query.status && query.status !== 'All') {
      where.status = query.status.toUpperCase() as OrderStatus;
    }
    if (query.paymentStatus && query.paymentStatus !== 'All') {
      where.payment = { status: query.paymentStatus.toUpperCase() as PaymentStatus };
    }
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }
    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { orderNumber: { contains: q, mode: 'insensitive' } },
        { customer: { name: { contains: q, mode: 'insensitive' } } },
        { customer: { phone: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [orders, total, paymentSummary] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          customer: { select: { id: true, name: true, phone: true, email: true } },
          deliveryPartner: {
            select: {
              id: true,
              name: true,
              phone: true,
              avatar: true,
              deliveryProfile: {
                select: {
                  currentLat: true,
                  currentLng: true,
                  lastLocationAt: true,
                  vehicleType: true,
                  vehicleNumber: true,
                  ratingAvg: true,
                  ratingCount: true,
                },
              },
            },
          },
          items: true,
          addressSnapshot: true,
          payment: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
          rating: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.order.count({ where }),
      this.prisma.payment.groupBy({
        by: ['status'],
        _sum: { amountPaise: true },
        _count: { id: true },
      }),
    ]);

    const verifiedRevenuePaise =
      paymentSummary.find((p) => p.status === PaymentStatus.COMPLETED)?._sum.amountPaise ?? 0;
    const pendingPaymentsCount =
      paymentSummary.find((p) => p.status === PaymentStatus.PENDING)?._count.id ?? 0;
    const failedPaymentsCount =
      paymentSummary.find((p) => p.status === PaymentStatus.FAILED)?._count.id ?? 0;

    return {
      orders: orders.map((o) =>
        serializeOrder(o, { includeDeliveryOtp: true, includePickupOtp: true }),
      ),
      totalPages: Math.max(1, Math.ceil(total / limit)),
      currentPage: page,
      total,
      paymentStats: {
        verifiedRevenue: paiseToRupees(verifiedRevenuePaise),
        pendingCount: pendingPaymentsCount,
        failedCount: failedPaymentsCount,
      },
    };
  }

  async startPackingOrder(orderId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== OrderStatus.PLACED && order.status !== OrderStatus.PAYMENT_VERIFIED) {
      throw new BadRequestException(`Cannot start packing order with status: ${order.status}`);
    }

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: OrderStatus.PACKING,
        statusHistory: {
          create: {
            previousStatus: order.status,
            status: OrderStatus.PACKING,
            note: 'Store staff started packing items',
            updatedByRole: USER_ROLES.ADMIN,
          },
        },
      },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true } },
        items: true,
        addressSnapshot: true,
        payment: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        rating: true,
      },
    });

    const msg = 'Store staff is packing your items!';
    this.realtime.emitToUser(updated.customerId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: OrderStatus.PACKING,
      message: msg,
    });
    this.realtime.emitToOrder(updated.id, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: OrderStatus.PACKING,
      message: msg,
    });
    this.realtime.emitToAdmin(SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: OrderStatus.PACKING,
      message: msg,
    });

    return serializeOrder(updated, { includeDeliveryOtp: true, includePickupOtp: true });
  }

  async packOrder(orderId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    if (
      order.status !== OrderStatus.PLACED &&
      order.status !== OrderStatus.PAYMENT_VERIFIED &&
      order.status !== OrderStatus.PACKING
    ) {
      throw new BadRequestException(`Cannot pack order with status: ${order.status}`);
    }

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: OrderStatus.PACKED,
        statusHistory: {
          create: {
            previousStatus: order.status,
            status: OrderStatus.PACKED,
            note: 'Order packed and ready for pickup',
            updatedByRole: USER_ROLES.ADMIN,
          },
        },
      },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true } },
        items: true,
        addressSnapshot: true,
        payment: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        rating: true,
      },
    });

    this.realtime.emitToOrder(updated.id, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: OrderStatus.PACKED,
      message: 'Your order is packed! Finding a delivery partner...',
    });

    void this.dispatchService.assignDeliveryPartner(updated.id);

    return serializeOrder(updated, { includeDeliveryOtp: true, includePickupOtp: true });
  }

  async assignPartnerManually(orderId: string, partnerId: string) {
    const [order, partner] = await Promise.all([
      this.prisma.order.findUnique({
        where: { id: orderId },
        include: { items: true, addressSnapshot: true },
      }),
      this.prisma.user.findFirst({
        where: { id: partnerId, role: UserRole.DELIVERY_PARTNER, isActive: true },
        include: { deliveryProfile: true },
      }),
    ]);

    if (!order || !partner) throw new NotFoundException('Order or Delivery Partner not found');

    const previousPartnerId = order.deliveryPartnerId;
    const pickupOtp = crypto.randomInt(1000, 10000).toString();
    const pickupOtpExpiry = new Date(
      Date.now() + BUSINESS_POLICY.PICKUP_OTP_TTL_MINUTES * 60 * 1000,
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.order.update({
        where: { id: orderId },
        data: {
          deliveryPartnerId: partnerId,
          status: OrderStatus.ASSIGNED,
          pickupOtp,
          pickupOtpExpiry,
          pickupOtpAttempts: 0,
          statusHistory: {
            create: {
              previousStatus: order.status,
              status: OrderStatus.ASSIGNED,
              note:
                previousPartnerId && previousPartnerId !== partnerId
                  ? 'Delivery partner reassigned by admin'
                  : 'Assigned by admin',
              updatedByRole: USER_ROLES.ADMIN,
            },
          },
        },
        include: {
          customer: { select: { id: true, name: true, phone: true, email: true } },
          deliveryPartner: {
            select: {
              id: true,
              name: true,
              phone: true,
              avatar: true,
              deliveryProfile: {
                select: {
                  currentLat: true,
                  currentLng: true,
                  lastLocationAt: true,
                  vehicleType: true,
                  vehicleNumber: true,
                  ratingAvg: true,
                  ratingCount: true,
                },
              },
            },
          },
          items: true,
          addressSnapshot: true,
          payment: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
          rating: true,
        },
      });

      if (previousPartnerId && previousPartnerId !== partnerId) {
        const prevProfile = await tx.deliveryPartnerProfile.findUnique({
          where: { userId: previousPartnerId },
        });
        if (prevProfile) {
          const prevActive = await tx.order.count({
            where: {
              deliveryPartnerId: previousPartnerId,
              status: { in: [OrderStatus.ASSIGNED, OrderStatus.PICKED_UP, OrderStatus.ON_THE_WAY] },
            },
          });
          await tx.deliveryPartnerProfile.update({
            where: { userId: previousPartnerId },
            data: { isAvailable: prevProfile.isOnline && prevActive < prevProfile.maxActiveOrders },
          });
        }
      }

      const activeCount = await tx.order.count({
        where: {
          deliveryPartnerId: partnerId,
          status: { in: [OrderStatus.ASSIGNED, OrderStatus.PICKED_UP, OrderStatus.ON_THE_WAY] },
        },
      });
      const maxOrders = partner.deliveryProfile?.maxActiveOrders ?? 1;
      await tx.deliveryPartnerProfile.updateMany({
        where: { userId: partnerId },
        data: { isAvailable: Boolean(partner.deliveryProfile?.isOnline) && activeCount < maxOrders },
      });

      return saved;
    });

    this.dispatchService.clearRetry(orderId);

    const rate = partner.deliveryProfile?.commissionRate ?? BUSINESS_POLICY.DEFAULT_COMMISSION_RATE;
    const totalRupees = paiseToRupees(order.totalPaise);

    this.realtime.emitToPartner(partner.id, SOCKET_EVENTS.ORDER_NEW_REQUEST, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      itemCount: order.items.reduce((s, i) => s + i.quantity, 0),
      totalAmount: totalRupees,
      commission: Math.round(totalRupees * rate * 100) / 100,
      pickupAddress: BUSINESS_POLICY.DEFAULT_STORE_LOCATION.name,
      deliveryLocality: order.addressSnapshot?.city ?? 'Customer Location',
    });

    this.realtime.emitToOrder(updated.id, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: OrderStatus.ASSIGNED,
      partnerId: partner.id,
      partnerName: partner.name,
      message: `Delivery partner assigned! ${partner.name} is on the way.`,
    });
    this.realtime.emitToUser(updated.customerId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: OrderStatus.ASSIGNED,
      partnerId: partner.id,
      partnerName: partner.name,
      message: `Delivery partner assigned! ${partner.name} is on the way.`,
    });
    this.realtime.emitToAdmin(SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: OrderStatus.ASSIGNED,
      partnerId: partner.id,
      partnerName: partner.name,
      pickupOtp,
      pickupOtpExpiry: pickupOtpExpiry.toISOString(),
      message: 'Partner manually assigned',
    });

    return serializeOrder(updated, { includeDeliveryOtp: true, includePickupOtp: true });
  }

  async verifyPaymentAdmin(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { payment: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: OrderStatus.PAYMENT_VERIFIED,
        payment: {
          update: { status: PaymentStatus.COMPLETED, verifiedAt: new Date() },
        },
        statusHistory: { create: { status: OrderStatus.PAYMENT_VERIFIED } },
      },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true } },
        items: true,
        addressSnapshot: true,
        payment: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });

    const msg = "Payment confirmed! We're packing your order.";
    this.realtime.emitToUser(updated.customerId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: OrderStatus.PAYMENT_VERIFIED,
      message: msg,
    });
    this.realtime.emitToAdmin(SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: OrderStatus.PAYMENT_VERIFIED,
      message: msg,
    });

    return serializeOrder(updated, { includeDeliveryOtp: true, includePickupOtp: true });
  }

  async getDeliveryPartners() {
    const partners = await this.prisma.user.findMany({
      where: { role: UserRole.DELIVERY_PARTNER },
      include: { deliveryProfile: true },
      orderBy: { createdAt: 'desc' },
    });
    return partners.map((p) => serializeUser(p, true));
  }

  async createDeliveryPartner(input: {
    name: string;
    email: string;
    phone: string;
    password: string;
    vehicleType?: string;
    vehicleNumber?: string;
    licenseNumber?: string;
    maxActiveOrders: number;
    commissionRate: number;
    bankDetails?: { holderName?: string; accountNo?: string; ifsc?: string };
  }) {
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email: input.email }, { phone: input.phone }] },
    });
    if (existing) throw new ConflictException('Partner already exists with this email or phone');

    const passwordHash = await bcrypt.hash(input.password, 10);
    const created = await this.prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone,
        passwordHash,
        role: UserRole.DELIVERY_PARTNER,
        deliveryProfile: {
          create: {
            vehicleType: input.vehicleType ?? null,
            vehicleNumber: input.vehicleNumber ?? null,
            licenseNumber: input.licenseNumber ?? null,
            maxActiveOrders: input.maxActiveOrders,
            commissionRate: input.commissionRate,
            bankHolderName: input.bankDetails?.holderName ?? null,
            bankAccountNo: input.bankDetails?.accountNo ?? null,
            bankIfsc: input.bankDetails?.ifsc ?? null,
          },
        },
      },
      include: { deliveryProfile: true },
    });

    return serializeUser(created, true);
  }

  async getPartnerDetails(partnerId: string) {
    const partner = await this.prisma.user.findFirst({
      where: { id: partnerId, role: UserRole.DELIVERY_PARTNER },
      include: { deliveryProfile: true },
    });
    if (!partner) throw new NotFoundException('Delivery partner not found');

    const commissions = await this.prisma.commission.findMany({
      where: { deliveryPartnerId: partnerId },
      include: { order: { select: { orderNumber: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return {
      partner: serializeUser(partner, true),
      commissions: commissions.map(serializeCommission),
    };
  }

  async updatePartnerDetails(
    partnerId: string,
    body: {
      name?: string;
      phone?: string;
      vehicleType?: string;
      vehicleNumber?: string;
      licenseNumber?: string;
      commissionRate?: number;
      maxActiveOrders?: number;
      bankDetails?: { holderName?: string; accountNo?: string; ifsc?: string };
    },
  ) {
    const partner = await this.prisma.user.findFirst({
      where: { id: partnerId, role: UserRole.DELIVERY_PARTNER },
      include: { deliveryProfile: true },
    });
    if (!partner) throw new NotFoundException('Delivery partner not found');

    const updated = await this.prisma.user.update({
      where: { id: partnerId },
      data: {
        ...(body.name ? { name: body.name } : {}),
        ...(body.phone ? { phone: body.phone } : {}),
        deliveryProfile: {
          upsert: {
            create: {
              vehicleType: body.vehicleType ?? null,
              vehicleNumber: body.vehicleNumber ?? null,
              licenseNumber: body.licenseNumber ?? null,
              commissionRate: body.commissionRate ?? BUSINESS_POLICY.DEFAULT_COMMISSION_RATE,
              maxActiveOrders: body.maxActiveOrders ?? 1,
              bankHolderName: body.bankDetails?.holderName ?? null,
              bankAccountNo: body.bankDetails?.accountNo ?? null,
              bankIfsc: body.bankDetails?.ifsc ?? null,
            },
            update: {
              ...(body.vehicleType !== undefined ? { vehicleType: body.vehicleType } : {}),
              ...(body.vehicleNumber !== undefined ? { vehicleNumber: body.vehicleNumber } : {}),
              ...(body.licenseNumber !== undefined ? { licenseNumber: body.licenseNumber } : {}),
              ...(body.commissionRate !== undefined
                ? { commissionRate: Number(body.commissionRate) }
                : {}),
              ...(body.maxActiveOrders !== undefined
                ? { maxActiveOrders: Number(body.maxActiveOrders) }
                : {}),
              ...(body.bankDetails?.holderName
                ? { bankHolderName: body.bankDetails.holderName }
                : {}),
              ...(body.bankDetails?.accountNo
                ? { bankAccountNo: body.bankDetails.accountNo }
                : {}),
              ...(body.bankDetails?.ifsc ? { bankIfsc: body.bankDetails.ifsc } : {}),
            },
          },
        },
      },
      include: { deliveryProfile: true },
    });

    return serializeUser(updated, true);
  }

  async creditCommission(commissionId: string) {
    const existing = await this.prisma.commission.findUnique({ where: { id: commissionId } });
    if (!existing) throw new NotFoundException('Commission record not found');
    if (existing.status === CommissionStatus.CREDITED) {
      return serializeCommission(existing);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const c = await tx.commission.update({
        where: { id: commissionId },
        data: { status: CommissionStatus.CREDITED, creditedAt: new Date() },
      });
      await tx.deliveryPartnerProfile.updateMany({
        where: { userId: c.deliveryPartnerId },
        data: {
          walletBalancePaise: { increment: c.commissionAmountPaise },
          totalEarningsPaise: { increment: c.commissionAmountPaise },
        },
      });
      return c;
    });

    return serializeCommission(updated);
  }

  async bulkCreditCommissions(partnerId: string) {
    await this.prisma.$transaction(async (tx) => {
      const pending = await tx.commission.findMany({
        where: { deliveryPartnerId: partnerId, status: CommissionStatus.PENDING },
      });
      if (pending.length === 0) return;

      const sumPaise = pending.reduce((s, c) => s + c.commissionAmountPaise, 0);
      await tx.commission.updateMany({
        where: { deliveryPartnerId: partnerId, status: CommissionStatus.PENDING },
        data: { status: CommissionStatus.CREDITED, creditedAt: new Date() },
      });
      await tx.deliveryPartnerProfile.updateMany({
        where: { userId: partnerId },
        data: {
          walletBalancePaise: { increment: sumPaise },
          totalEarningsPaise: { increment: sumPaise },
        },
      });
    });
    return { success: true };
  }

  async getDashboardStats() {
    const [
      revenueAgg,
      totalOrders,
      activeOrders,
      deliveredOrders,
      cancelledOrders,
      lowStockProducts,
      onlinePartners,
      totalCustomers,
      lowStock,
    ] = await Promise.all([
      this.prisma.order.aggregate({
        where: { payment: { status: PaymentStatus.COMPLETED } },
        _sum: { totalPaise: true },
      }),
      this.prisma.order.count(),
      this.prisma.order.count({
        where: { status: { notIn: [OrderStatus.DELIVERED, OrderStatus.CANCELLED] } },
      }),
      this.prisma.order.count({ where: { status: OrderStatus.DELIVERED } }),
      this.prisma.order.count({ where: { status: OrderStatus.CANCELLED } }),
      this.prisma.product.count({ where: { isActive: true, stock: { lte: 10 } } }),
      this.prisma.deliveryPartnerProfile.count({ where: { isOnline: true } }),
      this.prisma.user.count({ where: { role: UserRole.CUSTOMER } }),
      this.prisma.product.findMany({
        where: { isActive: true, stock: { lte: 10 } },
        include: { category: true, images: { orderBy: { sortOrder: 'asc' } } },
        orderBy: { stock: 'asc' },
        take: 6,
      }),
    ]);

    const finalized = deliveredOrders + cancelledOrders;
    const fulfillmentRate =
      finalized > 0 ? Math.round((deliveredOrders / finalized) * 1000) / 10 : null;

    // Real 7-day revenue series in Asia/Kolkata
    const weeklyRevenue: Array<{ name: string; revenue: number; orders: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
      const bizDate = getKolkataBusinessDate(d);
      const { startUtc, endUtc } = getKolkataDayRangeUtc(bizDate);
      const dayAgg = await this.prisma.order.aggregate({
        where: {
          createdAt: { gte: startUtc, lte: endUtc },
          status: { not: OrderStatus.CANCELLED },
        },
        _sum: { totalPaise: true },
        _count: { id: true },
      });
      const label = new Intl.DateTimeFormat('en-US', {
        timeZone: BUSINESS_POLICY.BUSINESS_TIMEZONE,
        weekday: 'short',
      }).format(d);
      weeklyRevenue.push({
        name: label,
        revenue: paiseToRupees(dayAgg._sum.totalPaise ?? 0),
        orders: dayAgg._count.id,
      });
    }

    return {
      totalRevenue: paiseToRupees(revenueAgg._sum.totalPaise ?? 0),
      totalOrders,
      activeOrders,
      deliveredOrders,
      cancelledOrders,
      fulfillmentRate,
      lowStockProducts,
      onlinePartners,
      totalCustomers,
      weeklyRevenue,
      lowStock: lowStock.map(serializeProduct),
    };
  }

  async getAnalytics(range = '30d') {
    const rangeDays = Math.min(365, Math.max(1, parseInt(range, 10) || 30));
    const startDate = new Date(Date.now() - rangeDays * 24 * 60 * 60 * 1000);

    const [ordersInRange, newCustomers, statusGroups, topProducts] = await Promise.all([
      this.prisma.order.findMany({
        where: { createdAt: { gte: startDate } },
        include: { payment: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.user.count({
        where: { role: UserRole.CUSTOMER, createdAt: { gte: startDate } },
      }),
      this.prisma.order.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
      this.prisma.product.findMany({
        where: { isActive: true },
        include: { category: true, images: { orderBy: { sortOrder: 'asc' } } },
        orderBy: { soldCount: 'desc' },
        take: 5,
      }),
    ]);

    const completedOrders = ordersInRange.filter(
      (o) => o.payment?.status === PaymentStatus.COMPLETED || o.status === OrderStatus.DELIVERED,
    );
    const netSalesPaise = completedOrders.reduce((s, o) => s + o.totalPaise, 0);
    const deliveredCount = ordersInRange.filter((o) => o.status === OrderStatus.DELIVERED).length;
    const cancelledCount = ordersInRange.filter((o) => o.status === OrderStatus.CANCELLED).length;
    const finalized = deliveredCount + cancelledCount;

    const byDay = new Map<string, { revenuePaise: number; orders: number }>();
    for (const o of ordersInRange) {
      if (o.status === OrderStatus.CANCELLED) continue;
      const bizDate = getKolkataBusinessDate(o.createdAt);
      const current = byDay.get(bizDate) ?? { revenuePaise: 0, orders: 0 };
      current.revenuePaise += o.totalPaise;
      current.orders += 1;
      byDay.set(bizDate, current);
    }

    const revenueOverTime = [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, val]) => ({
        date,
        revenue: paiseToRupees(val.revenuePaise),
        orders: val.orders,
      }));

    return {
      rangeDays,
      netSales: paiseToRupees(netSalesPaise),
      totalOrders: ordersInRange.length,
      newCustomers,
      avgOrderValue:
        completedOrders.length > 0
          ? Math.round(paiseToRupees(netSalesPaise) / completedOrders.length)
          : 0,
      fulfillmentRate:
        finalized > 0 ? Math.round((deliveredCount / finalized) * 1000) / 10 : null,
      revenueOverTime,
      ordersByStatus: statusGroups.map((g) => ({ name: g.status, value: g._count.id })),
      topProducts: topProducts.map(serializeProduct),
    };
  }
}

@ApiTags('Admin')
@ApiBearerAuth()
@Roles(USER_ROLES.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly ordersService: OrdersService,
  ) {}

  @Get('orders')
  @ApiOperation({ summary: 'List all orders with pagination and filters' })
  async getAllOrders(@Query() query: Record<string, string | undefined>) {
    return { success: true, ...(await this.adminService.getAllOrders(query)) };
  }

  @Patch('orders/:id/status')
  @ApiOperation({ summary: 'Update order status (admin)' })
  async updateStatus(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateOrderStatusSchema))
    body: { status: OrderStatusType },
  ) {
    const order = await this.ordersService.updateOrderStatus(
      { id: 'admin', email: 'admin', role: USER_ROLES.ADMIN, name: 'Admin' },
      id,
      body.status,
    );
    return { success: true, order };
  }

  @Patch('orders/:id/start-packing')
  @ApiOperation({ summary: 'Mark order as PACKING (store staff started preparing)' })
  async startPackingOrder(@Param('id') id: string) {
    return { success: true, order: await this.adminService.startPackingOrder(id) };
  }

  @Patch('orders/:id/pack')
  @ApiOperation({ summary: 'Pack order and broadcast to available delivery partners' })
  async packOrder(@Param('id') id: string) {
    return { success: true, order: await this.adminService.packOrder(id) };
  }

  @Patch('orders/:id/assign')
  @ApiOperation({ summary: 'Manually assign delivery partner to an order' })
  async assignPartner(@Param('id') id: string, @Body('partnerId') partnerId: string) {
    return { success: true, order: await this.adminService.assignPartnerManually(id, partnerId) };
  }

  @Patch('payments/:id/verify')
  @ApiOperation({ summary: 'Manually verify payment on an order (admin)' })
  async verifyPayment(@Param('id') id: string) {
    return { success: true, order: await this.adminService.verifyPaymentAdmin(id) };
  }

  @Get('delivery-partners')
  @ApiOperation({ summary: 'List all delivery partners' })
  async getDeliveryPartners() {
    return { success: true, partners: await this.adminService.getDeliveryPartners() };
  }

  @Post('delivery-partners')
  @ApiOperation({ summary: 'Create a delivery partner account (admin)' })
  async createDeliveryPartner(
    @Body(new ZodValidationPipe(createDeliveryPartnerSchema))
    body: {
      name: string;
      email: string;
      phone: string;
      password: string;
      vehicleType?: string;
      vehicleNumber?: string;
      licenseNumber?: string;
      maxActiveOrders: number;
      commissionRate: number;
      bankDetails?: { holderName?: string; accountNo?: string; ifsc?: string };
    },
  ) {
    return { success: true, partner: await this.adminService.createDeliveryPartner(body) };
  }

  @Get('delivery-partners/:id')
  @ApiOperation({ summary: 'Get delivery partner details & commissions' })
  async getPartnerDetails(@Param('id') id: string) {
    return { success: true, ...(await this.adminService.getPartnerDetails(id)) };
  }

  @Patch('delivery-partners/:id')
  @ApiOperation({ summary: 'Update delivery partner profile and commission rate' })
  async updatePartnerDetails(
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      phone?: string;
      vehicleType?: string;
      vehicleNumber?: string;
      licenseNumber?: string;
      commissionRate?: number;
      maxActiveOrders?: number;
      bankDetails?: { holderName?: string; accountNo?: string; ifsc?: string };
    },
  ) {
    return { success: true, partner: await this.adminService.updatePartnerDetails(id, body) };
  }

  @Patch('commissions/:id/credit')
  @ApiOperation({ summary: 'Credit a single pending commission' })
  async creditCommission(@Param('id') id: string) {
    return { success: true, commission: await this.adminService.creditCommission(id) };
  }

  @Patch('commissions/bulk-credit/:partnerId')
  @ApiOperation({ summary: 'Bulk credit all pending commissions for a partner' })
  async bulkCredit(@Param('partnerId') partnerId: string) {
    return this.adminService.bulkCreditCommissions(partnerId);
  }

  @Get('dashboard/stats')
  @ApiOperation({ summary: 'Get live dashboard stats and low stock alerts' })
  async getDashboardStats() {
    return { success: true, stats: await this.adminService.getDashboardStats() };
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Get live business analytics over time range' })
  async getAnalytics(@Query('range') range?: string) {
    return { success: true, ...(await this.adminService.getAnalytics(range)) };
  }
}

@Module({
  imports: [DispatchModule, OrdersModule],
  controllers: [AdminController],
  providers: [AdminService],
  exports: [AdminService],
})
export class AdminModule {}
