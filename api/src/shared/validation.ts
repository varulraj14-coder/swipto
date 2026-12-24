import { z } from 'zod';
import {
  COUPON_DISCOUNT_TYPES,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  USER_ROLES,
} from './constants';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{8,15}$/, 'Valid phone number is required'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
  role: z.enum([USER_ROLES.CUSTOMER, USER_ROLES.ADMIN, USER_ROLES.DELIVERY_PARTNER]).optional(),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+\-\s]{8,15}$/)
    .optional(),
  avatar: z.string().trim().max(500).optional(),
});

export const addressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  recipientName: z.string().trim().max(100).optional().nullable(),
  houseNo: z.string().trim().max(100).optional().nullable(),
  floor: z.string().trim().max(40).optional().nullable(),
  buildingName: z.string().trim().max(120).optional().nullable(),
  street: z.string().trim().min(2, 'Street address is required').max(300),
  area: z.string().trim().max(150).optional().nullable(),
  landmark: z.string().trim().max(150).optional().nullable(),
  city: z.string().trim().min(2, 'City is required').max(100),
  state: z.string().trim().max(100).optional().nullable(),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Valid 6-digit pincode is required'),
  phone: z.string().trim().max(20).optional().nullable(),
  formattedAddress: z.string().trim().max(500).optional().nullable(),
  lat: z.number().finite().min(-90).max(90).optional().nullable(),
  lng: z.number().finite().min(-180).max(180).optional().nullable(),
  locationAccuracy: z.number().finite().min(0).max(100000).optional().nullable(),
  locationSource: z.enum(['GPS', 'MAP_PIN', 'SEARCH', 'SAVED', 'MANUAL']).optional().nullable(),
  confirmedAt: z.string().optional().nullable(),
  isDefault: z.boolean().optional().default(false),
});

export const validateCartSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        variantId: z.string().min(1).optional().nullable(),
        quantity: z.number().int().min(1).max(100),
      }),
    )
    .min(1, 'Cart cannot be empty'),
});

export const validateCouponSchema = z.object({
  code: z.string().trim().min(2).max(32).toUpperCase(),
  orderAmount: z.number().nonnegative(),
  productIds: z.array(z.string().min(1)).optional(),
});

export const createCouponSchema = z.object({
  code: z.string().trim().min(2).max(32).toUpperCase(),
  discountType: z.enum([COUPON_DISCOUNT_TYPES.PERCENTAGE, COUPON_DISCOUNT_TYPES.FIXED]),
  discountValue: z.number().positive(),
  minOrderValue: z.number().nonnegative().default(0),
  maxDiscountAmount: z.number().positive().optional(),
  maxUses: z.number().int().positive().optional(),
  expiresAt: z.string().datetime().or(z.string().min(8)),
  isActive: z.boolean().default(true),
});

export const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        variantId: z.string().min(1).optional().nullable(),
        quantity: z.number().int().min(1).max(100),
      }),
    )
    .min(1, 'At least one item is required'),
  addressId: z.string().min(1, 'Shipping address is required'),
  paymentMethod: z.enum([PAYMENT_METHODS.COD, PAYMENT_METHODS.ONLINE, PAYMENT_METHODS.WALLET]),
  couponCode: z.string().trim().toUpperCase().optional(),
  deliveryInstructions: z.array(z.string().trim().max(100)).max(10).optional(),
  deliveryNote: z.string().trim().max(300).optional().nullable(),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export const createRazorpayOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        variantId: z.string().min(1).optional().nullable(),
        quantity: z.number().int().min(1).max(100),
      }),
    )
    .min(1),
  addressId: z.string().min(1),
  couponCode: z.string().trim().toUpperCase().optional(),
});

export const verifyRazorpayPaymentSchema = z.object({
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        variantId: z.string().min(1).optional().nullable(),
        quantity: z.number().int().min(1).max(100),
      }),
    )
    .min(1),
  addressId: z.string().min(1),
  couponCode: z.string().trim().toUpperCase().optional(),
  deliveryInstructions: z.array(z.string().trim().max(100)).max(10).optional(),
  deliveryNote: z.string().trim().max(300).optional().nullable(),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    ORDER_STATUSES.PLACED,
    ORDER_STATUSES.PAYMENT_VERIFIED,
    ORDER_STATUSES.PACKING,
    ORDER_STATUSES.PACKED,
    ORDER_STATUSES.BROADCASTING,
    ORDER_STATUSES.ASSIGNED,
    ORDER_STATUSES.PICKED_UP,
    ORDER_STATUSES.ON_THE_WAY,
    ORDER_STATUSES.DELIVERED,
    ORDER_STATUSES.CANCELLED,
    ORDER_STATUSES.ASSIGNMENT_FAILED,
  ]),
  note: z.string().max(300).optional(),
  reason: z.string().max(300).optional(),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().min(2).max(120).optional(),
  note: z.string().trim().max(500).optional(),
});

export const createOrderRatingSchema = z.object({
  stars: z.number().int().min(1).max(5),
  tags: z.array(z.string().trim().min(1).max(60)).max(10).optional().default([]),
  comment: z.string().trim().max(1000).optional().nullable(),
});

export const orderChatMessageSchema = z.object({
  message: z.string().trim().min(1).max(600),
});

export const verifyOtpSchema = z.object({
  otp: z.string().trim().regex(/^\d{4}$/, '4-digit OTP is required'),
});

export const verifyPickupOtpSchema = z.object({
  orderId: z.string().min(1),
  otp: z.string().trim().regex(/^\d{4}$/, '4-digit OTP is required'),
});

export const updatePartnerLocationSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  accuracy: z.number().nonnegative().optional(),
  orderId: z.string().optional(),
});

export const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(2, 'Please write a short review').max(1000),
});

export const moderateReviewSchema = z.object({
  isApproved: z.boolean(),
});

export const createDeliveryPartnerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().regex(/^[0-9+\-\s]{8,15}$/),
  password: z.string().min(6).max(128),
  vehicleType: z.string().trim().min(2).max(40).optional(),
  vehicleNumber: z.string().trim().max(40).optional(),
  licenseNumber: z.string().trim().max(60).optional(),
  maxActiveOrders: z.number().int().min(1).max(10).default(1),
  commissionRate: z.number().min(0).max(1).default(0.15),
  bankDetails: z
    .object({
      holderName: z.string().trim().max(80).optional(),
      accountNo: z.string().trim().max(40).optional(),
      ifsc: z.string().trim().max(20).optional(),
    })
    .optional(),
});

export const closeSettlementSchema = z.object({
  amountSubmitted: z.number().min(0),
  adminNotes: z.string().max(500).optional(),
});
