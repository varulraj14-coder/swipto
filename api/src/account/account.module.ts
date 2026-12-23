import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import * as crypto from 'node:crypto';
import * as multer from 'multer';
import PDFDocument from 'pdfkit';
import { z } from 'zod';
import { USER_ROLES } from '../shared/constants';
import { OrderStatus, PaymentMethod, PaymentStatus, UserRole } from '../shared/database';
import type {
  BusinessSettingsDto,
  NotificationTemplateDto,
  ReorderCheckResultDto,
  SupportCategoryConfigDto,
} from '../shared/types';
import { PrismaService } from '../prisma/prisma.module';
import { StorageService, imageFileFilter } from '../storage/storage.module';
import { CheckoutModule, CheckoutService } from '../checkout/checkout.module';
import { TrackingService } from '../tracking/tracking.module';
import { CurrentUser, Public, Roles, type AuthenticatedUser } from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { serializeOrder } from '../common/serializers';

// ---------------- Validation Schemas ----------------

const updatePreferencesSchema = z.object({
  orderUpdates: z.boolean().optional(),
  smsEnabled: z.boolean().optional(),
  whatsappEnabled: z.boolean().optional(),
  promoOffers: z.boolean().optional(),
  priceDrops: z.boolean().optional(),
  wishlistOffers: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),
});

const deletionRequestSchema = z.object({
  reason: z.string().trim().max(500).optional(),
  confirmText: z.literal('DELETE', {
    errorMap: () => ({ message: 'Type DELETE to confirm your account deletion request' }),
  }),
});

const createTicketSchema = z.object({
  orderId: z.string().trim().max(100).optional().nullable(),
  itemId: z.string().trim().max(100).optional().nullable(),
  category: z.string().trim().min(2).max(80),
  subject: z.string().trim().min(3).max(160),
  description: z.string().trim().min(8).max(3000),
  attachments: z.array(z.string().trim().max(500)).max(5).optional().default([]),
});

const ticketMessageSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  isInternal: z.boolean().optional().default(false),
});

const adminUpdateTicketSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'AWAITING_CUSTOMER', 'RESOLVED', 'CLOSED']).optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
  assignedToId: z.string().trim().max(100).optional().nullable(),
  linkedReturnId: z.string().trim().max(100).optional().nullable(),
});

const faqSchema = z.object({
  category: z.string().trim().min(2).max(80),
  question: z.string().trim().min(5).max(300),
  answer: z.string().trim().min(5).max(3000),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

const createReturnSchema = z.object({
  orderId: z.string().trim().min(1),
  reason: z.string().trim().min(2).max(120),
  resolution: z.enum(['REFUND', 'REPLACEMENT']).default('REFUND'),
  comments: z.string().trim().max(2000).optional().nullable(),
  evidenceUrls: z.array(z.string().trim().max(500)).max(5).optional().default([]),
  items: z
    .array(
      z.object({
        orderItemId: z.string().trim().min(1),
        quantity: z.number().int().min(1).max(999),
      }),
    )
    .min(1, 'Select at least one item'),
});

const adminUpdateReturnSchema = z.object({
  status: z
    .enum([
      'SUBMITTED',
      'UNDER_REVIEW',
      'APPROVED',
      'REJECTED',
      'REPLACEMENT_PROCESSING',
      'REPLACEMENT_DISPATCHED',
      'REPLACEMENT_DELIVERED',
      'REFUND_INITIATED',
      'REFUND_COMPLETED',
      'REFUND_FAILED',
    ])
    .optional(),
  refundAmountPaise: z.number().int().min(0).optional(),
  refundReference: z.string().trim().max(120).optional().nullable(),
  refundDestination: z.string().trim().max(180).optional().nullable(),
  rejectionReason: z.string().trim().max(500).optional().nullable(),
  adminNote: z.string().trim().max(1000).optional().nullable(),
  restockReviewed: z.boolean().optional(),
  createReplacementOrder: z.boolean().optional(),
});

const customerStatusSchema = z.object({
  isActive: z.boolean(),
  note: z.string().trim().max(400).optional(),
});

const processDeletionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'COMPLETED']),
  adminNote: z.string().trim().max(500).optional(),
});

const campaignSchema = z.object({
  title: z.string().trim().min(2).max(140),
  message: z.string().trim().min(4).max(1000),
  image: z.string().trim().max(500).optional().nullable(),
  category: z.enum(['Orders', 'Offers', 'Payments', 'System']).default('Offers'),
  destinationType: z
    .enum(['offers', 'orders', 'category', 'product', 'support', 'returns', 'custom'])
    .default('offers'),
  destinationUrl: z.string().trim().max(300).optional().nullable(),
  ctaLabel: z.string().trim().max(40).optional().nullable(),
  audienceType: z.enum(['ALL', 'ACTIVE_CUSTOMERS', 'MARKETING_OPT_IN']).default('MARKETING_OPT_IN'),
  audienceZoneId: z.string().trim().max(100).optional().nullable(),
  status: z.enum(['DRAFT', 'SCHEDULED', 'ARCHIVED']).optional().default('DRAFT'),
  scheduledAt: z.string().datetime().optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
});

const businessSettingsSchema = z.object({
  returnWindowHours: z.number().int().min(1).max(720).optional(),
  allowReplacement: z.boolean().optional(),
  evidenceRequiredReasons: z.array(z.string().trim().min(1).max(120)).optional(),
  returnReasons: z.array(z.string().trim().min(1).max(120)).optional(),
  codRefundMethod: z.string().trim().min(2).max(300).optional(),
  refundProcessingText: z.string().trim().min(2).max(500).optional(),
  supportEmail: z.string().trim().max(180).optional().nullable(),
  supportPhone: z.string().trim().max(40).optional().nullable(),
  supportWhatsapp: z.string().trim().max(40).optional().nullable(),
  supportHours: z.string().trim().max(120).optional(),
  supportResponseTime: z.string().trim().max(160).optional(),
  supportCategories: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(60),
        label: z.string().trim().min(1).max(80),
        icon: z.string().trim().min(1).max(60),
        description: z.string().trim().max(200).optional(),
      }),
    )
    .optional(),
  invoiceBusinessName: z.string().trim().min(1).max(160).optional(),
  invoiceLogoUrl: z.string().trim().max(500).optional().nullable(),
  invoiceRegisteredAddress: z.string().trim().max(500).optional().nullable(),
  invoiceGstin: z.string().trim().max(40).optional().nullable(),
  invoicePrefix: z.string().trim().min(1).max(16).optional(),
  invoiceFooter: z.string().trim().max(400).optional(),
  invoiceCustomerCare: z.string().trim().max(200).optional().nullable(),
  invoiceShowTaxBreakdown: z.boolean().optional(),
  notificationTemplates: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(60),
        title: z.string().trim().min(1).max(160),
        message: z.string().trim().min(1).max(500),
      }),
    )
    .optional(),
});

const ACTIVE_ORDER_STATUSES: OrderStatus[] = [
  OrderStatus.PLACED,
  OrderStatus.PAYMENT_VERIFIED,
  OrderStatus.PACKING,
  OrderStatus.PACKED,
  OrderStatus.BROADCASTING,
  OrderStatus.ASSIGNED,
  OrderStatus.PICKED_UP,
  OrderStatus.ON_THE_WAY,
  OrderStatus.ASSIGNMENT_FAILED,
];

const PENDING_RETURN_STATUSES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REPLACEMENT_PROCESSING',
  'REPLACEMENT_DISPATCHED',
  'REFUND_INITIATED',
];

const NON_COUNTED_RETURN_STATUSES = ['REJECTED', 'REFUND_FAILED'];

function formatInr(paise: number): string {
  return `INR ${(paise / 100).toFixed(2)}`;
}

function makeCode(prefix: string): string {
  return `${prefix}-${crypto.randomInt(10000, 99999)}`;
}

// ---------------- Account Service ----------------

