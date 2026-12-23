import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Global,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as crypto from 'node:crypto';
import { z } from 'zod';
import { USER_ROLES } from '../shared/constants';
import { OrderStatus, PaymentMethod, PaymentStatus, UserRole } from '../shared/database';
import { SOCKET_EVENTS, type AppNotificationDto, type OrderChatMessageDto } from '../shared/types';
import { createOrderRatingSchema, orderChatMessageSchema } from '../shared/validation';
import { PrismaService } from '../prisma/prisma.module';
import { RealtimeEmitterService } from '../realtime/realtime-bus.module';
import { CheckoutModule, CheckoutService } from '../checkout/checkout.module';
import { CommissionsModule, CommissionsService } from '../commissions/commissions.module';
import { CurrentUser, Roles, type AuthenticatedUser } from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { serializeOrder, serializeUser } from '../common/serializers';

const updateEtaSchema = z.object({
  estimatedDeliveryMinutes: z.number().int().min(1).max(300),
  note: z.string().trim().max(200).optional(),
});

const exceptionCompleteSchema = z.object({
  reason: z.string().trim().min(5, 'Mandatory reason is required').max(300),
});

const refundUpdateSchema = z.object({
  refundStatus: z.enum(['PENDING_INITIATION', 'INITIATED', 'COMPLETED', 'FAILED']),
  refundReference: z.string().trim().max(120).optional().nullable(),
  note: z.string().trim().max(250).optional(),
});

