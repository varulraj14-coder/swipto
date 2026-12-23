import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as crypto from 'node:crypto';
import {
  USER_ROLES,
  ORDER_TRANSITIONS,
  type OrderStatusType,
} from '../shared/constants';
import { OrderStatus, PaymentMethod, PaymentStatus, Prisma } from '../shared/database';
import { SOCKET_EVENTS } from '../shared/types';
import { cancelOrderSchema, createOrderSchema, updateOrderStatusSchema } from '../shared/validation';
import { PrismaService } from '../prisma/prisma.module';
import { CouponsModule, CouponsService } from '../coupons/coupons.module';
import {
  CheckoutModule,
  CheckoutService,
  calculateDynamicCheckoutTotals,
  evaluateServiceability,
  resolveInstructionConflicts,
} from '../checkout/checkout.module';
import { DispatchModule, DispatchService } from '../dispatch/dispatch.module';
import { TrackingService } from '../tracking/tracking.module';
import { RealtimeEmitterService } from '../realtime/realtime-bus.module';
import { CurrentUser, Roles, type AuthenticatedUser } from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { serializeOrder } from '../common/serializers';

export interface OrderPricingQuote {
  items: Array<{
    productId: string;
    variantId: string | null;
    variantLabel: string | null;
    productName: string;
    productImage: string | null;
    quantity: number;
    unitPricePaise: number;
    lineTotalPaise: number;
  }>;
  couponId: string | null;
  couponCode: string | null;
  subtotalPaise: number;
  productDiscountPaise: number;
  discountPaise: number;
  deliveryChargePaise: number;
  distanceFeePaise: number;
  handlingFeePaise: number;
  platformFeePaise: number;
  taxPaise: number;
  totalPaise: number;
  deliveryZoneName: string | null;
  estimatedDeliveryMinutes: number | null;
  estimatedArrivalAt: Date | null;
  address: {
    label: string;
    recipientName: string | null;
    houseNo: string | null;
    buildingName: string | null;
    street: string;
    area: string | null;
    landmark: string | null;
    city: string;
    state: string | null;
    pincode: string;
    phone: string | null;
    lat: number | null;
    lng: number | null;
  };
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly couponsService: CouponsService,
    private readonly checkoutService: CheckoutService,
    private readonly dispatchService: DispatchService,
    private readonly realtime: RealtimeEmitterService,
    private readonly trackingService?: TrackingService,
  ) {}

  async computeOrderQuote(
    userId: string,
    input: {
      items: Array<{ productId: string; variantId?: string | null; quantity: number }>;
      addressId: string;
      couponCode?: string;
    },
  ): Promise<OrderPricingQuote> {
    const [address, settings, zones] = await Promise.all([
      this.prisma.customerAddress.findFirst({
        where: { id: input.addressId, userId },
      }),
      this.checkoutService.getOrCreateSettings(),
      this.checkoutService.getZones(false),
    ]);
    if (!address) {
      throw new BadRequestException('Shipping address not found');
    }

    const serviceability = evaluateServiceability(settings, zones, {
      pincode: address.pincode,
      lat: address.lat,
      lng: address.lng,
    });
    if (!serviceability.serviceable) {
      throw new BadRequestException(
        serviceability.reason || 'Delivery is not available for the selected address.',
      );
    }

    // Consolidate duplicate (productId, variantId) lines in request
    const qtyByKey = new Map<string, { productId: string; variantId: string | null; quantity: number }>();
    for (const item of input.items) {
      const vId = item.variantId?.trim() || null;
      const key = `${item.productId}::${vId ?? 'default'}`;
      const existing = qtyByKey.get(key);
      if (existing) {
        existing.quantity += item.quantity;
      } else {
        qtyByKey.set(key, { productId: item.productId, variantId: vId, quantity: item.quantity });
      }
    }

    const productIds = [...new Set([...qtyByKey.values()].map((i) => i.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, isActive: true },
      include: {
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        variants: { orderBy: { sortOrder: 'asc' } },
      },
    });
    const productById = new Map(products.map((p) => [p.id, p]));

    const lineItems: OrderPricingQuote['items'] = [];
    let subtotalPaise = 0;
    let mrpTotalPaise = 0;

    for (const line of qtyByKey.values()) {
      const product = productById.get(line.productId);
      if (!product) {
        throw new BadRequestException(`Product ${line.productId} not found or inactive`);
      }

      const variant = line.variantId
        ? product.variants.find((v) => v.id === line.variantId)
        : null;

      if (line.variantId) {
        if (!variant || !variant.isAvailable) {
          throw new BadRequestException(`Selected pack size for ${product.name} is unavailable`);
        }
        if (variant.stock < line.quantity) {
          throw new BadRequestException(
            `Only ${variant.stock} units of ${product.name} (${variant.packSize}) available`,
          );
        }
      } else if (product.stock < line.quantity) {
        throw new BadRequestException(
          `Only ${product.stock} units of ${product.name} available`,
        );
      }

      const unitPricePaise = variant ? variant.pricePaise : product.pricePaise;
      const unitMrpPaise = Math.max(unitPricePaise, variant ? variant.mrpPaise : product.mrpPaise);
      const lineTotalPaise = unitPricePaise * line.quantity;
      subtotalPaise += lineTotalPaise;
      mrpTotalPaise += unitMrpPaise * line.quantity;
      lineItems.push({
        productId: product.id,
        variantId: variant?.id ?? null,
        variantLabel: variant ? `${variant.packSize}${variant.unit ? ` ${variant.unit}` : ''}`.trim() : null,
        productName: product.name,
        productImage: variant?.image ?? product.images[0]?.url ?? null,
        quantity: line.quantity,
        unitPricePaise,
        lineTotalPaise,
      });
    }

    let couponId: string | null = null;
    let couponCode: string | null = null;
    let discountPaise = 0;

    if (input.couponCode?.trim()) {
      const couponResult = await this.couponsService.computeDiscountPaise(
        input.couponCode,
        subtotalPaise,
        productIds,
      );
      couponId = couponResult.couponId;
      couponCode = couponResult.code;
      discountPaise = couponResult.discountPaise;
    }

    const totals = calculateDynamicCheckoutTotals(
      settings,
      serviceability,
      subtotalPaise,
      mrpTotalPaise,
      discountPaise,
    );

    if (!totals.meetsMinOrder) {
      throw new BadRequestException(
        `Minimum order value is ₹${Math.round(totals.minOrderValuePaise / 100)}.`,
      );
    }

    return {
      items: lineItems,
      couponId,
      couponCode,
      subtotalPaise: totals.itemTotalPaise,
      productDiscountPaise: totals.productDiscountPaise,
      discountPaise: totals.couponDiscountPaise,
      deliveryChargePaise: totals.deliveryFeePaise,
      distanceFeePaise: totals.distanceFeePaise,
      handlingFeePaise: totals.handlingFeePaise,
      platformFeePaise: totals.platformFeePaise,
      taxPaise: totals.taxPaise,
      totalPaise: totals.grandTotalPaise,
      deliveryZoneName: serviceability.zoneName ?? null,
      estimatedDeliveryMinutes: serviceability.estimatedMinutes,
      estimatedArrivalAt: new Date(serviceability.estimatedArrivalAt),
      address: {
        label: address.label,
        recipientName: address.recipientName ?? null,
        houseNo: address.houseNo ?? null,
        buildingName: address.buildingName ?? null,
        street: address.street,
        area: address.area ?? null,
        landmark: address.landmark ?? null,
        city: address.city,
        state: address.state ?? null,
        pincode: address.pincode,
        phone: address.phone,
        lat: address.lat,
        lng: address.lng,
      },
    };
  }

  async createOrderTransactional(
    userId: string,
    input: {
      items: Array<{ productId: string; variantId?: string | null; quantity: number }>;
      addressId: string;
      paymentMethod: PaymentMethod;
      couponCode?: string;
      deliveryInstructions?: string[];
      deliveryNote?: string | null;
      idempotencyKey?: string;
      paymentStatus?: PaymentStatus;
      gatewayOrderId?: string;
      gatewayPaymentId?: string;
      gatewaySignature?: string;
    },
  ) {
    if (input.idempotencyKey) {
      const existing = await this.prisma.order.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: {
          customer: { select: { id: true, name: true, phone: true, email: true } },
          items: true,
          addressSnapshot: true,
          payment: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });
      if (existing) {
        if (existing.customerId !== userId) {
          throw new ForbiddenException('Idempotency key conflict');
        }
        return serializeOrder(existing, { includeDeliveryOtp: true, includePickupOtp: false });
      }
    }

    if (input.gatewayPaymentId) {
      const existingPayment = await this.prisma.payment.findUnique({
        where: { gatewayPaymentId: input.gatewayPaymentId },
        include: {
          order: {
            include: {
              customer: { select: { id: true, name: true, phone: true, email: true } },
              items: true,
              addressSnapshot: true,
              payment: true,
              statusHistory: { orderBy: { createdAt: 'asc' } },
            },
          },
        },
      });
      if (existingPayment) {
        return serializeOrder(existingPayment.order, {
          includeDeliveryOtp: true,
          includePickupOtp: false,
        });
      }
    }

    const [quote, settings, savedSession] = await Promise.all([
      this.computeOrderQuote(userId, {
        items: input.items,
        addressId: input.addressId,
        couponCode: input.couponCode,
      }),
      this.checkoutService.getOrCreateSettings(),
      this.prisma.checkoutSession.findUnique({ where: { userId } }),
    ]);

    const rawInstructions =
      input.deliveryInstructions && input.deliveryInstructions.length > 0
        ? input.deliveryInstructions
        : savedSession?.deliveryInstructions ?? [];
    const deliveryInstructions = resolveInstructionConflicts(
      rawInstructions,
      settings.instructionOptions,
    );
    const deliveryNote = settings.customNoteEnabled
      ? (input.deliveryNote !== undefined
          ? input.deliveryNote?.trim() || null
          : savedSession?.deliveryNote?.trim() || null)
      : null;

    const orderNumber = `SW-${Date.now()}-${crypto.randomInt(100, 1000)}`;
    const deliveryOtp = settings.deliveryOtpEnabled !== false
      ? crypto.randomInt(1000, 10000).toString()
      : null;
    const deliveryOtpExpiresAt = deliveryOtp
      ? new Date(Date.now() + (settings.deliveryOtpExpiryMinutes ?? 120) * 60_000)
      : null;
    const initialPaymentStatus = input.paymentStatus ?? PaymentStatus.PENDING;
    const initialOrderStatus =
      initialPaymentStatus === PaymentStatus.COMPLETED
        ? OrderStatus.PAYMENT_VERIFIED
        : OrderStatus.PLACED;

    const created = await this.prisma.$transaction(async (tx) => {
      // Atomic stock decrement guarded by stock >= quantity (variant-aware)
      for (const item of quote.items) {
        if (item.variantId) {
          const vUpdated = await tx.productVariant.updateMany({
            where: {
              id: item.variantId,
              productId: item.productId,
              isAvailable: true,
              stock: { gte: item.quantity },
            },
            data: {
              stock: { decrement: item.quantity },
            },
          });
          if (vUpdated.count === 0) {
            throw new BadRequestException(
              `Insufficient stock for ${item.productName}${item.variantLabel ? ` (${item.variantLabel})` : ''}`,
            );
          }
          // Re-sync parent product stock from sum of variants and increment soldCount
          const agg = await tx.productVariant.aggregate({
            where: { productId: item.productId },
            _sum: { stock: true },
          });
          await tx.product.update({
            where: { id: item.productId },
            data: {
              stock: agg._sum.stock ?? 0,
              soldCount: { increment: item.quantity },
            },
          });
        } else {
          const updated = await tx.product.updateMany({
            where: {
              id: item.productId,
              isActive: true,
              stock: { gte: item.quantity },
            },
            data: {
              stock: { decrement: item.quantity },
              soldCount: { increment: item.quantity },
            },
          });
          if (updated.count === 0) {
            throw new BadRequestException(`Insufficient stock for ${item.productName}`);
          }
        }
      }

      if (quote.couponId) {
        await tx.coupon.update({
          where: { id: quote.couponId },
          data: { usedCount: { increment: 1 } },
        });
      }

      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          customerId: userId,
          status: initialOrderStatus,
          couponCode: quote.couponCode,
          subtotalPaise: quote.subtotalPaise,
          productDiscountPaise: quote.productDiscountPaise,
          discountPaise: quote.discountPaise,
          deliveryChargePaise: quote.deliveryChargePaise,
          distanceFeePaise: quote.distanceFeePaise,
          handlingFeePaise: quote.handlingFeePaise,
          platformFeePaise: quote.platformFeePaise,
          taxPaise: quote.taxPaise,
          totalPaise: quote.totalPaise,
          deliveryInstructions,
          deliveryNote,
          deliveryZoneName: quote.deliveryZoneName,
          estimatedDeliveryMinutes: quote.estimatedDeliveryMinutes,
          estimatedArrivalAt: quote.estimatedArrivalAt,
          deliveryOtp,
          deliveryOtpExpiresAt,
          idempotencyKey: input.idempotencyKey || null,
          items: {
            create: quote.items.map((item) => ({
              productId: item.productId,
              variantId: item.variantId,
              variantLabel: item.variantLabel,
              productName: item.productName,
              productImage: item.productImage,
              quantity: item.quantity,
              unitPricePaise: item.unitPricePaise,
              lineTotalPaise: item.lineTotalPaise,
            })),
          },
          addressSnapshot: {
            create: quote.address,
          },
          payment: {
            create: {
              method: input.paymentMethod,
              status: initialPaymentStatus,
              amountPaise: quote.totalPaise,
              gatewayOrderId: input.gatewayOrderId || null,
              gatewayPaymentId: input.gatewayPaymentId || null,
              gatewaySignature: input.gatewaySignature || null,
              verifiedAt: initialPaymentStatus === PaymentStatus.COMPLETED ? new Date() : null,
            },
          },
          statusHistory: {
            create:
              initialOrderStatus === OrderStatus.PAYMENT_VERIFIED
                ? [{ status: OrderStatus.PLACED }, { status: OrderStatus.PAYMENT_VERIFIED }]
                : [{ status: OrderStatus.PLACED }],
          },
        },
        include: {
          customer: { select: { id: true, name: true, phone: true, email: true } },
          items: true,
          addressSnapshot: true,
          payment: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });
      await tx.checkoutSession.deleteMany({ where: { userId } });
      return createdOrder;
    });

    const dto = serializeOrder(created, { includeDeliveryOtp: false, includePickupOtp: false });
    this.realtime.emitToAdmin(SOCKET_EVENTS.ORDER_NEW, dto);

    if (this.trackingService) {
      void this.trackingService.createNotification({
        userId,
        orderId: created.id,
        title: 'Order Confirmed!',
        message: `Order #${created.orderNumber} received. We will start packing your items shortly.`,
        type: 'ORDER',
      }).catch(() => {});
    }

    return serializeOrder(created, { includeDeliveryOtp: true, includePickupOtp: false });
  }

  async createCustomerOrder(
    userId: string,
    body: {
      items: Array<{ productId: string; variantId?: string | null; quantity: number }>;
      addressId: string;
      paymentMethod: 'COD' | 'ONLINE' | 'WALLET';
      couponCode?: string;
      deliveryInstructions?: string[];
      deliveryNote?: string | null;
      idempotencyKey?: string;
    },
  ) {
    if (body.paymentMethod === 'ONLINE') {
      throw new BadRequestException(
        'Online payments must be verified via /orders/create-payment and /orders/verify-payment',
      );
    }

    return this.createOrderTransactional(userId, {
      items: body.items,
      addressId: body.addressId,
      paymentMethod:
        body.paymentMethod === 'WALLET' ? PaymentMethod.WALLET : PaymentMethod.COD,
      couponCode: body.couponCode,
      deliveryInstructions: body.deliveryInstructions,
      deliveryNote: body.deliveryNote,
      idempotencyKey: body.idempotencyKey,
      paymentStatus: PaymentStatus.PENDING,
    });
  }

  async getMyOrders(userId: string) {
    const orders = await this.prisma.order.findMany({
      where: { customerId: userId },
      include: {
        items: true,
        addressSnapshot: true,
        payment: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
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
        rating: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return orders.map((o) =>
      serializeOrder(o, { includeDeliveryOtp: true, includePickupOtp: false }),
    );
  }

  async getOrderById(user: AuthenticatedUser, id: string) {
    const [order, settings] = await Promise.all([
      this.prisma.order.findUnique({
        where: { id },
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
      }),
      this.checkoutService?.getOrCreateSettings
        ? this.checkoutService.getOrCreateSettings()
        : Promise.resolve(null),
    ]);

    if (!order) throw new NotFoundException('Order not found');

    const isOwner = order.customerId === user.id;
    const isAssignedPartner = order.deliveryPartnerId === user.id;
    const isAdmin = user.role === USER_ROLES.ADMIN;

    if (!isOwner && !isAssignedPartner && !isAdmin) {
      throw new ForbiddenException('You are not authorized to view this order');
    }

    const dto = serializeOrder(order, {
      includeDeliveryOtp: isOwner || isAdmin,
      includePickupOtp: isAssignedPartner || isAdmin,
    });
    if (settings) {
      dto.storeLocation = {
        name: settings.storeName,
        lat: settings.storeLat,
        lng: settings.storeLng,
      };
    }
    return dto;
  }

  async cancelOrder(
    user: AuthenticatedUser,
    orderId: string,
    options?: { reason?: string; note?: string },
  ) {
    const [existing, settings] = await Promise.all([
      this.prisma.order.findUnique({
        where: { id: orderId },
        include: { items: true, payment: true },
      }),
      this.checkoutService.getOrCreateSettings(),
    ]);
    if (!existing) throw new NotFoundException('Order not found');

    if (user.role !== USER_ROLES.ADMIN && existing.customerId !== user.id) {
      throw new ForbiddenException('Not authorized to cancel this order');
    }

    if (existing.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Order is already cancelled');
    }

    if (user.role === USER_ROLES.ADMIN) {
      const adminCancellable: OrderStatus[] = [
        OrderStatus.PLACED,
        OrderStatus.PAYMENT_VERIFIED,
        OrderStatus.PACKING,
        OrderStatus.PACKED,
        OrderStatus.BROADCASTING,
        OrderStatus.ASSIGNED,
        OrderStatus.ASSIGNMENT_FAILED,
      ];
      if (!adminCancellable.includes(existing.status)) {
        throw new BadRequestException(
          `Order cannot be cancelled as it is already ${existing.status.toLowerCase().replace('_', ' ')}`,
        );
      }
    } else {
      const allowedForCustomer: OrderStatus[] = [];
      if (settings.allowCancelConfirmed !== false) {
        allowedForCustomer.push(OrderStatus.PLACED, OrderStatus.PAYMENT_VERIFIED);
      }
      if (settings.allowCancelPacking !== false) {
        allowedForCustomer.push(OrderStatus.PACKING);
      }
      if (settings.allowCancelPacked === true) {
        allowedForCustomer.push(OrderStatus.PACKED, OrderStatus.BROADCASTING);
      }
      if (!allowedForCustomer.includes(existing.status)) {
        throw new BadRequestException(
          `Order cannot be cancelled at stage ${existing.status.toLowerCase().replace(/_/g, ' ')}. Please contact support.`,
        );
      }
    }

    const isPaidPrepaid =
      existing.payment?.method === PaymentMethod.ONLINE &&
      existing.payment?.status === PaymentStatus.COMPLETED;
    const refundStatus = isPaidPrepaid ? 'PENDING_INITIATION' : 'NOT_APPLICABLE';

    const updated = await this.prisma.$transaction(async (tx) => {
      // Guard against duplicate stock restoration
      const claimed = await tx.order.updateMany({
        where: { id: existing.id, status: { not: OrderStatus.CANCELLED } },
        data: {
          status: OrderStatus.CANCELLED,
          cancelledAt: new Date(),
          cancellationReason: options?.reason?.trim() || null,
          cancellationNote: options?.note?.trim() || null,
          cancelledByRole: user.role,
          refundStatus,
          deliveryOtp: null,
        },
      });
      if (claimed.count === 0) {
        throw new BadRequestException('Order is already cancelled');
      }

      // Restore stock atomically (variant-aware) exactly once
      for (const item of existing.items) {
        if (item.variantId) {
          await tx.productVariant.updateMany({
            where: { id: item.variantId },
            data: { stock: { increment: item.quantity } },
          });
          const agg = await tx.productVariant.aggregate({
            where: { productId: item.productId },
            _sum: { stock: true },
          });
          await tx.product.update({
            where: { id: item.productId },
            data: {
              stock: agg._sum.stock ?? 0,
              soldCount: { decrement: item.quantity },
            },
          });
        } else {
          await tx.product.update({
            where: { id: item.productId },
            data: {
              stock: { increment: item.quantity },
              soldCount: { decrement: item.quantity },
            },
          });
        }
      }

      if (existing.deliveryPartnerId) {
        const profile = await tx.deliveryPartnerProfile.findUnique({
          where: { userId: existing.deliveryPartnerId },
        });
        if (profile) {
          const remaining = await tx.order.count({
            where: {
              deliveryPartnerId: existing.deliveryPartnerId,
              id: { not: existing.id },
              status: { in: [OrderStatus.ASSIGNED, OrderStatus.PICKED_UP, OrderStatus.ON_THE_WAY] },
            },
          });
          await tx.deliveryPartnerProfile.update({
            where: { userId: existing.deliveryPartnerId },
            data: { isAvailable: profile.isOnline && remaining < profile.maxActiveOrders },
          });
        }
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: existing.id,
          previousStatus: existing.status,
          status: OrderStatus.CANCELLED,
          reason: options?.reason?.trim() || null,
          note: options?.note?.trim() || null,
          updatedById: user.id,
          updatedByRole: user.role,
        },
      });

      return tx.order.findUniqueOrThrow({
        where: { id: existing.id },
        include: {
          items: true,
          addressSnapshot: true,
          payment: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
          rating: true,
        },
      });
    });

    this.dispatchService.clearRetry(existing.id);

    const cancelMsg = isPaidPrepaid
      ? 'Order cancelled. Refund is pending initiation via payment gateway.'
      : 'Your order has been cancelled.';

    this.realtime.emitToAdmin(SOCKET_EVENTS.ORDER_CANCELLED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      reason: options?.reason ?? null,
    });
    this.realtime.emitToOrder(updated.id, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: OrderStatus.CANCELLED,
      message: cancelMsg,
    });
    this.realtime.emitToUser(existing.customerId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: OrderStatus.CANCELLED,
      message: cancelMsg,
    });
    if (existing.deliveryPartnerId) {
      this.realtime.emitToPartner(existing.deliveryPartnerId, SOCKET_EVENTS.ORDER_CANCELLED, {
        orderId: updated.id,
        orderNumber: updated.orderNumber,
      });
    }
    if (this.trackingService) {
      void this.trackingService.createNotification({
        userId: existing.customerId,
        orderId: updated.id,
        title: 'Order Cancelled',
        message: `Order #${updated.orderNumber} was cancelled.${isPaidPrepaid ? ' Refund initiation is pending.' : ''}`,
        type: 'CANCELLED',
      }).catch(() => {});
    }

    return serializeOrder(updated, { includeDeliveryOtp: false, includePickupOtp: false });
  }

  async updateOrderStatus(user: AuthenticatedUser, orderId: string, nextStatus: OrderStatusType) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    if (user.role === USER_ROLES.DELIVERY_PARTNER) {
      if (order.deliveryPartnerId !== user.id) {
        throw new ForbiddenException('You are not assigned to this order');
      }
      if (nextStatus !== OrderStatus.ON_THE_WAY) {
        throw new ForbiddenException(
          'Delivery partners may only update status to ON_THE_WAY via status endpoint; use OTP verification for pickup and delivery',
        );
      }
    }

    const allowed = ORDER_TRANSITIONS[order.status as OrderStatusType] ?? [];
    if (!allowed.includes(nextStatus)) {
      throw new BadRequestException(`Invalid transition from ${order.status} to ${nextStatus}`);
    }

    if (nextStatus === OrderStatus.CANCELLED) {
      return this.cancelOrder(user, orderId);
    }

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: nextStatus as OrderStatus,
        ...(nextStatus === OrderStatus.PAYMENT_VERIFIED
          ? {
              payment: {
                update: {
                  status: PaymentStatus.COMPLETED,
                  verifiedAt: new Date(),
                },
              },
            }
          : {}),
        statusHistory: { create: { status: nextStatus as OrderStatus } },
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
    });

    const msg = getStatusMessage(nextStatus as OrderStatus);
    this.realtime.emitToUser(updated.customerId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: updated.status,
      partnerId: updated.deliveryPartnerId,
      message: msg,
    });
    this.realtime.emitToOrder(updated.id, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: updated.status,
      partnerId: updated.deliveryPartnerId,
      message: msg,
    });
    this.realtime.emitToAdmin(SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: updated.status,
      partnerId: updated.deliveryPartnerId,
      message: msg,
    });

    if (nextStatus === OrderStatus.PACKED) {
      void this.dispatchService.assignDeliveryPartner(updated.id);
    }

    return serializeOrder(updated, {
      includeDeliveryOtp: user.role === USER_ROLES.ADMIN,
      includePickupOtp: user.role === USER_ROLES.ADMIN || order.deliveryPartnerId === user.id,
    });
  }
}

