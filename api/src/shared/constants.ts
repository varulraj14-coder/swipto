export const USER_ROLES = {
  CUSTOMER: 'CUSTOMER',
  ADMIN: 'ADMIN',
  DELIVERY_PARTNER: 'DELIVERY_PARTNER',
} as const;

export type UserRoleType = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export const ORDER_STATUSES = {
  PLACED: 'PLACED',
  PAYMENT_VERIFIED: 'PAYMENT_VERIFIED',
  PACKING: 'PACKING',
  PACKED: 'PACKED',
  BROADCASTING: 'BROADCASTING',
  ASSIGNED: 'ASSIGNED',
  PICKED_UP: 'PICKED_UP',
  ON_THE_WAY: 'ON_THE_WAY',
  DELIVERED: 'DELIVERED',
  CANCELLED: 'CANCELLED',
  ASSIGNMENT_FAILED: 'ASSIGNMENT_FAILED',
} as const;

export type OrderStatusType = (typeof ORDER_STATUSES)[keyof typeof ORDER_STATUSES];

export const PAYMENT_METHODS = {
  ONLINE: 'ONLINE',
  COD: 'COD',
  WALLET: 'WALLET',
} as const;

export type PaymentMethodType = (typeof PAYMENT_METHODS)[keyof typeof PAYMENT_METHODS];

export const PAYMENT_STATUSES = {
  PENDING: 'PENDING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
} as const;

export type PaymentStatusType = (typeof PAYMENT_STATUSES)[keyof typeof PAYMENT_STATUSES];

export const COMMISSION_STATUSES = {
  PENDING: 'PENDING',
  CREDITED: 'CREDITED',
} as const;

export type CommissionStatusType = (typeof COMMISSION_STATUSES)[keyof typeof COMMISSION_STATUSES];

export const SETTLEMENT_STATUSES = {
  OPEN: 'OPEN',
  SUBMITTED: 'SUBMITTED',
  CLOSED: 'CLOSED',
  DISPUTE: 'DISPUTE',
} as const;

export type SettlementStatusType = (typeof SETTLEMENT_STATUSES)[keyof typeof SETTLEMENT_STATUSES];

export const COUPON_DISCOUNT_TYPES = {
  PERCENTAGE: 'PERCENTAGE',
  FIXED: 'FIXED',
} as const;

export type CouponDiscountTypeValue =
  (typeof COUPON_DISCOUNT_TYPES)[keyof typeof COUPON_DISCOUNT_TYPES];

export const BUSINESS_POLICY = {
  /** Free delivery when item subtotal strictly exceeds ₹299 (29900 paise), matching legacy CartPage/CheckoutPage */
  FREE_DELIVERY_THRESHOLD_RUPEES: 299,
  FREE_DELIVERY_THRESHOLD_PAISE: 29900,
  /** Delivery charge ₹40 (4000 paise) */
  DELIVERY_FEE_RUPEES: 40,
  DELIVERY_FEE_PAISE: 4000,
  /** 5% handling & GST rounded to nearest rupee (preserved from legacy CartPage/CheckoutPage) */
  TAX_RATE: 0.05,
  /** Default partner commission rate (15%) */
  DEFAULT_COMMISSION_RATE: 0.15,
  /** Business timezone for daily settlements & analytics */
  BUSINESS_TIMEZONE: 'Asia/Kolkata',
  /** Daily settlement cron schedule: 11:00 PM IST */
  SETTLEMENT_CRON_EXPRESSION: '0 23 * * *',
  /** Auto-dispatch bounded retry policy */
  MAX_ASSIGNMENT_ATTEMPTS: 5,
  ASSIGNMENT_RETRY_DELAY_MS: 30_000,
  /** Pickup OTP TTL in minutes */
  PICKUP_OTP_TTL_MINUTES: 30,
  /** Maximum failed OTP verification attempts before lock/alert */
  MAX_OTP_ATTEMPTS: 5,
  /** Store default coordinates (Bangalore, matching legacy seedData/ActiveOrderPage) */
  DEFAULT_STORE_LOCATION: {
    name: 'SWIFTOO Warehouse',
    lat: 12.9716,
    lng: 77.5946,
  },
} as const;