@Injectable()
export class AccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly checkoutService: CheckoutService,
    private readonly trackingService: TrackingService,
  ) {}

  private async logAudit(
    admin: AuthenticatedUser,
    action: string,
    entityType: string,
    entityId: string,
    note?: string,
    metadata?: Record<string, unknown>,
  ) {
    await this.prisma.adminAuditLog
      .create({
        data: {
          adminId: admin.id,
          adminName: admin.name,
          action,
          entityType,
          entityId,
          note: note ?? null,
          metadata: (metadata ?? null) as never,
        },
      })
      .catch(() => {});
  }

  // ---- Business Settings ----

  async getOrCreateBusinessSettings() {
    let row = await this.prisma.businessSettings.findUnique({ where: { key: 'default' } });
    if (!row) {
      row = await this.prisma.businessSettings.create({
        data: {
          key: 'default',
          supportCategories: [
            {
              id: 'order_issues',
              label: 'Order Issues',
              icon: 'package_2',
              description: 'Missing items, wrong pack size, or order edits',
            },
            {
              id: 'delivery_delay',
              label: 'Delivery Delay',
              icon: 'two_wheeler',
              description: 'ETA updates or delivery partner coordination',
            },
            {
              id: 'payment_issues',
              label: 'Payment Issues',
              icon: 'payments',
              description: 'Failed transactions, double charges, or receipts',
            },
            {
              id: 'damaged_item',
              label: 'Damaged Item',
              icon: 'broken_image',
              description: 'Broken, leaked, or spoiled groceries',
            },
            {
              id: 'returns_refunds',
              label: 'Returns & Refunds',
              icon: 'assignment_return',
              description: 'Refund status, replacements, and eligibility',
            },
            {
              id: 'coupons',
              label: 'Coupons',
              icon: 'local_offer',
              description: 'Promo code terms and discount eligibility',
            },
          ],
          notificationTemplates: [
            {
              key: 'return_submitted',
              title: 'Return Request Submitted',
              message:
                'Your return request {{requestNumber}} for order #{{orderNumber}} has been received and is under review.',
            },
            {
              key: 'return_approved',
              title: 'Return Approved',
              message: 'Your return request {{requestNumber}} has been approved by our team.',
            },
            {
              key: 'refund_initiated',
              title: 'Refund Initiated',
              message: 'Refund for {{requestNumber}} (Order #{{orderNumber}}) has been initiated.',
            },
            {
              key: 'ticket_replied',
              title: 'Support Ticket Updated',
              message: 'Our support team replied to ticket {{ticketNumber}}.',
            },
          ],
        },
      });
    }
    return this.serializeBusinessSettings(row);
  }

  private serializeBusinessSettings(row: {
    returnWindowHours: number;
    allowReplacement: boolean;
    evidenceRequiredReasons: string[];
    returnReasons: string[];
    codRefundMethod: string;
    refundProcessingText: string;
    supportEmail: string | null;
    supportPhone: string | null;
    supportWhatsapp: string | null;
    supportHours: string;
    supportResponseTime: string;
    supportCategories: unknown;
    invoiceBusinessName: string;
    invoiceLogoUrl: string | null;
    invoiceRegisteredAddress: string | null;
    invoiceGstin: string | null;
    invoicePrefix: string;
    invoiceFooter: string;
    invoiceCustomerCare: string | null;
    invoiceShowTaxBreakdown: boolean;
    notificationTemplates: unknown;
  }): BusinessSettingsDto {
    return {
      returnWindowHours: row.returnWindowHours,
      allowReplacement: row.allowReplacement,
      evidenceRequiredReasons: row.evidenceRequiredReasons ?? [],
      returnReasons: row.returnReasons ?? [],
      codRefundMethod: row.codRefundMethod,
      refundProcessingText: row.refundProcessingText,
      supportEmail: row.supportEmail,
      supportPhone: row.supportPhone,
      supportWhatsapp: row.supportWhatsapp,
      supportHours: row.supportHours,
      supportResponseTime: row.supportResponseTime,
      supportCategories: Array.isArray(row.supportCategories)
        ? (row.supportCategories as SupportCategoryConfigDto[])
        : [],
      invoiceBusinessName: row.invoiceBusinessName,
      invoiceLogoUrl: row.invoiceLogoUrl,
      invoiceRegisteredAddress: row.invoiceRegisteredAddress,
      invoiceGstin: row.invoiceGstin,
      invoicePrefix: row.invoicePrefix,
      invoiceFooter: row.invoiceFooter,
      invoiceCustomerCare: row.invoiceCustomerCare,
      invoiceShowTaxBreakdown: row.invoiceShowTaxBreakdown,
      notificationTemplates: Array.isArray(row.notificationTemplates)
        ? (row.notificationTemplates as NotificationTemplateDto[])
        : [],
    };
  }

  async updateBusinessSettings(
    admin: AuthenticatedUser,
    input: z.infer<typeof businessSettingsSchema>,
  ) {
    await this.getOrCreateBusinessSettings();
    const updated = await this.prisma.businessSettings.update({
      where: { key: 'default' },
      data: {
        ...(input.returnWindowHours !== undefined ? { returnWindowHours: input.returnWindowHours } : {}),
        ...(input.allowReplacement !== undefined ? { allowReplacement: input.allowReplacement } : {}),
        ...(input.evidenceRequiredReasons !== undefined
          ? { evidenceRequiredReasons: input.evidenceRequiredReasons }
          : {}),
        ...(input.returnReasons !== undefined ? { returnReasons: input.returnReasons } : {}),
        ...(input.codRefundMethod !== undefined ? { codRefundMethod: input.codRefundMethod } : {}),
        ...(input.refundProcessingText !== undefined
          ? { refundProcessingText: input.refundProcessingText }
          : {}),
        ...(input.supportEmail !== undefined ? { supportEmail: input.supportEmail || null } : {}),
        ...(input.supportPhone !== undefined ? { supportPhone: input.supportPhone || null } : {}),
        ...(input.supportWhatsapp !== undefined
          ? { supportWhatsapp: input.supportWhatsapp || null }
          : {}),
        ...(input.supportHours !== undefined ? { supportHours: input.supportHours } : {}),
        ...(input.supportResponseTime !== undefined
          ? { supportResponseTime: input.supportResponseTime }
          : {}),
        ...(input.supportCategories !== undefined
          ? { supportCategories: input.supportCategories as never }
          : {}),
        ...(input.invoiceBusinessName !== undefined
          ? { invoiceBusinessName: input.invoiceBusinessName }
          : {}),
        ...(input.invoiceLogoUrl !== undefined
          ? { invoiceLogoUrl: input.invoiceLogoUrl || null }
          : {}),
        ...(input.invoiceRegisteredAddress !== undefined
          ? { invoiceRegisteredAddress: input.invoiceRegisteredAddress || null }
          : {}),
        ...(input.invoiceGstin !== undefined ? { invoiceGstin: input.invoiceGstin || null } : {}),
        ...(input.invoicePrefix !== undefined ? { invoicePrefix: input.invoicePrefix } : {}),
        ...(input.invoiceFooter !== undefined ? { invoiceFooter: input.invoiceFooter } : {}),
        ...(input.invoiceCustomerCare !== undefined
          ? { invoiceCustomerCare: input.invoiceCustomerCare || null }
          : {}),
        ...(input.invoiceShowTaxBreakdown !== undefined
          ? { invoiceShowTaxBreakdown: input.invoiceShowTaxBreakdown }
          : {}),
        ...(input.notificationTemplates !== undefined
          ? { notificationTemplates: input.notificationTemplates as never }
          : {}),
      },
    });
    await this.logAudit(admin, 'BUSINESS_SETTINGS_UPDATED', 'BusinessSettings', 'default');
    return this.serializeBusinessSettings(updated);
  }

  // ---- Customer Preferences ----

  async getPreferences(userId: string) {
    let pref = await this.prisma.customerPreferences.findUnique({ where: { userId } });
    if (!pref) {
      pref = await this.prisma.customerPreferences.create({ data: { userId } });
    }
    return {
      orderUpdates: pref.orderUpdates,
      smsEnabled: pref.smsEnabled,
      whatsappEnabled: pref.whatsappEnabled,
      promoOffers: pref.promoOffers,
      priceDrops: pref.priceDrops,
      wishlistOffers: pref.wishlistOffers,
      emailEnabled: pref.emailEnabled,
      updatedAt: pref.updatedAt.toISOString(),
    };
  }

  async updatePreferences(userId: string, input: z.infer<typeof updatePreferencesSchema>) {
    const pref = await this.prisma.customerPreferences.upsert({
      where: { userId },
      create: { userId, ...input },
      update: input,
    });
    return {
      orderUpdates: pref.orderUpdates,
      smsEnabled: pref.smsEnabled,
      whatsappEnabled: pref.whatsappEnabled,
      promoOffers: pref.promoOffers,
      priceDrops: pref.priceDrops,
      wishlistOffers: pref.wishlistOffers,
      emailEnabled: pref.emailEnabled,
      updatedAt: pref.updatedAt.toISOString(),
    };
  }

  // ---- Account Deletion Request ----

  async getMyDeletionRequests(userId: string) {
    const rows = await this.prisma.accountDeletionRequest.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      reason: r.reason,
      status: r.status,
      adminNote: r.adminNote,
      processedAt: r.processedAt ? r.processedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async requestAccountDeletion(userId: string, reason?: string) {
    const [activeOrders, pendingReturns, pendingOrderRefunds, existingPending] =
      await Promise.all([
        this.prisma.order.count({
          where: { customerId: userId, status: { in: ACTIVE_ORDER_STATUSES } },
        }),
        this.prisma.returnRequest.count({
          where: { customerId: userId, status: { in: PENDING_RETURN_STATUSES } },
        }),
        this.prisma.order.count({
          where: {
            customerId: userId,
            refundStatus: { in: ['PENDING_INITIATION', 'INITIATED'] },
          },
        }),
        this.prisma.accountDeletionRequest.findFirst({
          where: { userId, status: 'PENDING' },
        }),
      ]);

    if (activeOrders > 0) {
      throw new ConflictException(
        `Cannot request account deletion while you have ${activeOrders} active order(s).`,
      );
    }
    if (pendingReturns > 0 || pendingOrderRefunds > 0) {
      throw new ConflictException(
        'Cannot request account deletion while a return or refund is still pending.',
      );
    }
    if (existingPending) {
      throw new ConflictException('You already have a pending account deletion request.');
    }

    const row = await this.prisma.accountDeletionRequest.create({
      data: {
        userId,
        reason: reason?.trim() || null,
        status: 'PENDING',
      },
    });
    return {
      id: row.id,
      userId: row.userId,
      reason: row.reason,
      status: row.status,
      adminNote: row.adminNote,
      processedAt: null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  // ---- Filtered Customer Orders & Reorder Validation ----

  async listCustomerOrdersFiltered(
    userId: string,
    opts: { filter?: string; q?: string; page?: number; limit?: number },
  ) {
    const page = Math.max(1, Number(opts.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(opts.limit) || 10));
    const filter = (opts.filter || 'All').toLowerCase();
    const search = (opts.q || '').trim().toLowerCase();

    const [orders, userReturns] = await Promise.all([
      this.prisma.order.findMany({
        where: { customerId: userId },
        include: {
          items: { include: { product: { select: { brand: true } } } },
          addressSnapshot: true,
          payment: true,
          statusHistory: { orderBy: { createdAt: 'asc' } },
          rating: true,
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
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.returnRequest.findMany({
        where: { customerId: userId },
        select: { orderId: true, status: true },
      }),
    ]);

    const refundedOrderIds = new Set(
      userReturns
        .filter((r) => ['REFUND_INITIATED', 'REFUND_COMPLETED'].includes(r.status))
        .map((r) => r.orderId),
    );

    let filtered = orders;
    if (filter === 'active') {
      filtered = filtered.filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status));
    } else if (filter === 'delivered') {
      filtered = filtered.filter((o) => o.status === OrderStatus.DELIVERED);
    } else if (filter === 'cancelled') {
      filtered = filtered.filter((o) => o.status === OrderStatus.CANCELLED);
    } else if (filter === 'refunded') {
      filtered = filtered.filter(
        (o) =>
          refundedOrderIds.has(o.id) ||
          o.refundStatus === 'INITIATED' ||
          o.refundStatus === 'COMPLETED',
      );
    }

    if (search) {
      filtered = filtered.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(search) ||
          o.id.toLowerCase().includes(search) ||
          o.items.some(
            (i) =>
              i.productName.toLowerCase().includes(search) ||
              (i.product?.brand ?? '').toLowerCase().includes(search),
          ),
      );
    }

    const total = filtered.length;
    const sliced = filtered.slice((page - 1) * limit, page * limit);
    return {
      orders: sliced.map((o) => ({
        ...serializeOrder(o, { includeDeliveryOtp: true, includePickupOtp: false }),
        hasRefund:
          refundedOrderIds.has(o.id) ||
          o.refundStatus === 'INITIATED' ||
          o.refundStatus === 'COMPLETED',
      })),
      total,
      page,
      limit,
      hasMore: page * limit < total,
    };
  }

  async checkReorder(userId: string, orderId: string): Promise<ReorderCheckResultDto> {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, customerId: userId },
      include: { items: true },
    });
    if (!order) throw new NotFoundException('Order not found');

    const productIds = Array.from(new Set(order.items.map((i) => i.productId)));
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      include: {
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        variants: true,
      },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    const resultItems: ReorderCheckResultDto['items'] = [];
    let unavailableCount = 0;
    let priceChangedCount = 0;

    for (const item of order.items) {
      const product = productMap.get(item.productId);
      if (!product || !product.isActive || product.status === 'DRAFT') {
        unavailableCount++;
        resultItems.push({
          productId: item.productId,
          variantId: item.variantId,
          productName: item.productName,
          variantLabel: item.variantLabel,
          image: item.productImage,
          requestedQty: item.quantity,
          eligibleQty: 0,
          previousUnitPricePaise: item.unitPricePaise,
          currentUnitPricePaise: item.unitPricePaise,
          priceChanged: false,
          available: false,
          reason: 'Product is no longer available',
        });
        continue;
      }

      const variant = item.variantId
        ? product.variants.find((v) => v.id === item.variantId)
        : product.variants.find((v) => v.isDefault) ?? null;

      if (item.variantId && (!variant || !variant.isAvailable)) {
        unavailableCount++;
        resultItems.push({
          productId: product.id,
          variantId: item.variantId,
          productName: product.name,
          variantLabel: item.variantLabel,
          image: variant?.image || product.images[0]?.url || item.productImage,
          requestedQty: item.quantity,
          eligibleQty: 0,
          previousUnitPricePaise: item.unitPricePaise,
          currentUnitPricePaise: variant?.pricePaise ?? product.pricePaise,
          priceChanged: false,
          available: false,
          reason: 'Selected pack size is unavailable',
        });
        continue;
      }

      const currentPricePaise = variant ? variant.pricePaise : product.pricePaise;
      const availableStock = variant ? variant.stock : product.stock;
      const priceChanged = currentPricePaise !== item.unitPricePaise;
      if (priceChanged) priceChangedCount++;

      if (availableStock <= 0) {
        unavailableCount++;
        resultItems.push({
          productId: product.id,
          variantId: variant?.id ?? null,
          productName: product.name,
          variantLabel: variant ? `${variant.packSize}${variant.unit ? ` ${variant.unit}` : ''}` : item.variantLabel,
          image: variant?.image || product.images[0]?.url || item.productImage,
          requestedQty: item.quantity,
          eligibleQty: 0,
          previousUnitPricePaise: item.unitPricePaise,
          currentUnitPricePaise: currentPricePaise,
          priceChanged,
          available: false,
          reason: 'Currently out of stock',
        });
        continue;
      }

      const eligibleQty = Math.min(item.quantity, availableStock);
      resultItems.push({
        productId: product.id,
        variantId: variant?.id ?? null,
        productName: product.name,
        variantLabel: variant ? `${variant.packSize}${variant.unit ? ` ${variant.unit}` : ''}` : item.variantLabel,
        image: variant?.image || product.images[0]?.url || item.productImage,
        requestedQty: item.quantity,
        eligibleQty,
        previousUnitPricePaise: item.unitPricePaise,
        currentUnitPricePaise: currentPricePaise,
        priceChanged,
        available: true,
        reason: eligibleQty < item.quantity ? `Only ${eligibleQty} left in stock` : null,
      });
    }

    // Check default delivery address serviceability if customer has one
    let deliveryServiceable: boolean | null = null;
    let deliveryReason: string | null = null;
    const defaultAddr = await this.prisma.customerAddress.findFirst({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    if (defaultAddr) {
      const svc = await this.checkoutService.checkServiceability(userId, {
        pincode: defaultAddr.pincode,
        lat: defaultAddr.lat,
        lng: defaultAddr.lng,
      });
      deliveryServiceable = svc.serviceable;
      deliveryReason = svc.serviceable ? null : svc.reason ?? 'Address is currently outside delivery area';
    }

    return {
      items: resultItems,
      unavailableCount,
      priceChangedCount,
      deliveryServiceable,
      deliveryReason,
    };
  }

  // ---- Real PDF Invoice Generation ----

  async generateInvoicePdf(user: AuthenticatedUser, orderId: string): Promise<{ buffer: Buffer; filename: string }> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        addressSnapshot: true,
        payment: true,
        customer: { select: { name: true, email: true, phone: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (user.role !== USER_ROLES.ADMIN && order.customerId !== user.id) {
      throw new ForbiddenException('You are not authorized to download this invoice');
    }

    const biz = await this.getOrCreateBusinessSettings();
    const invoiceNum = `${biz.invoicePrefix}-${order.orderNumber.replace(/^SWP-?/i, '')}`;

    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 48 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header bar
      doc.rect(48, 42, 499, 64).fill('#EFFAF3');
      doc.fillColor('#006B39').fontSize(22).font('Helvetica-Bold').text(biz.invoiceBusinessName || 'Swipto', 62, 54);
      doc.fillColor('#525252').fontSize(9).font('Helvetica');
      const addrLine = biz.invoiceRegisteredAddress || 'Address not configured';
      doc.text(addrLine, 62, 80, { width: 290 });
      if (biz.invoiceGstin) {
        doc.text(`GSTIN: ${biz.invoiceGstin}`, 62, 92);
      }

      doc.fillColor('#161616').fontSize(14).font('Helvetica-Bold').text('TAX INVOICE', 370, 56, { align: 'right', width: 162 });
      doc.fillColor('#525252').fontSize(9).font('Helvetica');
      doc.text(`Invoice #: ${invoiceNum}`, 350, 74, { align: 'right', width: 182 });
      doc.text(`Order #: ${order.orderNumber}`, 350, 86, { align: 'right', width: 182 });
      doc.text(`Date: ${order.createdAt.toLocaleDateString('en-IN')}`, 350, 98, { align: 'right', width: 182 });

      // Customer & Delivery details
      let y = 128;
      doc.fillColor('#006B39').fontSize(10).font('Helvetica-Bold').text('Billed / Delivered To', 48, y);
      y += 15;
      doc.fillColor('#161616').fontSize(10).font('Helvetica-Bold').text(order.addressSnapshot?.recipientName || order.customer?.name || 'Customer', 48, y);
      y += 13;
      doc.fillColor('#525252').fontSize(9).font('Helvetica');
      const fullAddr = [
        order.addressSnapshot?.houseNo,
        order.addressSnapshot?.buildingName,
        order.addressSnapshot?.street,
        order.addressSnapshot?.area,
        order.addressSnapshot?.city,
        order.addressSnapshot?.state,
        order.addressSnapshot?.pincode,
      ]
        .filter(Boolean)
        .join(', ');
      if (fullAddr) {
        doc.text(fullAddr, 48, y, { width: 320 });
        y += 26;
      }
      if (order.addressSnapshot?.phone || order.customer?.phone) {
        doc.text(`Phone: ${order.addressSnapshot?.phone || order.customer?.phone}`, 48, y);
      }

      // Payment summary on right
      doc.fillColor('#006B39').fontSize(10).font('Helvetica-Bold').text('Payment Info', 375, 128);
      doc.fillColor('#525252').fontSize(9).font('Helvetica');
      doc.text(`Method: ${order.payment?.method || 'COD'}`, 375, 143);
      doc.text(`Status: ${order.payment?.status || 'PENDING'}`, 375, 156);
      if (order.payment?.gatewayPaymentId) {
        doc.text(`Ref: ${order.payment.gatewayPaymentId.slice(-12)}`, 375, 169);
      }

      // Items table
      y = Math.max(y + 28, 200);
      doc.rect(48, y, 499, 24).fill('#008749');
      doc.fillColor('#FFFFFF').fontSize(9).font('Helvetica-Bold');
      doc.text('Item', 56, y + 7, { width: 240 });
      doc.text('Qty', 305, y + 7, { width: 45, align: 'right' });
      doc.text('Unit Price', 360, y + 7, { width: 85, align: 'right' });
      doc.text('Total', 455, y + 7, { width: 82, align: 'right' });
      y += 28;

      doc.fillColor('#161616').fontSize(9).font('Helvetica');
      for (const item of order.items) {
        if (y > 700) {
          doc.addPage();
          y = 50;
        }
        const label = item.variantLabel ? `${item.productName} (${item.variantLabel})` : item.productName;
        doc.text(label, 56, y, { width: 240 });
        doc.text(String(item.quantity), 305, y, { width: 45, align: 'right' });
        doc.text(formatInr(item.unitPricePaise), 360, y, { width: 85, align: 'right' });
        doc.text(formatInr(item.lineTotalPaise), 455, y, { width: 82, align: 'right' });
        y += 18;
        doc.moveTo(48, y - 3).lineTo(547, y - 3).strokeColor('#E8E8E8').lineWidth(0.5).stroke();
      }

      // Totals
      y += 14;
      const summaryRow = (label: string, val: string, bold = false) => {
        doc.fillColor(bold ? '#161616' : '#525252').fontSize(bold ? 11 : 9).font(bold ? 'Helvetica-Bold' : 'Helvetica');
        doc.text(label, 330, y, { width: 120, align: 'right' });
        doc.text(val, 455, y, { width: 82, align: 'right' });
        y += bold ? 18 : 14;
      };

      summaryRow('Item Total', formatInr(order.subtotalPaise));
      if (order.productDiscountPaise > 0) summaryRow('Product Discount', `- ${formatInr(order.productDiscountPaise)}`);
      if (order.discountPaise > 0) summaryRow('Coupon Discount', `- ${formatInr(order.discountPaise)}`);
      if (order.handlingFeePaise > 0) summaryRow('Handling Charge', formatInr(order.handlingFeePaise));
      if (order.platformFeePaise > 0) summaryRow('Platform Fee', formatInr(order.platformFeePaise));
      summaryRow('Delivery Fee', order.deliveryChargePaise === 0 ? 'FREE' : formatInr(order.deliveryChargePaise));
      if (biz.invoiceShowTaxBreakdown && order.taxPaise > 0) {
        summaryRow('Taxes (included/applied)', formatInr(order.taxPaise));
      }
      doc.moveTo(340, y - 2).lineTo(547, y - 2).strokeColor('#008749').lineWidth(1).stroke();
      y += 4;
      summaryRow('Grand Total', formatInr(order.totalPaise), true);

      // Footer
      y += 30;
      doc.fillColor('#737373').fontSize(8.5).font('Helvetica');
      if (biz.invoiceCustomerCare || biz.supportEmail || biz.supportPhone) {
        doc.text(
          `Customer Care: ${biz.invoiceCustomerCare || [biz.supportPhone, biz.supportEmail].filter(Boolean).join(' • ')}`,
          48,
          y,
          { width: 499, align: 'center' },
        );
        y += 14;
      }
      doc.text(biz.invoiceFooter, 48, y, { width: 499, align: 'center' });
      doc.end();
    });

    return { buffer, filename: `${invoiceNum}.pdf` };
  }

  // ---- FAQs ----

  async getPublicFaqs(category?: string, q?: string) {
    const where: Record<string, unknown> = { isActive: true };
    if (category && category !== 'All') where.category = category;
    const rows = await this.prisma.faqItem.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    const query = (q || '').trim().toLowerCase();
    return rows
      .filter((r) => !query || r.question.toLowerCase().includes(query) || r.answer.toLowerCase().includes(query) || r.category.toLowerCase().includes(query))
      .map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      }));
  }

  async adminListFaqs() {
    const rows = await this.prisma.faqItem.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async adminCreateFaq(admin: AuthenticatedUser, input: z.infer<typeof faqSchema>) {
    const row = await this.prisma.faqItem.create({ data: input });
    await this.logAudit(admin, 'FAQ_CREATED', 'FaqItem', row.id, row.question);
    return { ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
  }

  async adminUpdateFaq(admin: AuthenticatedUser, id: string, input: Partial<z.infer<typeof faqSchema>>) {
    const row = await this.prisma.faqItem.update({ where: { id }, data: input });
    await this.logAudit(admin, 'FAQ_UPDATED', 'FaqItem', row.id, row.question);
    return { ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() };
  }

  async adminDeleteFaq(admin: AuthenticatedUser, id: string) {
    await this.prisma.faqItem.delete({ where: { id } });
    await this.logAudit(admin, 'FAQ_DELETED', 'FaqItem', id);
    return { success: true };
  }

  // ---- Support Tickets (Internal notes strictly hidden from customers!) ----

  private serializeTicket(row: any, includeInternal: boolean) {
    return {
      id: row.id,
      ticketNumber: row.ticketNumber,
      customerId: row.customerId,
      customer: row.customer ?? null,
      orderId: row.orderId,
      orderNumber: row.orderNumber,
      itemId: row.itemId,
      category: row.category,
      subject: row.subject,
      description: row.description,
      priority: row.priority,
      status: row.status,
      assignedToId: row.assignedToId,
      assignedTo: row.assignedTo ?? null,
      linkedReturnId: row.linkedReturnId,
      attachments: row.attachments ?? [],
      messages: (row.messages ?? [])
        .filter((m: any) => includeInternal || !m.isInternal)
        .map((m: any) => ({
          id: m.id,
          ticketId: m.ticketId,
          senderId: m.senderId,
          senderRole: m.senderRole,
          senderName: m.senderName,
          message: m.message,
          ...(includeInternal ? { isInternal: m.isInternal } : {}),
          createdAt: m.createdAt.toISOString(),
        })),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async listMyTickets(userId: string) {
    const rows = await this.prisma.supportTicket.findMany({
      where: { customerId: userId },
      include: {
        messages: { where: { isInternal: false }, orderBy: { createdAt: 'asc' } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map((r) => this.serializeTicket(r, false));
  }

  async createTicket(user: AuthenticatedUser, input: z.infer<typeof createTicketSchema>) {
    let orderNumber: string | null = null;
    if (input.orderId) {
      const order = await this.prisma.order.findFirst({
        where: { id: input.orderId, customerId: user.id },
        include: { items: true },
      });
      if (!order) throw new BadRequestException('Selected order not found');
      if (input.itemId && !order.items.some((i) => i.id === input.itemId)) {
        throw new BadRequestException('Selected item does not belong to this order');
      }
      orderNumber = order.orderNumber;
    }

    const row = await this.prisma.supportTicket.create({
      data: {
        ticketNumber: makeCode('SUP'),
        customerId: user.id,
        orderId: input.orderId || null,
        orderNumber,
        itemId: input.itemId || null,
        category: input.category,
        subject: input.subject,
        description: input.description,
        attachments: input.attachments ?? [],
        status: 'OPEN',
        priority: 'NORMAL',
      },
      include: { messages: true },
    });
    return this.serializeTicket(row, false);
  }

  async addCustomerTicketMessage(user: AuthenticatedUser, ticketId: string, message: string) {
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id: ticketId, customerId: user.id },
    });
    if (!ticket) throw new NotFoundException('Support ticket not found');
    const created = await this.prisma.supportTicketMessage.create({
      data: {
        ticketId: ticket.id,
        senderId: user.id,
        senderRole: user.role,
        senderName: user.name,
        message,
        isInternal: false, // Customers can NEVER create internal notes
      },
    });
    if (ticket.status === 'AWAITING_CUSTOMER') {
      await this.prisma.supportTicket.update({
        where: { id: ticket.id },
        data: { status: 'IN_PROGRESS' },
      });
    } else {
      await this.prisma.supportTicket.update({
        where: { id: ticket.id },
        data: { updatedAt: new Date() },
      });
    }
    return {
      id: created.id,
      ticketId: created.ticketId,
      senderId: created.senderId,
      senderRole: created.senderRole,
      senderName: created.senderName,
      message: created.message,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async adminListTickets(filter?: { status?: string; q?: string }) {
    const where: Record<string, unknown> = {};
    if (filter?.status && filter.status !== 'ALL') where.status = filter.status;
    const rows = await this.prisma.supportTicket.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true } },
        assignedTo: { select: { id: true, name: true } },
        messages: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    const q = (filter?.q || '').trim().toLowerCase();
    return rows
      .filter(
        (r) =>
          !q ||
          r.ticketNumber.toLowerCase().includes(q) ||
          r.subject.toLowerCase().includes(q) ||
          (r.orderNumber ?? '').toLowerCase().includes(q) ||
          r.customer.name.toLowerCase().includes(q) ||
          (r.customer.email ?? '').toLowerCase().includes(q),
      )
      .map((r) => this.serializeTicket(r, true));
  }

  async adminUpdateTicket(
    admin: AuthenticatedUser,
    id: string,
    input: z.infer<typeof adminUpdateTicketSchema>,
  ) {
    const row = await this.prisma.supportTicket.update({
      where: { id },
      data: {
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.assignedToId !== undefined ? { assignedToId: input.assignedToId || null } : {}),
        ...(input.linkedReturnId !== undefined ? { linkedReturnId: input.linkedReturnId || null } : {}),
      },
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true } },
        assignedTo: { select: { id: true, name: true } },
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });
    await this.logAudit(admin, 'TICKET_UPDATED', 'SupportTicket', id, JSON.stringify(input));
    return this.serializeTicket(row, true);
  }

  async adminReplyTicket(
    admin: AuthenticatedUser,
    id: string,
    input: z.infer<typeof ticketMessageSchema>,
  ) {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) throw new NotFoundException('Support ticket not found');
    const msg = await this.prisma.supportTicketMessage.create({
      data: {
        ticketId: ticket.id,
        senderId: admin.id,
        senderRole: admin.role,
        senderName: admin.name,
        message: input.message,
        isInternal: Boolean(input.isInternal),
      },
    });
    if (!input.isInternal) {
      await this.prisma.supportTicket.update({
        where: { id: ticket.id },
        data: { status: ticket.status === 'OPEN' ? 'IN_PROGRESS' : ticket.status, updatedAt: new Date() },
      });
      await this.trackingService.createNotification({
        userId: ticket.customerId,
        orderId: ticket.orderId,
        category: 'Orders',
        title: `Support Reply: ${ticket.ticketNumber}`,
        message: input.message.slice(0, 140),
        ctaLabel: 'View Ticket',
        destinationUrl: '/account/support',
        type: 'SUPPORT',
      });
    }
    await this.logAudit(
      admin,
      input.isInternal ? 'TICKET_INTERNAL_NOTE' : 'TICKET_REPLIED',
      'SupportTicket',
      id,
    );
    return {
      id: msg.id,
      ticketId: msg.ticketId,
      senderId: msg.senderId,
      senderRole: msg.senderRole,
      senderName: msg.senderName,
      message: msg.message,
      isInternal: msg.isInternal,
      createdAt: msg.createdAt.toISOString(),
    };
  }

  // ---- Returns & Refunds (Partial qty, duplicate guard, server refund cap, no auto-restock!) ----

  private serializeReturn(row: any) {
    return {
      id: row.id,
      requestNumber: row.requestNumber,
      customerId: row.customerId,
      customer: row.customer ?? null,
      orderId: row.orderId,
      orderNumber: row.orderNumber,
      reason: row.reason,
      resolution: row.resolution,
      status: row.status,
      comments: row.comments,
      evidenceUrls: row.evidenceUrls ?? [],
      refundAmountPaise: row.refundAmountPaise,
      refundAmount: Math.round(row.refundAmountPaise) / 100,
      refundDestination: row.refundDestination,
      refundReference: row.refundReference,
      rejectionReason: row.rejectionReason,
      adminNote: row.adminNote,
      replacementOrderId: row.replacementOrderId,
      restockReviewed: row.restockReviewed,
      items: row.items ?? [],
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async getEligibleOrdersForReturn(userId: string) {
    const biz = await this.getOrCreateBusinessSettings();
    const cutoff = new Date(Date.now() - biz.returnWindowHours * 60 * 60 * 1000);
    const [orders, existingReturns] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          customerId: userId,
          status: OrderStatus.DELIVERED,
          OR: [{ deliveredAt: { gte: cutoff } }, { deliveredAt: null, updatedAt: { gte: cutoff } }],
        },
        include: { items: true, payment: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.returnRequest.findMany({
        where: {
          customerId: userId,
          status: { notIn: NON_COUNTED_RETURN_STATUSES },
        },
        include: { items: true },
      }),
    ]);

    const usedQtyByItem = new Map<string, number>();
    for (const r of existingReturns) {
      for (const it of r.items) {
        usedQtyByItem.set(it.orderItemId, (usedQtyByItem.get(it.orderItemId) ?? 0) + it.quantity);
      }
    }

    return orders
      .map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        totalPaise: o.totalPaise,
        totalAmount: o.totalPaise / 100,
        paymentMethod: o.payment?.method ?? 'COD',
        deliveredAt: (o.deliveredAt ?? o.updatedAt).toISOString(),
        items: o.items.map((it) => {
          const alreadyReturned = usedQtyByItem.get(it.id) ?? 0;
          return {
            id: it.id,
            productId: it.productId,
            variantId: it.variantId,
            productName: it.productName,
            variantLabel: it.variantLabel,
            productImage: it.productImage,
            quantity: it.quantity,
            alreadyReturnedQty: alreadyReturned,
            remainingReturnableQty: Math.max(0, it.quantity - alreadyReturned),
            unitPricePaise: it.unitPricePaise,
          };
        }),
      }))
      .filter((o) => o.items.some((i) => i.remainingReturnableQty > 0));
  }

  async listMyReturns(userId: string) {
    const rows = await this.prisma.returnRequest.findMany({
      where: { customerId: userId },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.serializeReturn(r));
  }

  async createReturnRequest(user: AuthenticatedUser, input: z.infer<typeof createReturnSchema>) {
    const biz = await this.getOrCreateBusinessSettings();
    if (input.resolution === 'REPLACEMENT' && !biz.allowReplacement) {
      throw new BadRequestException('Replacements are currently disabled by store policy.');
    }
    if (
      biz.evidenceRequiredReasons.some((r) => r.toLowerCase() === input.reason.toLowerCase()) &&
      (!input.evidenceUrls || input.evidenceUrls.length === 0)
    ) {
      throw new BadRequestException(`Photo evidence is required for reason "${input.reason}".`);
    }

    const order = await this.prisma.order.findFirst({
      where: { id: input.orderId, customerId: user.id },
      include: { items: true, payment: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== OrderStatus.DELIVERED) {
      throw new BadRequestException('Only delivered orders are eligible for returns or refunds.');
    }

    const deliveredRef = order.deliveredAt ?? order.updatedAt;
    const windowMs = biz.returnWindowHours * 60 * 60 * 1000;
    if (Date.now() - deliveredRef.getTime() > windowMs) {
      throw new BadRequestException(
        `The ${biz.returnWindowHours}-hour return window for this order has expired.`,
      );
    }

    // Check prior active/completed returns to prevent duplicate quantity returns
    const priorReturns = await this.prisma.returnRequest.findMany({
      where: { orderId: order.id, status: { notIn: NON_COUNTED_RETURN_STATUSES } },
      include: { items: true },
    });
    const usedQtyByItem = new Map<string, number>();
    let alreadyRefundedPaise = 0;
    for (const r of priorReturns) {
      alreadyRefundedPaise += r.refundAmountPaise;
      for (const it of r.items) {
        usedQtyByItem.set(it.orderItemId, (usedQtyByItem.get(it.orderItemId) ?? 0) + it.quantity);
      }
    }

    const itemMap = new Map(order.items.map((i) => [i.id, i]));
    const requestedLines: Array<{
      orderItemId: string;
      productId: string;
      variantId: string | null;
      productName: string;
      variantLabel: string | null;
      quantity: number;
      unitPricePaise: number;
      refundPaise: number;
    }> = [];

    let calculatedRefundPaise = 0;
    for (const reqItem of input.items) {
      const oi = itemMap.get(reqItem.orderItemId);
      if (!oi) {
        throw new BadRequestException('One of the selected items does not belong to this order.');
      }
      const alreadyUsed = usedQtyByItem.get(oi.id) ?? 0;
      if (alreadyUsed + reqItem.quantity > oi.quantity) {
        throw new BadRequestException(
          `Return quantity exceeds remaining returnable quantity for ${oi.productName} (max ${Math.max(0, oi.quantity - alreadyUsed)}).`,
        );
      }
      const lineRefund = oi.unitPricePaise * reqItem.quantity;
      calculatedRefundPaise += lineRefund;
      requestedLines.push({
        orderItemId: oi.id,
        productId: oi.productId,
        variantId: oi.variantId,
        productName: oi.productName,
        variantLabel: oi.variantLabel,
        quantity: reqItem.quantity,
        unitPricePaise: oi.unitPricePaise,
        refundPaise: lineRefund,
      });
    }

    // Cap refund strictly at remaining net amount actually paid on the order
    const maxRefundablePaise = Math.max(0, order.totalPaise - alreadyRefundedPaise);
    const refundAmountPaise = Math.min(calculatedRefundPaise, maxRefundablePaise);
    const refundDestination =
      order.payment?.method === PaymentMethod.ONLINE
        ? 'Original Payment Method'
        : biz.codRefundMethod;

    const created = await this.prisma.returnRequest.create({
      data: {
        requestNumber: makeCode('RET'),
        customerId: user.id,
        orderId: order.id,
        orderNumber: order.orderNumber,
        reason: input.reason,
        resolution: input.resolution,
        status: 'SUBMITTED', // Never auto-approve!
        comments: input.comments?.trim() || null,
        evidenceUrls: input.evidenceUrls ?? [],
        refundAmountPaise,
        refundDestination,
        restockReviewed: false,
        items: { create: requestedLines },
      },
      include: { items: true },
    });

    await this.trackingService.createNotification({
      userId: user.id,
      orderId: order.id,
      category: 'Payments',
      title: `Return Request ${created.requestNumber} Submitted`,
      message: `We received your ${input.resolution.toLowerCase()} request for order #${order.orderNumber}.`,
      ctaLabel: 'Track Return',
      destinationUrl: '/account/returns',
      type: 'REFUND',
    });

    return this.serializeReturn(created);
  }

  async adminListReturns(status?: string) {
    const where: Record<string, unknown> = {};
    if (status && status !== 'ALL') where.status = status;
    const rows = await this.prisma.returnRequest.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true } },
        items: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.serializeReturn(r));
  }

  async adminUpdateReturn(
    admin: AuthenticatedUser,
    id: string,
    input: z.infer<typeof adminUpdateReturnSchema>,
  ) {
    const existing = await this.prisma.returnRequest.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!existing) throw new NotFoundException('Return request not found');

    const order = await this.prisma.order.findUnique({
      where: { id: existing.orderId },
      include: { addressSnapshot: true, payment: true },
    });
    if (!order) throw new NotFoundException('Original order not found');

    if (input.status === 'REJECTED' && !input.rejectionReason?.trim() && !existing.rejectionReason) {
      throw new BadRequestException('A rejection reason is required when rejecting a return.');
    }

    if (input.refundAmountPaise !== undefined && input.refundAmountPaise > order.totalPaise) {
      throw new BadRequestException('Refund amount cannot exceed the original order total paid.');
    }

    let replacementOrderId = existing.replacementOrderId;

    // Optional: create linked replacement order (zero duplicate charge, verifies real stock!)
    if (input.createReplacementOrder && !replacementOrderId) {
      replacementOrderId = await this.prisma.$transaction(async (tx) => {
        for (const it of existing.items) {
          if (it.variantId) {
            const v = await tx.productVariant.findUnique({ where: { id: it.variantId } });
            if (!v || v.stock < it.quantity) {
              throw new ConflictException(`Insufficient variant stock for replacement: ${it.productName}`);
            }
            await tx.productVariant.update({
              where: { id: v.id },
              data: { stock: { decrement: it.quantity } },
            });
            const agg = await tx.productVariant.aggregate({
              where: { productId: it.productId },
              _sum: { stock: true },
            });
            await tx.product.update({
              where: { id: it.productId },
              data: { stock: agg._sum.stock ?? 0 },
            });
          } else {
            const p = await tx.product.findUnique({ where: { id: it.productId } });
            if (!p || p.stock < it.quantity) {
              throw new ConflictException(`Insufficient stock for replacement: ${it.productName}`);
            }
            await tx.product.update({
              where: { id: it.productId },
              data: { stock: { decrement: it.quantity } },
            });
          }
        }

        const repOrder = await tx.order.create({
          data: {
            orderNumber: `REP-${crypto.randomInt(100000, 999999)}`,
            customerId: existing.customerId,
            status: OrderStatus.PLACED,
            subtotalPaise: 0,
            totalPaise: 0,
            deliveryChargePaise: 0,
            deliveryNote: `Replacement for return ${existing.requestNumber} (Order #${existing.orderNumber})`,
            items: {
              create: existing.items.map((it) => ({
                productId: it.productId,
                variantId: it.variantId,
                variantLabel: it.variantLabel,
                productName: it.productName,
                quantity: it.quantity,
                unitPricePaise: 0,
                lineTotalPaise: 0,
              })),
            },
            ...(order.addressSnapshot
              ? {
                  addressSnapshot: {
                    create: {
                      label: order.addressSnapshot.label,
                      recipientName: order.addressSnapshot.recipientName,
                      houseNo: order.addressSnapshot.houseNo,
                      buildingName: order.addressSnapshot.buildingName,
                      street: order.addressSnapshot.street,
                      area: order.addressSnapshot.area,
                      landmark: order.addressSnapshot.landmark,
                      city: order.addressSnapshot.city,
                      state: order.addressSnapshot.state,
                      pincode: order.addressSnapshot.pincode,
                      phone: order.addressSnapshot.phone,
                      lat: order.addressSnapshot.lat,
                      lng: order.addressSnapshot.lng,
                    },
                  },
                }
              : {}),
            payment: {
              create: {
                method: PaymentMethod.COD,
                status: PaymentStatus.COMPLETED,
                amountPaise: 0,
                verifiedAt: new Date(),
              },
            },
            statusHistory: {
              create: {
                status: OrderStatus.PLACED,
                note: `Linked replacement order for ${existing.requestNumber}`,
                updatedById: admin.id,
                updatedByRole: admin.role,
              },
            },
          },
        });
        return repOrder.id;
      });
    }

    const updated = await this.prisma.returnRequest.update({
      where: { id },
      data: {
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.refundAmountPaise !== undefined ? { refundAmountPaise: input.refundAmountPaise } : {}),
        ...(input.refundReference !== undefined ? { refundReference: input.refundReference || null } : {}),
        ...(input.refundDestination !== undefined
          ? { refundDestination: input.refundDestination || null }
          : {}),
        ...(input.rejectionReason !== undefined ? { rejectionReason: input.rejectionReason || null } : {}),
        ...(input.adminNote !== undefined ? { adminNote: input.adminNote || null } : {}),
        ...(input.restockReviewed !== undefined ? { restockReviewed: input.restockReviewed } : {}),
        ...(replacementOrderId ? { replacementOrderId } : {}),
      },
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true } },
        items: true,
      },
    });

    if (input.status && ['REFUND_INITIATED', 'REFUND_COMPLETED', 'REFUND_FAILED'].includes(input.status)) {
      const mappedOrderRefund =
        input.status === 'REFUND_COMPLETED'
          ? 'COMPLETED'
          : input.status === 'REFUND_INITIATED'
            ? 'INITIATED'
            : 'FAILED';
      await this.prisma.order.update({
        where: { id: order.id },
        data: {
          refundStatus: mappedOrderRefund,
          ...(input.refundReference ? { refundReference: input.refundReference } : {}),
        },
      });
    }

    if (input.status && input.status !== existing.status) {
      await this.trackingService.createNotification({
        userId: existing.customerId,
        orderId: existing.orderId,
        category: 'Payments',
        title: `Return ${existing.requestNumber}: ${input.status.replace(/_/g, ' ')}`,
        message:
          input.status === 'REJECTED'
            ? `Your return request was rejected: ${input.rejectionReason || 'See details'}`
            : `Your ${existing.resolution.toLowerCase()} for order #${existing.orderNumber} is now ${input.status.toLowerCase().replace(/_/g, ' ')}.`,
        ctaLabel: 'View Status',
        destinationUrl: '/account/returns',
        type: 'REFUND',
      });
    }

    await this.logAudit(admin, 'RETURN_UPDATED', 'ReturnRequest', id, input.status ?? 'updated', {
      replacementOrderId,
      refundReference: input.refundReference ?? null,
    });
    return this.serializeReturn(updated);
  }

  // ---- Admin Customer Management ----

  async adminListCustomers(q?: string) {
    const users = await this.prisma.user.findMany({
      where: { role: UserRole.CUSTOMER },
      include: {
        _count: {
          select: { customerOrders: true, supportTickets: true, returnRequests: true },
        },
        preferences: true,
        deletionRequests: { where: { status: 'PENDING' }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
    });
    const search = (q || '').trim().toLowerCase();
    return users
      .filter(
        (u) =>
          !search ||
          u.name.toLowerCase().includes(search) ||
          (u.email ?? '').toLowerCase().includes(search) ||
          (u.phone ?? '').toLowerCase().includes(search),
      )
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        emailVerifiedAt: u.emailVerifiedAt?.toISOString() ?? null,
        phoneVerifiedAt: u.phoneVerifiedAt?.toISOString() ?? null,
        hasPassword: Boolean(u.passwordHash),
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
        isActive: u.isActive,
        createdAt: u.createdAt.toISOString(),
        ordersCount: u._count.customerOrders,
        ticketsCount: u._count.supportTickets,
        returnsCount: u._count.returnRequests,
        hasPendingDeletion: u.deletionRequests.length > 0,
        preferences: u.preferences ?? null,
      }));
  }

  async adminGetCustomerDetail(id: string) {
    const u = await this.prisma.user.findFirst({
      where: { id, role: UserRole.CUSTOMER },
      include: {
        addresses: true,
        preferences: true,
        deletionRequests: { orderBy: { createdAt: 'desc' } },
        customerOrders: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { payment: true },
        },
        supportTickets: { orderBy: { createdAt: 'desc' }, take: 20 },
        returnRequests: { orderBy: { createdAt: 'desc' }, take: 20, include: { items: true } },
      },
    });
    if (!u) throw new NotFoundException('Customer not found');
    const spentPaise = u.customerOrders
      .filter((o) => o.status !== OrderStatus.CANCELLED)
      .reduce((acc, o) => acc + o.totalPaise, 0);
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      isActive: u.isActive,
      createdAt: u.createdAt.toISOString(),
      totalSpent: Math.round(spentPaise) / 100,
      addresses: u.addresses,
      preferences: u.preferences,
      deletionRequests: u.deletionRequests,
      recentOrders: u.customerOrders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        totalAmount: o.totalPaise / 100,
        paymentMethod: o.payment?.method ?? 'COD',
        createdAt: o.createdAt.toISOString(),
      })),
      supportTickets: u.supportTickets,
      returnRequests: u.returnRequests.map((r) => this.serializeReturn(r)),
    };
  }

  async adminUpdateCustomerStatus(admin: AuthenticatedUser, id: string, isActive: boolean, note?: string) {
    const user = await this.prisma.user.update({
      where: { id },
      data: { isActive },
    });
    if (!isActive) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await this.logAudit(
      admin,
      isActive ? 'CUSTOMER_REACTIVATED' : 'CUSTOMER_SUSPENDED',
      'User',
      id,
      note,
    );
    return { id: user.id, isActive: user.isActive };
  }

  async adminListDeletionRequests() {
    const rows = await this.prisma.accountDeletionRequest.findMany({
      include: { user: { select: { id: true, name: true, email: true, phone: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      reason: r.reason,
      status: r.status,
      adminNote: r.adminNote,
      processedAt: r.processedAt ? r.processedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      user: r.user,
    }));
  }

  async adminProcessDeletionRequest(
    admin: AuthenticatedUser,
    id: string,
    input: z.infer<typeof processDeletionSchema>,
  ) {
    const req = await this.prisma.accountDeletionRequest.findUnique({ where: { id } });
    if (!req) throw new NotFoundException('Deletion request not found');

    const updated = await this.prisma.accountDeletionRequest.update({
      where: { id },
      data: {
        status: input.status,
        adminNote: input.adminNote || null,
        processedById: admin.id,
        processedAt: new Date(),
      },
    });

    if (input.status === 'COMPLETED') {
      // Soft-deactivate & anonymise non-essential PII while keeping historical orders intact!
      await this.prisma.$transaction([
        this.prisma.user.update({
          where: { id: req.userId },
          data: {
            isActive: false,
            name: 'Deleted Customer',
          },
        }),
        this.prisma.refreshToken.updateMany({
          where: { userId: req.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        }),
      ]);
    }
    await this.logAudit(admin, 'DELETION_REQUEST_PROCESSED', 'AccountDeletionRequest', id, input.status);
    return {
      id: updated.id,
      status: updated.status,
      adminNote: updated.adminNote,
      processedAt: updated.processedAt?.toISOString() ?? null,
    };
  }

  // ---- Notification Campaigns (Consent-Aware Targeting!) ----

  async adminListCampaigns() {
    const rows = await this.prisma.notificationCampaign.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      ...r,
      scheduledAt: r.scheduledAt?.toISOString() ?? null,
      expiresAt: r.expiresAt?.toISOString() ?? null,
      sentAt: r.sentAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async adminCreateCampaign(admin: AuthenticatedUser, input: z.infer<typeof campaignSchema>) {
    const row = await this.prisma.notificationCampaign.create({
      data: {
        title: input.title,
        message: input.message,
        image: input.image || null,
        category: input.category,
        destinationType: input.destinationType,
        destinationUrl: input.destinationUrl || null,
        ctaLabel: input.ctaLabel || null,
        audienceType: input.audienceType,
        audienceZoneId: input.audienceZoneId || null,
        status: input.status ?? 'DRAFT',
        scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        createdById: admin.id,
      },
    });
    await this.logAudit(admin, 'CAMPAIGN_CREATED', 'NotificationCampaign', row.id, row.title);
    return {
      ...row,
      scheduledAt: row.scheduledAt?.toISOString() ?? null,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      sentAt: row.sentAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async adminUpdateCampaign(
    admin: AuthenticatedUser,
    id: string,
    input: Partial<z.infer<typeof campaignSchema>>,
  ) {
    const row = await this.prisma.notificationCampaign.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.message !== undefined ? { message: input.message } : {}),
        ...(input.image !== undefined ? { image: input.image || null } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.destinationType !== undefined ? { destinationType: input.destinationType } : {}),
        ...(input.destinationUrl !== undefined ? { destinationUrl: input.destinationUrl || null } : {}),
        ...(input.ctaLabel !== undefined ? { ctaLabel: input.ctaLabel || null } : {}),
        ...(input.audienceType !== undefined ? { audienceType: input.audienceType } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.scheduledAt !== undefined
          ? { scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null }
          : {}),
        ...(input.expiresAt !== undefined
          ? { expiresAt: input.expiresAt ? new Date(input.expiresAt) : null }
          : {}),
      },
    });
    await this.logAudit(admin, 'CAMPAIGN_UPDATED', 'NotificationCampaign', id, row.status);
    return {
      ...row,
      scheduledAt: row.scheduledAt?.toISOString() ?? null,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      sentAt: row.sentAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async adminSendCampaign(admin: AuthenticatedUser, id: string) {
    const campaign = await this.prisma.notificationCampaign.findUnique({ where: { id } });
    if (!campaign) throw new NotFoundException('Campaign not found');

    const customers = await this.prisma.user.findMany({
      where: { role: UserRole.CUSTOMER, isActive: true },
      include: { preferences: true },
    });

    const isPromo = campaign.category === 'Offers';
    const eligible = customers.filter((c) => {
      if (isPromo) {
        if (campaign.audienceType === 'MARKETING_OPT_IN') {
          return c.preferences ? c.preferences.promoOffers : true;
        }
        // Respect opt-out even on ALL audience for promotional notifications
        return c.preferences ? c.preferences.promoOffers : true;
      }
      if (campaign.category === 'Orders') {
        return c.preferences ? c.preferences.orderUpdates : true;
      }
      return true;
    });

    let sentCount = 0;
    const defaultUrl =
      campaign.destinationUrl ||
      (campaign.destinationType === 'offers'
        ? '/offers'
        : campaign.destinationType === 'orders'
          ? '/orders'
          : campaign.destinationType === 'support'
            ? '/account/support'
            : campaign.destinationType === 'returns'
              ? '/account/returns'
              : null);

    for (const c of eligible) {
      await this.trackingService.createNotification({
        userId: c.id,
        campaignId: campaign.id,
        category: campaign.category,
        title: campaign.title,
        message: campaign.message,
        image: campaign.image,
        ctaLabel: campaign.ctaLabel || 'View',
        destinationUrl: defaultUrl,
        type: campaign.category === 'Offers' ? 'OFFER' : campaign.category === 'Payments' ? 'PAYMENT' : 'ORDER',
      });
      sentCount++;
    }

    const updated = await this.prisma.notificationCampaign.update({
      where: { id },
      data: { status: 'SENT', sentAt: new Date(), sentCount },
    });
    await this.logAudit(admin, 'CAMPAIGN_SENT', 'NotificationCampaign', id, `Sent to ${sentCount} customer(s)`);
    return {
      ...updated,
      sentAt: updated.sentAt?.toISOString() ?? null,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async adminGetAuditLogs() {
    const rows = await this.prisma.adminAuditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  }
}

// ---------------- Controller ----------------

@ApiTags('Account, Support, Returns & Admin Suite')
@ApiBearerAuth()
@Controller()
export class AccountController {
  constructor(
    private readonly accountService: AccountService,
    private readonly storage: StorageService,
  ) {}

  // ---- Customer Profile & Preferences ----

  @Get('account/preferences')
  async getPreferences(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, preferences: await this.accountService.getPreferences(user.id) };
  }

  @Patch('account/preferences')
  async updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updatePreferencesSchema)) body: z.infer<typeof updatePreferencesSchema>,
  ) {
    return { success: true, preferences: await this.accountService.updatePreferences(user.id, body) };
  }

  @Get('account/delete-request')
  async getMyDeletionRequests(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, requests: await this.accountService.getMyDeletionRequests(user.id) };
  }

  @Post('account/delete-request')
  async requestDeletion(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(deletionRequestSchema)) body: z.infer<typeof deletionRequestSchema>,
  ) {
    return {
      success: true,
      request: await this.accountService.requestAccountDeletion(user.id, body.reason),
    };
  }

  // ---- Filtered Orders, Reorder Check & Real PDF Invoice ----

  @Get('account/orders')
  @Roles(USER_ROLES.CUSTOMER)
  async getFilteredOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Query('filter') filter?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return {
      success: true,
      ...(await this.accountService.listCustomerOrdersFiltered(user.id, {
        filter,
        q,
        page: page ? Number(page) : 1,
        limit: limit ? Number(limit) : 10,
      })),
    };
  }

  @Post('orders/:id/reorder-check')
  @Roles(USER_ROLES.CUSTOMER)
  async reorderCheck(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { success: true, ...(await this.accountService.checkReorder(user.id, id)) };
  }

  @Get('orders/:id/invoice')
  @ApiOperation({ summary: 'Download PDF invoice for an owned order' })
  async downloadInvoice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.accountService.generateInvoicePdf(user, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buffer.length);
    res.end(buffer);
  }

  // ---- Public Settings & FAQs ----

  @Public()
  @Get('support/faqs')
  async getFaqs(@Query('category') category?: string, @Query('q') q?: string) {
    const [faqs, settings] = await Promise.all([
      this.accountService.getPublicFaqs(category, q),
      this.accountService.getOrCreateBusinessSettings(),
    ]);
    return {
      success: true,
      faqs,
      support: {
        email: settings.supportEmail,
        phone: settings.supportPhone,
        whatsapp: settings.supportWhatsapp,
        hours: settings.supportHours,
        responseTime: settings.supportResponseTime,
        categories: settings.supportCategories,
      },
    };
  }

  @Public()
  @Get('returns/policy')
  async getReturnPolicy() {
    const s = await this.accountService.getOrCreateBusinessSettings();
    return {
      success: true,
      policy: {
        returnWindowHours: s.returnWindowHours,
        allowReplacement: s.allowReplacement,
        evidenceRequiredReasons: s.evidenceRequiredReasons,
        returnReasons: s.returnReasons,
        codRefundMethod: s.codRefundMethod,
        refundProcessingText: s.refundProcessingText,
      },
    };
  }

  // ---- Evidence / Attachment Upload ----

  @Post('account/upload')
  @UseInterceptors(
    FileInterceptor('image', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: imageFileFilter,
    }),
  )
  async uploadEvidence(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Image file is required');
    const path = await this.storage.saveImage(file);
    return { success: true, path, url: path };
  }

  // ---- Support Tickets (Customer) ----

  @Get('support/tickets')
  @Roles(USER_ROLES.CUSTOMER)
  async getMyTickets(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, tickets: await this.accountService.listMyTickets(user.id) };
  }

  @Post('support/tickets')
  @Roles(USER_ROLES.CUSTOMER)
  async createTicket(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createTicketSchema)) body: z.infer<typeof createTicketSchema>,
  ) {
    return { success: true, ticket: await this.accountService.createTicket(user, body) };
  }

  @Post('support/tickets/:id/messages')
  @Roles(USER_ROLES.CUSTOMER)
  async postTicketMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ticketMessageSchema)) body: z.infer<typeof ticketMessageSchema>,
  ) {
    return {
      success: true,
      message: await this.accountService.addCustomerTicketMessage(user, id, body.message),
    };
  }

  // ---- Returns & Refunds (Customer) ----

  @Get('returns/eligible-orders')
  @Roles(USER_ROLES.CUSTOMER)
  async getEligibleOrders(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, orders: await this.accountService.getEligibleOrdersForReturn(user.id) };
  }

  @Get('returns')
  @Roles(USER_ROLES.CUSTOMER)
  async getMyReturns(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, returns: await this.accountService.listMyReturns(user.id) };
  }

  @Post('returns')
  @Roles(USER_ROLES.CUSTOMER)
  async createReturn(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createReturnSchema)) body: z.infer<typeof createReturnSchema>,
  ) {
    return { success: true, returnRequest: await this.accountService.createReturnRequest(user, body) };
  }

  // ---- Admin: Customers & Deletion Requests ----

  @Get('admin/customers')
  @Roles(USER_ROLES.ADMIN)
  async adminCustomers(@Query('q') q?: string) {
    return { success: true, customers: await this.accountService.adminListCustomers(q) };
  }

  @Get('admin/customers/:id')
  @Roles(USER_ROLES.ADMIN)
  async adminCustomerDetail(@Param('id') id: string) {
    return { success: true, customer: await this.accountService.adminGetCustomerDetail(id) };
  }

  @Patch('admin/customers/:id/status')
  @Roles(USER_ROLES.ADMIN)
  async adminCustomerStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(customerStatusSchema)) body: z.infer<typeof customerStatusSchema>,
  ) {
    return {
      success: true,
      customer: await this.accountService.adminUpdateCustomerStatus(admin, id, body.isActive, body.note),
    };
  }

  @Get('admin/deletion-requests')
  @Roles(USER_ROLES.ADMIN)
  async adminDeletionRequests() {
    return { success: true, requests: await this.accountService.adminListDeletionRequests() };
  }

  @Patch('admin/deletion-requests/:id')
  @Roles(USER_ROLES.ADMIN)
  async adminProcessDeletion(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(processDeletionSchema)) body: z.infer<typeof processDeletionSchema>,
  ) {
    return {
      success: true,
      request: await this.accountService.adminProcessDeletionRequest(admin, id, body),
    };
  }

  // ---- Admin: FAQs ----

  @Get('admin/faqs')
  @Roles(USER_ROLES.ADMIN)
  async adminFaqs() {
    return { success: true, faqs: await this.accountService.adminListFaqs() };
  }

  @Post('admin/faqs')
  @Roles(USER_ROLES.ADMIN)
  async adminCreateFaq(
    @CurrentUser() admin: AuthenticatedUser,
    @Body(new ZodValidationPipe(faqSchema)) body: z.infer<typeof faqSchema>,
  ) {
    return { success: true, faq: await this.accountService.adminCreateFaq(admin, body) };
  }

  @Patch('admin/faqs/:id')
  @Roles(USER_ROLES.ADMIN)
  async adminUpdateFaq(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(faqSchema.partial())) body: Partial<z.infer<typeof faqSchema>>,
  ) {
    return { success: true, faq: await this.accountService.adminUpdateFaq(admin, id, body) };
  }

  @Delete('admin/faqs/:id')
  @Roles(USER_ROLES.ADMIN)
  async adminDeleteFaq(@CurrentUser() admin: AuthenticatedUser, @Param('id') id: string) {
    return this.accountService.adminDeleteFaq(admin, id);
  }

  // ---- Admin: Support Tickets ----

  @Get('admin/support/tickets')
  @Roles(USER_ROLES.ADMIN)
  async adminTickets(@Query('status') status?: string, @Query('q') q?: string) {
    return { success: true, tickets: await this.accountService.adminListTickets({ status, q }) };
  }

  @Patch('admin/support/tickets/:id')
  @Roles(USER_ROLES.ADMIN)
  async adminUpdateTicket(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminUpdateTicketSchema)) body: z.infer<typeof adminUpdateTicketSchema>,
  ) {
    return { success: true, ticket: await this.accountService.adminUpdateTicket(admin, id, body) };
  }

  @Post('admin/support/tickets/:id/messages')
  @Roles(USER_ROLES.ADMIN)
  async adminReplyTicket(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ticketMessageSchema)) body: z.infer<typeof ticketMessageSchema>,
  ) {
    return { success: true, message: await this.accountService.adminReplyTicket(admin, id, body) };
  }

  // ---- Admin: Returns & Refunds ----

  @Get('admin/returns')
  @Roles(USER_ROLES.ADMIN)
  async adminReturns(@Query('status') status?: string) {
    return { success: true, returns: await this.accountService.adminListReturns(status) };
  }

  @Patch('admin/returns/:id')
  @Roles(USER_ROLES.ADMIN)
  async adminUpdateReturn(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminUpdateReturnSchema)) body: z.infer<typeof adminUpdateReturnSchema>,
  ) {
    return { success: true, returnRequest: await this.accountService.adminUpdateReturn(admin, id, body) };
  }

  // ---- Admin: Notification Campaigns ----

  @Get('admin/notification-campaigns')
  @Roles(USER_ROLES.ADMIN)
  async adminCampaigns() {
    return { success: true, campaigns: await this.accountService.adminListCampaigns() };
  }

  @Post('admin/notification-campaigns')
  @Roles(USER_ROLES.ADMIN)
  async adminCreateCampaign(
    @CurrentUser() admin: AuthenticatedUser,
    @Body(new ZodValidationPipe(campaignSchema)) body: z.infer<typeof campaignSchema>,
  ) {
    return { success: true, campaign: await this.accountService.adminCreateCampaign(admin, body) };
  }

  @Patch('admin/notification-campaigns/:id')
  @Roles(USER_ROLES.ADMIN)
  async adminUpdateCampaign(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(campaignSchema.partial())) body: Partial<z.infer<typeof campaignSchema>>,
  ) {
    return {
      success: true,
      campaign: await this.accountService.adminUpdateCampaign(admin, id, body),
    };
  }

  @Post('admin/notification-campaigns/:id/send')
  @Roles(USER_ROLES.ADMIN)
  async adminSendCampaign(@CurrentUser() admin: AuthenticatedUser, @Param('id') id: string) {
    return { success: true, campaign: await this.accountService.adminSendCampaign(admin, id) };
  }

  // ---- Admin: Business Settings & Audit Logs ----

  @Get('admin/business-settings')
  @Roles(USER_ROLES.ADMIN)
  async adminGetBusinessSettings() {
    return { success: true, settings: await this.accountService.getOrCreateBusinessSettings() };
  }

  @Patch('admin/business-settings')
  @Roles(USER_ROLES.ADMIN)
  async adminUpdateBusinessSettings(
    @CurrentUser() admin: AuthenticatedUser,
    @Body(new ZodValidationPipe(businessSettingsSchema)) body: z.infer<typeof businessSettingsSchema>,
  ) {
    return {
      success: true,
      settings: await this.accountService.updateBusinessSettings(admin, body),
    };
  }

  @Get('admin/audit-logs')
  @Roles(USER_ROLES.ADMIN)
  async adminAuditLogs() {
    return { success: true, logs: await this.accountService.adminGetAuditLogs() };
  }
}

@Module({
  imports: [CheckoutModule],
  controllers: [AccountController],
  providers: [AccountService],
  exports: [AccountService],
})
export class AccountModule {}