function getStatusMessage(status: OrderStatus): string {
  const messages: Record<OrderStatus, string> = {
    PLACED: 'Order received! We will start packing soon.',
    PAYMENT_VERIFIED: "Payment confirmed! We're packing your order.",
    PACKING: 'Store staff is packing your items.',
    PACKED: 'Your order is packed and finding a delivery partner...',
    BROADCASTING: 'Your order is packed and finding a delivery partner...',
    ASSIGNED: 'Delivery partner assigned! They are on the way to the store.',
    PICKED_UP: 'Order picked up! Partner is heading to you.',
    ON_THE_WAY: 'Your order is on the way!',
    DELIVERED: 'Order delivered! Enjoy your order.',
    CANCELLED: 'Your order has been cancelled.',
    ASSIGNMENT_FAILED: 'Searching for a delivery partner took longer than expected.',
  };
  return messages[status];
}

@ApiTags('Orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @Roles(USER_ROLES.CUSTOMER)
  @ApiOperation({ summary: 'Create a COD or wallet order (server-computed pricing + atomic stock)' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createOrderSchema))
    body: {
      items: Array<{ productId: string; variantId?: string | null; quantity: number }>;
      addressId: string;
      paymentMethod: 'COD' | 'ONLINE' | 'WALLET';
      couponCode?: string;
      deliveryInstructions?: string[];
      deliveryNote?: string | null;
      idempotencyKey?: string;
    },
  ) {
    const order = await this.ordersService.createCustomerOrder(user.id, body);
    return { success: true, order };
  }

  @Get('my')
  @Roles(USER_ROLES.CUSTOMER)
  @ApiOperation({ summary: 'List authenticated customer orders' })
  async getMy(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, orders: await this.ordersService.getMyOrders(user.id) };
  }

  @Patch(':id/cancel')
  @ApiOperation({ summary: 'Cancel order with ownership check, reason & stock restoration' })
  async cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(cancelOrderSchema)) body: { reason?: string; note?: string },
  ) {
    const order = await this.ordersService.cancelOrder(user, id, body);
    return { success: true, message: 'Order cancelled successfully', order };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get order by ID (owner, assigned partner, or admin)' })
  async getById(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { success: true, order: await this.ordersService.getOrderById(user, id) };
  }

  @Patch(':id/status')
  @Roles(USER_ROLES.ADMIN, USER_ROLES.DELIVERY_PARTNER)
  @ApiOperation({ summary: 'Update order status (validated transition)' })
  async updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateOrderStatusSchema))
    body: { status: OrderStatusType },
  ) {
    const order = await this.ordersService.updateOrderStatus(user, id, body.status);
    return { success: true, order };
  }
}

@Module({
  imports: [CouponsModule, CheckoutModule, DispatchModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