export const APP_PORTS = {
  CUSTOMER_WEB: 3000,
  ADMIN_WEB: 3001,
  API: 4000,
  CUSTOMER_MOBILE_METRO: 8081,
  DELIVERY_MOBILE_METRO: 8082,
  POSTGRES: 5432,
} as const;

export const API_PREFIX = '/api/v1';

export const CANCELLABLE_ORDER_STATUSES: readonly OrderStatusType[] = [
  ORDER_STATUSES.PLACED,
  ORDER_STATUSES.PAYMENT_VERIFIED,
  ORDER_STATUSES.PACKING,
];

export const ORDER_TRANSITIONS: Record<OrderStatusType, readonly OrderStatusType[]> = {
  PLACED: ['PAYMENT_VERIFIED', 'PACKING', 'PACKED', 'CANCELLED'],
  PAYMENT_VERIFIED: ['PACKING', 'PACKED', 'CANCELLED'],
  PACKING: ['PACKED', 'CANCELLED'],
  PACKED: ['BROADCASTING', 'ASSIGNED', 'ASSIGNMENT_FAILED', 'CANCELLED'],
  BROADCASTING: ['ASSIGNED', 'PACKED', 'ASSIGNMENT_FAILED', 'CANCELLED'],
  ASSIGNED: ['PICKED_UP', 'PACKED', 'CANCELLED'],
  PICKED_UP: ['ON_THE_WAY', 'DELIVERED', 'CANCELLED'],
  ON_THE_WAY: ['DELIVERED', 'CANCELLED'],
  DELIVERED: [],
  CANCELLED: [],
  ASSIGNMENT_FAILED: ['PACKED', 'BROADCASTING', 'ASSIGNED', 'CANCELLED'],
};

/** Maps internal backend OrderStatus to the 5 customer-facing tracking stages (1..5), or 0 for CANCELLED */
export function getCustomerTrackingStage(status: OrderStatusType): number {
  switch (status) {
    case 'PLACED':
    case 'PAYMENT_VERIFIED':
      return 1; // Order Confirmed
    case 'PACKING':
      return 2; // Packing Your Items
    case 'PACKED':
    case 'BROADCASTING':
    case 'ASSIGNED':
    case 'ASSIGNMENT_FAILED':
      return 3; // Order Packed
    case 'PICKED_UP':
    case 'ON_THE_WAY':
      return 4; // Out for Delivery
    case 'DELIVERED':
      return 5; // Delivered
    case 'CANCELLED':
    default:
      return 0;
  }
}

/** Currency formatting helper for INR (paise -> ₹ string) */
export function formatInrFromPaise(paise: number): string {
  const rupees = Math.round(paise) / 100;
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatInr(rupees: number): string {
  return `₹${Number(rupees || 0).toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(rupees) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function calculateOrderTotalsPaise(itemSubtotalPaise: number, discountPaise: number): {
  subtotalPaise: number;
  discountPaise: number;
  deliveryChargePaise: number;
  taxPaise: number;
  totalPaise: number;
} {
  const safeSubtotal = Math.max(0, Math.round(itemSubtotalPaise));
  const safeDiscount = Math.min(safeSubtotal, Math.max(0, Math.round(discountPaise)));
  const deliveryChargePaise =
    safeSubtotal > BUSINESS_POLICY.FREE_DELIVERY_THRESHOLD_PAISE || safeSubtotal === 0
      ? 0
      : BUSINESS_POLICY.DELIVERY_FEE_PAISE;
  const taxRupees = Math.round((safeSubtotal / 100) * BUSINESS_POLICY.TAX_RATE);
  const taxPaise = taxRupees * 100;
  const totalPaise = Math.max(0, safeSubtotal - safeDiscount + deliveryChargePaise + taxPaise);

  return {
    subtotalPaise: safeSubtotal,
    discountPaise: safeDiscount,
    deliveryChargePaise,
    taxPaise,
    totalPaise,
  };
}