@Injectable()
export class TrackingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeEmitterService,
    private readonly checkoutService: CheckoutService,
    private readonly commissionsService: CommissionsService,
  ) {}

  async createNotification(input: {
    userId: string;
    orderId?: string | null;
    campaignId?: string | null;
    category?: string;
    title: string;
    message: string;
    image?: string | null;
    ctaLabel?: string | null;
    destinationUrl?: string | null;
    type?: string;
  }): Promise<AppNotificationDto> {
    const inferredCategory =
      input.category ??
      (input.type === 'REFUND' || input.type === 'PAYMENT'
        ? 'Payments'
        : input.type === 'OFFER' || input.type === 'PROMO'
          ? 'Offers'
          : 'Orders');
    const row = await this.prisma.appNotification.create({
      data: {
        userId: input.userId,
        orderId: input.orderId ?? null,
        campaignId: input.campaignId ?? null,
        category: inferredCategory,
        title: input.title,
        message: input.message,
        image: input.image ?? null,
        ctaLabel: input.ctaLabel ?? null,
        destinationUrl: input.destinationUrl ?? null,
        type: input.type ?? 'ORDER',
      },
    });
    const dto: AppNotificationDto = {
      id: row.id,
      orderId: row.orderId,
      campaignId: row.campaignId,
      category: row.category,
      title: row.title,
      message: row.message,
      image: row.image,
      ctaLabel: row.ctaLabel,
      destinationUrl: row.destinationUrl,
      type: row.type,
      isRead: row.isRead,
      createdAt: row.createdAt.toISOString(),
    };
    this.realtime.emitToUser(input.userId, SOCKET_EVENTS.ORDER_NOTIFICATION, dto);
    return dto;
  }

  async getMyNotifications(userId: string, category?: string): Promise<AppNotificationDto[]> {
    const where =
      category && category !== 'All' && category !== 'all'
        ? { userId, category }
        : { userId };
    const rows = await this.prisma.appNotification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map((r) => ({
      id: r.id,
      orderId: r.orderId,
      campaignId: r.campaignId,
      category: r.category,
      title: r.title,
      message: r.message,
      image: r.image,
      ctaLabel: r.ctaLabel,
      destinationUrl: r.destinationUrl,
      type: r.type,
      isRead: r.isRead,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async getUnreadNotificationCount(userId: string): Promise<number> {
    return this.prisma.appNotification.count({
      where: { userId, isRead: false },
    });
  }

  async markAllNotificationsRead(userId: string) {
    await this.prisma.appNotification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { success: true };
  }

  async markNotificationRead(userId: string, id: string) {
    const existing = await this.prisma.appNotification.findFirst({
      where: { id, userId },
      select: { id: true, campaignId: true, isRead: true },
    });
    if (existing && !existing.isRead) {
      await this.prisma.appNotification.update({
        where: { id },
        data: { isRead: true },
      });
      if (existing.campaignId) {
        await this.prisma.notificationCampaign
          .update({
            where: { id: existing.campaignId },
            data: { readCount: { increment: 1 } },
          })
          .catch(() => {});
      }
    }
    return { success: true };
  }

  // ---- Order-specific Chat (Customer ↔ Assigned Partner) ----

  private async verifyChatAccess(user: AuthenticatedUser, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true, customerId: true, deliveryPartnerId: true, status: true, orderNumber: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const allowed =
      user.role === USER_ROLES.ADMIN ||
      order.customerId === user.id ||
      order.deliveryPartnerId === user.id;

    if (!allowed) {
      throw new ForbiddenException('You are not authorized to access chat for this order');
    }
    return order;
  }

  async getChatMessages(user: AuthenticatedUser, orderId: string): Promise<OrderChatMessageDto[]> {
    await this.verifyChatAccess(user, orderId);
    const messages = await this.prisma.orderChatMessage.findMany({
      where: { orderId },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    // Mark incoming messages as read
    await this.prisma.orderChatMessage.updateMany({
      where: { orderId, senderId: { not: user.id }, isRead: false },
      data: { isRead: true },
    });
    return messages.map((m) => ({
      id: m.id,
      orderId: m.orderId,
      senderId: m.senderId,
      senderRole: m.senderRole,
      senderName: m.senderName,
      message: m.message,
      isRead: m.isRead,
      createdAt: m.createdAt.toISOString(),
    }));
  }

  async sendChatMessage(
    user: AuthenticatedUser,
    orderId: string,
    message: string,
  ): Promise<OrderChatMessageDto> {
    const order = await this.verifyChatAccess(user, orderId);
    if (order.status === OrderStatus.DELIVERED || order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Chat is closed for completed or cancelled orders');
    }
    if (!order.deliveryPartnerId && user.role === USER_ROLES.CUSTOMER) {
      throw new BadRequestException('Chat opens once a delivery partner is assigned');
    }

    const row = await this.prisma.orderChatMessage.create({
      data: {
        orderId,
        senderId: user.id,
        senderRole: user.role,
        senderName: user.name,
        message: message.trim(),
      },
    });
    const dto: OrderChatMessageDto = {
      id: row.id,
      orderId: row.orderId,
      senderId: row.senderId,
      senderRole: row.senderRole,
      senderName: row.senderName,
      message: row.message,
      isRead: row.isRead,
      createdAt: row.createdAt.toISOString(),
    };

    this.realtime.emitToOrder(orderId, SOCKET_EVENTS.ORDER_CHAT_MESSAGE, dto);
    const recipientId =
      user.id === order.customerId ? order.deliveryPartnerId : order.customerId;
    if (recipientId) {
      this.realtime.emitToUser(recipientId, SOCKET_EVENTS.ORDER_CHAT_MESSAGE, dto);
    }
    return dto;
  }

  // ---- Order Delivery Ratings ----

  async submitRating(
    user: AuthenticatedUser,
    orderId: string,
    input: { stars: number; tags?: string[]; comment?: string | null },
  ) {
    const settings = await this.checkoutService.getOrCreateSettings();
    if (settings.allowCustomerRatings === false) {
      throw new BadRequestException('Customer ratings are currently disabled');
    }

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { rating: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.customerId !== user.id) {
      throw new ForbiddenException('Only the customer who placed this order can rate it');
    }
    if (order.status !== OrderStatus.DELIVERED) {
      throw new BadRequestException('You can rate your order only after it is delivered');
    }
    if (order.rating) {
      throw new BadRequestException('You have already rated this order');
    }

    const rating = await this.prisma.$transaction(async (tx) => {
      const created = await tx.orderRating.create({
        data: {
          orderId,
          customerId: user.id,
          partnerId: order.deliveryPartnerId,
          stars: input.stars,
          tags: input.tags ?? [],
          comment: input.comment?.trim() || null,
        },
      });

      if (order.deliveryPartnerId) {
        const agg = await tx.orderRating.aggregate({
          where: { partnerId: order.deliveryPartnerId },
          _avg: { stars: true },
          _count: { id: true },
        });
        await tx.deliveryPartnerProfile.updateMany({
          where: { userId: order.deliveryPartnerId },
          data: {
            ratingAvg: Math.round((agg._avg.stars ?? 0) * 10) / 10,
            ratingCount: agg._count.id,
          },
        });
      }
      return created;
    });

    return {
      id: rating.id,
      orderId: rating.orderId,
      customerId: rating.customerId,
      partnerId: rating.partnerId,
      stars: rating.stars,
      tags: rating.tags,
      comment: rating.comment,
      createdAt: rating.createdAt.toISOString(),
    };
  }

  // ---- Admin Live Map & Controls ----

  async getAdminRatings() {
    const rows = await this.prisma.orderRating.findMany({
      include: {
        order: { select: { orderNumber: true } },
        customer: { select: { name: true, phone: true } },
        partner: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map((r) => ({
      id: r.id,
      orderId: r.orderId,
      orderNumber: r.order.orderNumber,
      customerName: r.customer.name,
      partnerName: r.partner?.name ?? null,
      stars: r.stars,
      tags: r.tags,
      comment: r.comment,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async getAdminLiveMap() {
    const [settings, activeOrders, partners] = await Promise.all([
      this.checkoutService.getOrCreateSettings(),
      this.prisma.order.findMany({
        where: {
          status: {
            in: [
              OrderStatus.PLACED,
              OrderStatus.PAYMENT_VERIFIED,
              OrderStatus.PACKING,
              OrderStatus.PACKED,
              OrderStatus.BROADCASTING,
              OrderStatus.ASSIGNED,
              OrderStatus.PICKED_UP,
              OrderStatus.ON_THE_WAY,
              OrderStatus.ASSIGNMENT_FAILED,
            ],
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
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.user.findMany({
        where: { role: UserRole.DELIVERY_PARTNER, isActive: true },
        include: { deliveryProfile: true },
      }),
    ]);

    const now = Date.now();
    const delayMs = (settings.deliveryDelayThresholdMin ?? 10) * 60_000;
    const staleMs = (settings.staleGpsThresholdSec ?? 60) * 1000;

    const orders = activeOrders.map((o) => {
      const dto = serializeOrder(o, { includeDeliveryOtp: false, includePickupOtp: true });
      const etaMs = o.estimatedArrivalAt ? o.estimatedArrivalAt.getTime() : null;
      const isDelayed =
        etaMs !== null
          ? now > etaMs + delayMs
          : now - o.createdAt.getTime() > ((o.estimatedDeliveryMinutes ?? 20) + (settings.deliveryDelayThresholdMin ?? 10)) * 60_000;
      const lastLocAt = o.deliveryPartner?.deliveryProfile?.lastLocationAt?.getTime() ?? null;
      const isGpsStale =
        Boolean(o.deliveryPartnerId) && (lastLocAt === null || now - lastLocAt > staleMs);

      return {
        ...dto,
        storeLocation: { name: settings.storeName, lat: settings.storeLat, lng: settings.storeLng },
        isDelayed,
        isGpsStale,
      };
    });

    return {
      storeLocation: {
        name: settings.storeName,
        lat: settings.storeLat,
        lng: settings.storeLng,
      },
      settings: {
        liveTrackingEnabled: settings.liveTrackingEnabled ?? true,
        staleGpsThresholdSec: settings.staleGpsThresholdSec ?? 60,
        deliveryDelayThresholdMin: settings.deliveryDelayThresholdMin ?? 10,
        mapTileUrl: settings.mapTileUrl ?? null,
      },
      orders,
      partners: partners.map((p) => {
        const dto = serializeUser(p, false);
        const lastLoc = p.deliveryProfile?.lastLocationAt?.getTime() ?? null;
        return {
          ...dto,
          isGpsStale: lastLoc === null || now - lastLoc > staleMs,
        };
      }),
    };
  }

  async updateOrderEta(admin: AuthenticatedUser, orderId: string, minutes: number, note?: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    const arrivalAt = new Date(Date.now() + minutes * 60_000);

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        estimatedDeliveryMinutes: minutes,
        estimatedArrivalAt: arrivalAt,
        statusHistory: {
          create: {
            previousStatus: order.status,
            status: order.status,
            note: note || `ETA updated to ${minutes} mins`,
            updatedById: admin.id,
            updatedByRole: admin.role,
          },
        },
      },
    });

    const payload = {
      orderId: updated.id,
      estimatedDeliveryMinutes: minutes,
      estimatedArrivalAt: arrivalAt.toISOString(),
    };
    this.realtime.emitToOrder(updated.id, SOCKET_EVENTS.ORDER_ETA_UPDATED, payload);
    this.realtime.emitToUser(updated.customerId, SOCKET_EVENTS.ORDER_ETA_UPDATED, payload);
    this.realtime.emitToAdmin(SOCKET_EVENTS.ORDER_ETA_UPDATED, payload);
    return payload;
  }

  async regenerateDeliveryOtp(admin: AuthenticatedUser, orderId: string) {
    const settings = await this.checkoutService.getOrCreateSettings();
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status === OrderStatus.DELIVERED || order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Cannot regenerate OTP for closed order');
    }

    const newOtp = crypto.randomInt(1000, 10000).toString();
    const expiresAt = new Date(Date.now() + (settings.deliveryOtpExpiryMinutes ?? 120) * 60_000);
    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        deliveryOtp: newOtp,
        deliveryOtpAttempts: 0,
        deliveryOtpExpiresAt: expiresAt,
        statusHistory: {
          create: {
            previousStatus: order.status,
            status: order.status,
            note: 'Delivery OTP regenerated by admin',
            updatedById: admin.id,
            updatedByRole: admin.role,
          },
        },
      },
    });

    await this.createNotification({
      userId: order.customerId,
      orderId: order.id,
      title: 'Delivery OTP Updated',
      message: `A fresh delivery verification OTP has been generated for order #${order.orderNumber}.`,
      type: 'ORDER',
    });

    this.realtime.emitToOrder(order.id, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      message: 'Delivery OTP updated',
    });

    return { success: true, deliveryOtpExpiresAt: expiresAt.toISOString() };
  }

  async completeOrderByException(admin: AuthenticatedUser, orderId: string, reason: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { payment: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status === OrderStatus.DELIVERED || order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException(`Order is already ${order.status}`);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.DELIVERED,
          deliveredAt: new Date(),
          deliveryOtp: null,
          deliveryOtpVerifiedAt: new Date(),
          statusHistory: {
            create: {
              previousStatus: order.status,
              status: OrderStatus.DELIVERED,
              reason,
              note: 'Admin-assisted exception delivery completion',
              updatedById: admin.id,
              updatedByRole: admin.role,
            },
          },
        },
      });
      if (order.payment?.method === PaymentMethod.COD && order.payment.status !== PaymentStatus.COMPLETED) {
        await tx.payment.update({
          where: { id: order.payment.id },
          data: { status: PaymentStatus.COMPLETED, verifiedAt: new Date() },
        });
      }
      if (order.deliveryPartnerId) {
        const profile = await tx.deliveryPartnerProfile.findUnique({
          where: { userId: order.deliveryPartnerId },
        });
        await this.commissionsService.recordDeliveryCommissionTx(tx, {
          partnerId: order.deliveryPartnerId,
          orderId: order.id,
          orderTotalPaise: order.totalPaise,
          commissionRate: profile?.commissionRate ?? 0.15,
        });
        const activeRem = await tx.order.count({
          where: {
            deliveryPartnerId: order.deliveryPartnerId,
            status: { in: [OrderStatus.ASSIGNED, OrderStatus.PICKED_UP, OrderStatus.ON_THE_WAY] },
          },
        });
        await tx.deliveryPartnerProfile.updateMany({
          where: { userId: order.deliveryPartnerId },
          data: { isAvailable: Boolean(profile?.isOnline) && activeRem < (profile?.maxActiveOrders ?? 1) },
        });
      }
    });

    await this.createNotification({
      userId: order.customerId,
      orderId: order.id,
      title: 'Order Delivered!',
      message: `Your order #${order.orderNumber} has been marked delivered.`,
      type: 'ORDER',
    });

    const payload = {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: OrderStatus.DELIVERED,
      message: 'Order delivered!',
    };
    this.realtime.emitToOrder(order.id, SOCKET_EVENTS.ORDER_STATUS_CHANGED, payload);
    this.realtime.emitToUser(order.customerId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, payload);
    this.realtime.emitToAdmin(SOCKET_EVENTS.ORDER_STATUS_CHANGED, payload);
    return { success: true };
  }

  async updateRefundStatus(
    admin: AuthenticatedUser,
    orderId: string,
    input: { refundStatus: string; refundReference?: string | null; note?: string },
  ) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Order not found');
    await this.prisma.order.update({
      where: { id: orderId },
      data: {
        refundStatus: input.refundStatus,
        ...(input.refundReference !== undefined ? { refundReference: input.refundReference } : {}),
        statusHistory: {
          create: {
            previousStatus: order.status,
            status: order.status,
            note: input.note || `Refund status updated to ${input.refundStatus}`,
            updatedById: admin.id,
            updatedByRole: admin.role,
          },
        },
      },
    });
    if (input.refundStatus === 'INITIATED' || input.refundStatus === 'COMPLETED') {
      await this.createNotification({
        userId: order.customerId,
        orderId: order.id,
        title: input.refundStatus === 'COMPLETED' ? 'Refund Completed' : 'Refund Initiated',
        message: `Refund for order #${order.orderNumber} is ${input.refundStatus.toLowerCase()}${input.refundReference ? ` (Ref: ${input.refundReference})` : ''}.`,
        type: 'REFUND',
      });
    }
    return { success: true };
  }
}

@ApiTags('Tracking, Chat, Ratings & Notifications')
@ApiBearerAuth()
@Controller()
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Get('notifications')
  @ApiOperation({ summary: 'List current user in-app notifications' })
  async getNotifications(
    @CurrentUser() user: AuthenticatedUser,
    @Query('category') category?: string,
  ) {
    const [notifications, unreadCount] = await Promise.all([
      this.trackingService.getMyNotifications(user.id, category),
      this.trackingService.getUnreadNotificationCount(user.id),
    ]);
    return { success: true, notifications, unreadCount };
  }

  @Patch('notifications/read-all')
  async readAll(@CurrentUser() user: AuthenticatedUser) {
    return this.trackingService.markAllNotificationsRead(user.id);
  }

  @Patch('notifications/:id/read')
  async readOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.trackingService.markNotificationRead(user.id, id);
  }

  @Get('orders/:id/chat')
  @ApiOperation({ summary: 'Fetch order-specific chat messages' })
  async getChat(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { success: true, messages: await this.trackingService.getChatMessages(user, id) };
  }

  @Post('orders/:id/chat')
  @ApiOperation({ summary: 'Send a message in order-specific chat' })
  async sendChat(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(orderChatMessageSchema)) body: { message: string },
  ) {
    return { success: true, message: await this.trackingService.sendChatMessage(user, id, body.message) };
  }

  @Post('orders/:id/rating')
  @Roles(USER_ROLES.CUSTOMER)
  @ApiOperation({ summary: 'Submit delivery rating & feedback for a delivered order' })
  async submitRating(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createOrderRatingSchema))
    body: { stars: number; tags?: string[]; comment?: string | null },
  ) {
    return { success: true, rating: await this.trackingService.submitRating(user, id, body) };
  }

  // ---- Admin ----

  @Get('admin/live-map')
  @Roles(USER_ROLES.ADMIN)
  @ApiOperation({ summary: 'Live delivery monitoring map snapshot' })
  async getAdminLiveMap() {
    return { success: true, ...(await this.trackingService.getAdminLiveMap()) };
  }

  @Get('admin/ratings')
  @Roles(USER_ROLES.ADMIN)
  @ApiOperation({ summary: 'List submitted customer delivery ratings' })
  async getAdminRatings() {
    return { success: true, ratings: await this.trackingService.getAdminRatings() };
  }

  @Patch('admin/orders/:id/eta')
  @Roles(USER_ROLES.ADMIN)
  async updateEta(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateEtaSchema)) body: { estimatedDeliveryMinutes: number; note?: string },
  ) {
    return {
      success: true,
      ...(await this.trackingService.updateOrderEta(admin, id, body.estimatedDeliveryMinutes, body.note)),
    };
  }

  @Post('admin/orders/:id/regenerate-delivery-otp')
  @Roles(USER_ROLES.ADMIN)
  async regenerateOtp(@CurrentUser() admin: AuthenticatedUser, @Param('id') id: string) {
    return this.trackingService.regenerateDeliveryOtp(admin, id);
  }

  @Patch('admin/orders/:id/complete-exception')
  @Roles(USER_ROLES.ADMIN)
  async completeException(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(exceptionCompleteSchema)) body: { reason: string },
  ) {
    return this.trackingService.completeOrderByException(admin, id, body.reason);
  }

  @Patch('admin/orders/:id/refund')
  @Roles(USER_ROLES.ADMIN)
  async updateRefund(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(refundUpdateSchema))
    body: { refundStatus: string; refundReference?: string | null; note?: string },
  ) {
    return this.trackingService.updateRefundStatus(admin, id, body);
  }
}

@Global()
@Module({
  imports: [CheckoutModule, CommissionsModule],
  controllers: [TrackingController],
  providers: [TrackingService],
  exports: [TrackingService],
})
export class TrackingModule {}
