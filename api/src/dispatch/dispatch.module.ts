import { Injectable, Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { BUSINESS_POLICY } from '../shared/constants';
import { OrderStatus, UserRole, paiseToRupees } from '../shared/database';
import { SOCKET_EVENTS } from '../shared/types';
import { PrismaService } from '../prisma/prisma.module';
import { RealtimeEmitterService } from '../realtime/realtime-bus.module';

@Injectable()
export class DispatchService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DispatchService.name);
  private readonly retryTimers = new Map<string, NodeJS.Timeout>();
  private startupTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeEmitterService,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test') return;
    this.startupTimer = setTimeout(() => {
      void this.recoverStuckOrders();
    }, 3000);
  }

  onModuleDestroy(): void {
    if (this.startupTimer) clearTimeout(this.startupTimer);
    for (const timer of this.retryTimers.values()) {
      clearTimeout(timer);
    }
    this.retryTimers.clear();
  }

  clearRetry(orderId: string): void {
    const existing = this.retryTimers.get(orderId);
    if (existing) {
      clearTimeout(timerOrHandle(existing));
      this.retryTimers.delete(orderId);
    }
  }

  async recoverStuckOrders(): Promise<void> {
    try {
      const stuck = await this.prisma.order.findMany({
        where: {
          status: { in: [OrderStatus.PACKED, OrderStatus.BROADCASTING] },
          deliveryPartnerId: null,
        },
        select: { id: true },
        take: 20,
      });
      if (stuck.length > 0) {
        this.logger.log(`Startup sweep: retrying ${stuck.length} unassigned order(s)`);
        for (const o of stuck) {
          void this.assignDeliveryPartner(o.id);
        }
      }
    } catch (err) {
      this.logger.warn(`Startup sweep skipped: ${(err as Error).message}`);
    }
  }

  async assignDeliveryPartner(orderId: string): Promise<void> {
    this.clearRetry(orderId);

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        addressSnapshot: true,
        ignoredPartners: { select: { partnerId: true } },
      },
    });

    if (!order) return;

    if (
      order.deliveryPartnerId ||
      (
        [
          OrderStatus.ASSIGNED,
          OrderStatus.PICKED_UP,
          OrderStatus.ON_THE_WAY,
          OrderStatus.DELIVERED,
          OrderStatus.CANCELLED,
        ] as OrderStatus[]
      ).includes(order.status)
    ) {
      return;
    }

    if (order.assignmentAttempts >= BUSINESS_POLICY.MAX_ASSIGNMENT_ATTEMPTS) {
      await this.prisma.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.ASSIGNMENT_FAILED,
          statusHistory: {
            create: {
              status: OrderStatus.ASSIGNMENT_FAILED,
              note: 'Maximum dispatch retry attempts reached with no available partner',
            },
          },
        },
      });
      this.realtime.emitToAdmin(SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: OrderStatus.ASSIGNMENT_FAILED,
        message: 'No delivery partner accepted after maximum attempts.',
      });
      this.realtime.emitToUser(order.customerId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: OrderStatus.ASSIGNMENT_FAILED,
        message: 'Finding a delivery partner took longer than usual. Support has been alerted.',
      });
      return;
    }

    const ignoredIds = order.ignoredPartners.map((ip) => ip.partnerId);

    const availablePartners = await this.prisma.user.findMany({
      where: {
        role: UserRole.DELIVERY_PARTNER,
        isActive: true,
        id: ignoredIds.length > 0 ? { notIn: ignoredIds } : undefined,
        deliveryProfile: {
          isOnline: true,
          isAvailable: true,
        },
      },
      include: { deliveryProfile: true },
    });

    if (availablePartners.length === 0) {
      await this.prisma.order.update({
        where: { id: order.id },
        data: { assignmentAttempts: { increment: 1 } },
      });
      const timer = setTimeout(() => {
        void this.assignDeliveryPartner(order.id);
      }, BUSINESS_POLICY.ASSIGNMENT_RETRY_DELAY_MS);
      this.retryTimers.set(order.id, timer);
      return;
    }

    await this.prisma.order.update({
      where: { id: order.id },
      data: {
        status: OrderStatus.BROADCASTING,
        assignmentAttempts: { increment: 1 },
        statusHistory:
          order.status !== OrderStatus.BROADCASTING
            ? { create: { status: OrderStatus.BROADCASTING } }
            : undefined,
      },
    });

    this.realtime.emitToAdmin(SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: OrderStatus.BROADCASTING,
      message: 'Order broadcasting to nearby delivery partners',
    });

    this.realtime.emitToOrder(order.id, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: OrderStatus.BROADCASTING,
      message: 'Your order is packed and finding a delivery partner...',
    });

    const itemCount = order.items.reduce((sum, i) => sum + i.quantity, 0);
    const totalRupees = paiseToRupees(order.totalPaise);

    for (const partner of availablePartners) {
      const rate = partner.deliveryProfile?.commissionRate ?? BUSINESS_POLICY.DEFAULT_COMMISSION_RATE;
      const estimatedCommission = Math.round(totalRupees * rate * 100) / 100;

      this.realtime.emitToPartner(partner.id, SOCKET_EVENTS.ORDER_NEW_REQUEST, {
        orderId: order.id,
        orderNumber: order.orderNumber,
        itemCount,
        totalAmount: totalRupees,
        commission: estimatedCommission,
        pickupAddress: BUSINESS_POLICY.DEFAULT_STORE_LOCATION.name,
        deliveryLocality: order.addressSnapshot?.city ?? 'Customer Location',
        deliveryAddress: order.addressSnapshot
          ? {
              label: order.addressSnapshot.label,
              street: order.addressSnapshot.street,
              city: order.addressSnapshot.city,
              pincode: order.addressSnapshot.pincode,
              phone: order.addressSnapshot.phone,
              lat: order.addressSnapshot.lat,
              lng: order.addressSnapshot.lng,
            }
          : { street: '', city: '', pincode: '' },
      });
    }
  }
}

function timerOrHandle(t: NodeJS.Timeout): NodeJS.Timeout {
  return t;
}

@Module({
  providers: [DispatchService],
  exports: [DispatchService],
})
export class DispatchModule {}
