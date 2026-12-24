import type {
  CommissionStatusType,
  CouponDiscountTypeValue,
  OrderStatusType,
  PaymentMethodType,
  PaymentStatusType,
  SettlementStatusType,
  UserRoleType,
} from './constants';

export interface ApiSuccessResponse<T = unknown> {
  success: true;
  message?: string;
  data?: T;
}

export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  message: string;
  errors?: Array<{ field?: string; message: string }>;
  timestamp?: string;
  path?: string;
}

export interface CustomerAddressDto {
  id: string;
  label: string;
  recipientName?: string | null;
  houseNo?: string | null;
  floor?: string | null;
  buildingName?: string | null;
  street: string;
  area?: string | null;
  landmark?: string | null;
  city: string;
  state?: string | null;
  pincode: string;
  phone?: string | null;
  formattedAddress?: string | null;
  lat?: number | null;
  lng?: number | null;
  locationAccuracy?: number | null;
  locationSource?: string | null;
  confirmedAt?: string | null;
  isDefault: boolean;
}

export interface DeliveryPartnerProfileDto {
  id: string;
  vehicleType?: string | null;
  vehicleNumber?: string | null;
  licenseNumber?: string | null;
  currentLat?: number | null;
  currentLng?: number | null;
  lastLocationAt?: string | null;
  isOnline: boolean;
  isAvailable: boolean;
  maxActiveOrders: number;
  ratingAvg?: number;
  ratingCount?: number;
  totalEarningsPaise: number;
  totalOrders: number;
  commissionRate: number;
  walletBalancePaise: number;
  bankHolderName?: string | null;
  bankAccountMasked?: string | null;
  bankIfsc?: string | null;
}

export interface UserDto {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  emailVerifiedAt?: string | null;
  phoneVerifiedAt?: string | null;
  hasPassword?: boolean;
  lastLoginAt?: string | null;
  passwordChangedAt?: string | null;
  role: UserRoleType;
  avatar?: string | null;
  isActive: boolean;
  addresses?: CustomerAddressDto[];
  wishlistProductIds?: string[];
  deliveryProfile?: DeliveryPartnerProfileDto | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthTokensDto {
  accessToken: string;
  refreshToken: string;
  user: UserDto;
  isNewUser?: boolean;
}

export interface AuthSettingsDto {
  enableMobileOtp: boolean;
  enableEmailOtp: boolean;
  enableMobilePassword: boolean;
  enableEmailPassword: boolean;
  enableRegistration: boolean;
  allowOptionalPassword: boolean;
  enableGuestBrowsing: boolean;
  requireVerifiedMobileCheckout: boolean;
  otpExpirySeconds: number;
  otpResendCooldownSeconds: number;
  otpMaxAttempts: number;
  otpRateLimitPerWindow: number;
  smsProvider: string;
  smsSenderId?: string | null;
  smsLoginTemplateId?: string | null;
  smsSignupTemplateId?: string | null;
  smsResetTemplateId?: string | null;
  smsConfigured?: boolean;
  emailProvider: string;
  emailFromName: string;
  emailFromAddress?: string | null;
  emailConfigured?: boolean;
}

export interface AuthSessionDto {
  id: string;
  rememberMe: boolean;
  userAgent?: string | null;
  ipAddress?: string | null;
  lastUsedAt?: string | null;
  createdAt: string;
  expiresAt: string;
  isCurrent?: boolean;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  icon?: string | null;
  image?: string | null;
  imageAlt?: string | null;
  description?: string | null;
  backgroundColor?: string | null;
  isActive: boolean;
  isArchived?: boolean;
  showOnHomepage?: boolean;
  showInNavigation?: boolean;
  seoTitle?: string | null;
  seoDescription?: string | null;
  sortOrder: number;
  parentCategoryId?: string | null;
  parentCategoryName?: string | null;
  productCount?: number;
  subCategoryCount?: number;
  subCategories?: CategoryDto[];
  createdAt: string;
  updatedAt: string;
}

export interface CategoryPageSettingsDto {
  showCategorySwitcher: boolean;
  showEmptyCategories: boolean;
  showEmptySubCategories: boolean;
  defaultCategorySlug?: string | null;
  defaultSort: string;
  pageSize: number;
  pricePresets: Array<{ key: string; label: string; minPaise?: number; maxPaise?: number }>;
  discountPresets: number[];
  defaultInStockOnly: boolean;
  showProductCount: boolean;
  showDiscountBadge: boolean;
  showWishlistButton: boolean;
  showDeliveryTime: boolean;
  showLoadMore: boolean;
}

export interface KeyValuePair {
  label: string;
  value: string;
}

export interface ProductOfferItem {
  text: string;
  color: string;
}

export interface ProductVariantDto {
  id: string;
  productId: string;
  sku?: string | null;
  packSize: string;
  unit?: string | null;
  pricePaise: number;
  mrpPaise: number;
  price: number;
  mrp: number;
  discountPercent: number;
  stock: number;
  image?: string | null;
  isAvailable: boolean;
  isDefault: boolean;
  sortOrder: number;
}

export interface ProductHighlightDto {
  id?: string;
  icon: string;
  label: string;
  value: string;
  sortOrder: number;
}

export interface ProductSpecificationDto {
  id?: string;
  label: string;
  value: string;
  sortOrder: number;
}

export interface ProductOfferDto {
  id?: string;
  productId?: string | null;
  couponId?: string | null;
  title: string;
  description?: string | null;
  couponCode?: string | null;
  discountType?: CouponDiscountTypeValue | null;
  discountValue?: number | null;
  minOrderPaise?: number | null;
  minOrderValue?: number | null;
  startsAt?: string | null;
  endsAt?: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface ProductDto {
  id: string;
  name: string;
  shortDescription?: string | null;
  description: string;
  status?: 'DRAFT' | 'PUBLISHED' | string;
  autoRecommendations?: boolean;
  categoryId: string;
  category?: Pick<CategoryDto, 'id' | 'name' | 'slug' | 'icon'> | null;
  subCategoryId?: string | null;
  subCategoryRef?: Pick<CategoryDto, 'id' | 'name' | 'slug' | 'image'> | null;
  subCategory?: string | null;
  images: string[];
  variants?: ProductVariantDto[];
  highlightItems?: ProductHighlightDto[];
  specifications?: ProductSpecificationDto[];
  productOffers?: ProductOfferDto[];
  relatedProductIds?: string[];
  pricePaise: number;
  mrpPaise: number;
  price: number;
  mrp: number;
  discountPercent?: number | null;
  stock: number;
  lowStockThreshold: number;
  maxPurchaseQty?: number | null;
  weight?: string | null;
  unit?: string | null;
  tags: string[];
  nutritionalInfo?: Record<string, string> | null;
  isActive: boolean;
  isFeatured?: boolean;
  isVegetarian?: boolean | null;
  displayOrder?: number;
  ratingAvg: number;
  ratingCount: number;
  soldCount: number;
  highlights: KeyValuePair[];
  information: KeyValuePair[];
  offers: ProductOfferItem[];
  easyRefunds: boolean;
  fastDelivery: boolean;
  netQuantity?: string | null;
  countryOfOrigin?: string | null;
  shelfLife?: string | null;
  sellerName?: string | null;
  sellerAddress?: string | null;
  brand?: string | null;
  sku?: string | null;
  packSize?: string | null;
  ingredients?: string | null;
  storageInstructions?: string | null;
  usageInstructions?: string | null;
  manufacturer?: string | null;
  isHomePage: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewDto {
  id: string;
  userId: string;
  userName: string;
  productId: string;
  productName?: string;
  rating: number;
  comment: string;
  isVerifiedPurchase?: boolean;
  isApproved?: boolean;
  moderatedAt?: string | null;
  createdAt: string;
}

export interface BannerDto {
  id: string;
  title: string;
  internalName?: string | null;
  placement?: string;
  image: string;
  mobileImage?: string | null;
  altText?: string | null;
  redirectType?: string | null;
  redirectTargetId?: string | null;
  link?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CouponDto {
  id: string;
  code: string;
  discountType: CouponDiscountTypeValue;
  discountValue: number;
  minOrderValuePaise: number;
  maxDiscountPaise?: number | null;
  maxUses?: number | null;
  usedCount: number;
  expiresAt: string;
  isActive: boolean;
}

export interface CartItemState {
  productId: string;
  variantId?: string | null;
  variantLabel?: string | null;
  name: string;
  price: number;
  mrp?: number;
  pricePaise: number;
  image?: string | null;
  weight?: string | null;
  unit?: string | null;
  stock: number;
  quantity: number;
}

export interface AppliedCouponState {
  code: string;
  discountRupees: number;
  discountPaise: number;
}

export interface OrderItemDto {
  id: string;
  productId: string;
  variantId?: string | null;
  variantLabel?: string | null;
  productName: string;
  productImage?: string | null;
  quantity: number;
  unitPricePaise: number;
  unitPrice: number;
  lineTotalPaise: number;
}

export interface OrderAddressSnapshotDto {
  label?: string | null;
  recipientName?: string | null;
  houseNo?: string | null;
  buildingName?: string | null;
  street: string;
  area?: string | null;
  landmark?: string | null;
  city: string;
  state?: string | null;
  pincode: string;
  phone?: string | null;
  lat?: number | null;
  lng?: number | null;
}

export interface DeliveryInstructionOptionDto {
  id: string;
  label: string;
  enabled: boolean;
  sortOrder: number;
  conflictsWith?: string[];
}

export interface DeliveryZoneDto {
  id: string;
  name: string;
  storeName?: string | null;
  pincodes: string[];
  centerLat?: number | null;
  centerLng?: number | null;
  radiusKm?: number | null;
  deliveryFeePaise?: number | null;
  minOrderPaise?: number | null;
  prepTimeMinutes?: number | null;
  estimatedMinutes?: number | null;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface DeliverySettingsDto {
  id: string;
  key: string;
  storeName: string;
  storeLat: number;
  storeLng: number;
  restrictByPincode: boolean;
  serviceablePincodes: string[];
  restrictByRadius: boolean;
  maxDeliveryRadiusKm: number;
  deliveryFeeEnabled: boolean;
  standardDeliveryFeePaise: number;
  freeDeliveryThresholdPaise: number;
  minOrderValuePaise: number;
  handlingFeeEnabled: boolean;
  handlingFeePaise: number;
  platformFeeEnabled: boolean;
  platformFeePaise: number;
  distanceFeeEnabled: boolean;
  distanceFeeFreeKm: number;
  distanceFeePerKmPaise: number;
  taxEnabled: boolean;
  taxRatePercent: number;
  estimatedDurationMinutes: number;
  minDeliveryMinutes: number;
  maxDeliveryMinutes: number;
  prepTimeMinutes: number;
  perKmMinutes: number;
  expressEnabled: boolean;
  expressLabel: string;
  enforceOperatingHours: boolean;
  openingTime: string;
  closingTime: string;
  deliverySuspended: boolean;
  suspensionMessage?: string | null;
  instructionOptions: DeliveryInstructionOptionDto[];
  customNoteEnabled: boolean;
  customNotePlaceholder: string;
  liveTrackingEnabled?: boolean;
  locationUpdateIntervalSec?: number;
  staleGpsThresholdSec?: number;
  deliveryDelayThresholdMin?: number;
  packingDurationMinutes?: number;
  deliveryOtpEnabled?: boolean;
  deliveryOtpExpiryMinutes?: number;
  allowCancelConfirmed?: boolean;
  allowCancelPacking?: boolean;
  allowCancelPacked?: boolean;
  allowCustomerRatings?: boolean;
  supportPhone?: string | null;
  supportEmail?: string | null;
  supportWhatsapp?: string | null;
  mapTileUrl?: string | null;
}

export interface OrderRatingDto {
  id: string;
  orderId: string;
  customerId: string;
  partnerId?: string | null;
  stars: number;
  tags: string[];
  comment?: string | null;
  createdAt: string;
}

export interface OrderChatMessageDto {
  id: string;
  orderId: string;
  senderId: string;
  senderRole: string;
  senderName: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface AppNotificationDto {
  id: string;
  orderId?: string | null;
  campaignId?: string | null;
  category?: string;
  title: string;
  message: string;
  image?: string | null;
  ctaLabel?: string | null;
  destinationUrl?: string | null;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export interface CustomerPreferencesDto {
  orderUpdates: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  promoOffers: boolean;
  priceDrops: boolean;
  wishlistOffers: boolean;
  emailEnabled: boolean;
  updatedAt?: string;
}

export interface AccountDeletionRequestDto {
  id: string;
  userId: string;
  reason?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';
  adminNote?: string | null;
  processedAt?: string | null;
  createdAt: string;
  user?: { id: string; name: string; email: string; phone: string } | null;
}

export interface FaqItemDto {
  id: string;
  category: string;
  question: string;
  answer: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SupportTicketMessageDto {
  id: string;
  ticketId: string;
  senderId: string;
  senderRole: string;
  senderName: string;
  message: string;
  isInternal?: boolean;
  createdAt: string;
}

export interface SupportTicketDto {
  id: string;
  ticketNumber: string;
  customerId: string;
  customer?: { id: string; name: string; email: string; phone: string } | null;
  orderId?: string | null;
  orderNumber?: string | null;
  itemId?: string | null;
  category: string;
  subject: string;
  description: string;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  status: 'OPEN' | 'IN_PROGRESS' | 'AWAITING_CUSTOMER' | 'RESOLVED' | 'CLOSED';
  assignedToId?: string | null;
  assignedTo?: { id: string; name: string } | null;
  linkedReturnId?: string | null;
  attachments: string[];
  messages: SupportTicketMessageDto[];
  createdAt: string;
  updatedAt: string;
}

export interface ReturnRequestItemDto {
  id: string;
  orderItemId: string;
  productId: string;
  variantId?: string | null;
  productName: string;
  variantLabel?: string | null;
  quantity: number;
  unitPricePaise: number;
  refundPaise: number;
}

export interface ReturnRequestDto {
  id: string;
  requestNumber: string;
  customerId: string;
  customer?: { id: string; name: string; email: string; phone: string } | null;
  orderId: string;
  orderNumber: string;
  reason: string;
  resolution: 'REFUND' | 'REPLACEMENT';
  status: string;
  comments?: string | null;
  evidenceUrls: string[];
  refundAmountPaise: number;
  refundAmount: number;
  refundDestination?: string | null;
  refundReference?: string | null;
  rejectionReason?: string | null;
  adminNote?: string | null;
  replacementOrderId?: string | null;
  restockReviewed: boolean;
  items: ReturnRequestItemDto[];
  createdAt: string;
  updatedAt: string;
}

export interface SupportCategoryConfigDto {
  id: string;
  label: string;
  icon: string;
  description?: string;
}

export interface NotificationTemplateDto {
  key: string;
  title: string;
  message: string;
}

export interface BusinessSettingsDto {
  returnWindowHours: number;
  allowReplacement: boolean;
  evidenceRequiredReasons: string[];
  returnReasons: string[];
  codRefundMethod: string;
  refundProcessingText: string;
  supportEmail?: string | null;
  supportPhone?: string | null;
  supportWhatsapp?: string | null;
  supportHours: string;
  supportResponseTime: string;
  supportCategories: SupportCategoryConfigDto[];
  invoiceBusinessName: string;
  invoiceLogoUrl?: string | null;
  invoiceRegisteredAddress?: string | null;
  invoiceGstin?: string | null;
  invoicePrefix: string;
  invoiceFooter: string;
  invoiceCustomerCare?: string | null;
  invoiceShowTaxBreakdown: boolean;
  notificationTemplates: NotificationTemplateDto[];
}

export interface NotificationCampaignDto {
  id: string;
  title: string;
  message: string;
  image?: string | null;
  category: string;
  destinationType: string;
  destinationUrl?: string | null;
  ctaLabel?: string | null;
  audienceType: string;
  audienceZoneId?: string | null;
  status: 'DRAFT' | 'SCHEDULED' | 'SENT' | 'ARCHIVED';
  scheduledAt?: string | null;
  expiresAt?: string | null;
  sentAt?: string | null;
  sentCount: number;
  readCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ReorderCheckResultDto {
  items: Array<{
    productId: string;
    variantId?: string | null;
    productName: string;
    variantLabel?: string | null;
    image?: string | null;
    requestedQty: number;
    eligibleQty: number;
    previousUnitPricePaise: number;
    currentUnitPricePaise: number;
    priceChanged: boolean;
    available: boolean;
    reason?: string | null;
  }>;
  unavailableCount: number;
  priceChangedCount: number;
  deliveryServiceable: boolean | null;
  deliveryReason?: string | null;
}

export interface ServiceabilityResultDto {
  serviceable: boolean;
  reason?: string | null;
  distanceKm?: number | null;
  zoneId?: string | null;
  zoneName?: string | null;
  storeName: string;
  estimatedMinutes: number;
  estimatedArrivalAt: string;
  expressAvailable: boolean;
  expressLabel: string;
  deliveryFeePaise: number;
  minOrderValuePaise: number;
}

export interface CheckoutQuoteItemDto {
  productId: string;
  variantId?: string | null;
  variantLabel?: string | null;
  productName: string;
  productImage?: string | null;
  quantity: number;
  unitPricePaise: number;
  mrpPaise: number;
  lineTotalPaise: number;
  lineMrpTotalPaise: number;
  availableStock: number;
  isAvailable: boolean;
  issue?: string | null;
}

export interface CheckoutQuoteDto {
  serviceability: ServiceabilityResultDto | null;
  items: CheckoutQuoteItemDto[];
  hasUnavailableItems: boolean;
  couponCode?: string | null;
  couponError?: string | null;
  itemTotalPaise: number;
  mrpTotalPaise: number;
  productDiscountPaise: number;
  couponDiscountPaise: number;
  deliveryFeePaise: number;
  deliveryFeeWaived: boolean;
  distanceFeePaise: number;
  handlingFeePaise: number;
  platformFeePaise: number;
  taxPaise: number;
  taxRatePercent: number;
  grandTotalPaise: number;
  totalSavingsPaise: number;
  minOrderValuePaise: number;
  meetsMinOrder: boolean;
  canProceed: boolean;
  blockingReasons: string[];
}

export interface CheckoutSessionDto {
  addressId?: string | null;
  deliveryInstructions: string[];
  deliveryNote?: string | null;
  couponCode?: string | null;
  validatedAt?: string | null;
  quotedTotalPaise?: number | null;
  estimatedDeliveryMinutes?: number | null;
  estimatedArrivalAt?: string | null;
}

export interface OrderStatusHistoryDto {
  id: string;
  previousStatus?: string | null;
  status: OrderStatusType;
  note?: string | null;
  reason?: string | null;
  updatedById?: string | null;
  updatedByRole?: string | null;
  createdAt: string;
}

export interface PaymentDto {
  id: string;
  method: PaymentMethodType;
  status: PaymentStatusType;
  amountPaise: number;
  amount: number;
  gatewayOrderId?: string | null;
  gatewayPaymentId?: string | null;
  verifiedAt?: string | null;
}

export interface OrderDto {
  id: string;
  orderNumber: string;
  customerId: string;
  customer?: Pick<UserDto, 'id' | 'name' | 'phone' | 'email'> | null;
  deliveryPartnerId?: string | null;
  deliveryPartner?: {
    id: string;
    name: string;
    phone: string;
    avatar?: string | null;
    currentLat?: number | null;
    currentLng?: number | null;
    lastLocationAt?: string | null;
    vehicleType?: string | null;
    vehicleNumber?: string | null;
    ratingAvg?: number;
    ratingCount?: number;
  } | null;
  status: OrderStatusType;
  items: OrderItemDto[];
  addressSnapshot: OrderAddressSnapshotDto;
  payment?: PaymentDto | null;
  couponCode?: string | null;
  subtotalPaise: number;
  productDiscountPaise?: number;
  discountPaise: number;
  deliveryChargePaise: number;
  distanceFeePaise?: number;
  handlingFeePaise?: number;
  platformFeePaise?: number;
  taxPaise: number;
  totalPaise: number;
  subtotal: number;
  productDiscountAmount?: number;
  discountAmount: number;
  deliveryCharge: number;
  distanceFee?: number;
  handlingFee?: number;
  platformFee?: number;
  taxAmount: number;
  totalAmount: number;
  deliveryInstructions?: string[];
  deliveryNote?: string | null;
  deliveryZoneName?: string | null;
  estimatedDeliveryMinutes?: number | null;
  estimatedArrivalAt?: string | null;
  remainingDistanceKm?: number | null;
  assignmentAttempts: number;
  statusHistory: OrderStatusHistoryDto[];
  deliveryOtp?: string | null;
  deliveryOtpExpiresAt?: string | null;
  deliveryOtpVerifiedAt?: string | null;
  pickupOtp?: string | null;
  pickupOtpExpiry?: string | null;
  arrivedAtStoreAt?: string | null;
  pickedUpAt?: string | null;
  outForDeliveryAt?: string | null;
  arrivedAtCustomerAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  cancellationNote?: string | null;
  cancelledByRole?: string | null;
  refundStatus?: string | null;
  refundReference?: string | null;
  rating?: OrderRatingDto | null;
  storeLocation?: { name: string; lat: number; lng: number } | null;
  createdAt: string;
  updatedAt: string;
}

export interface CommissionDto {
  id: string;
  deliveryPartnerId: string;
  orderId: string;
  orderNumber?: string;
  orderValuePaise: number;
  orderValue: number;
  commissionRate: number;
  commissionAmountPaise: number;
  commissionAmount: number;
  status: CommissionStatusType;
  creditedAt?: string | null;
  createdAt: string;
}

export interface DailySettlementDto {
  id: string;
  partnerId: string;
  partner?: Pick<UserDto, 'id' | 'name' | 'phone' | 'avatar'> | null;
  businessDate: string;
  totalOrders: number;
  totalOrderValuePaise: number;
  commissionRate: number;
  commissionEarnedPaise: number;
  cashCollectedPaise: number;
  amountToSubmitPaise: number;
  amountSubmittedPaise: number;
  differencePaise: number;
  totalOrderValue: number;
  commissionEarned: number;
  cashCollected: number;
  amountToSubmit: number;
  amountSubmitted: number;
  difference: number;
  status: SettlementStatusType;
  closedAt?: string | null;
  closedByName?: string | null;
  adminNotes?: string | null;
  partnerNotes?: string | null;
}

export interface DeliveryStatsDto {
  todayOrders: number;
  todayEarnings: number;
  monthEarnings: number;
  totalEarned: number;
  pendingPayout: number;
  todayCodCollected: number;
  settlementStatus: SettlementStatusType;
  weeklyEarnings: Array<{ day: string; earnings: number }>;
}

export interface AdminDashboardStatsDto {
  totalRevenue: number;
  totalOrders: number;
  activeOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  fulfillmentRate: number | null;
  lowStockProducts: number;
  onlinePartners: number;
  totalCustomers: number;
  weeklyRevenue: Array<{ name: string; revenue: number; orders: number }>;
  lowStock: ProductDto[];
}

export interface AdminAnalyticsDto {
  rangeDays: number;
  netSales: number;
  totalOrders: number;
  newCustomers: number;
  avgOrderValue: number;
  fulfillmentRate: number | null;
  revenueOverTime: Array<{ date: string; revenue: number; orders: number }>;
  ordersByStatus: Array<{ name: string; value: number }>;
  topProducts: ProductDto[];
}

export const SOCKET_EVENTS = {
  ORDER_NEW: 'order:new',
  ORDER_STATUS_CHANGED: 'order:status_changed',
  ORDER_CANCELLED: 'order:cancelled',
  ORDER_NEW_REQUEST: 'order:new_request',
  ORDER_REQUEST_EXPIRED: 'order:request_expired',
  ORDER_ACCEPT: 'order:accept',
  ORDER_ACCEPT_CONFIRMED: 'order:accept_confirmed',
  ORDER_ALREADY_TAKEN: 'order:already_taken',
  ORDER_DECLINE: 'order:decline',
  ORDER_JOIN: 'order:subscribe',
  ORDER_LEAVE: 'order:unsubscribe',
  ORDER_CHAT_MESSAGE: 'order:chat_message',
  ORDER_ETA_UPDATED: 'order:eta_updated',
  ORDER_NOTIFICATION: 'order:notification',
  PARTNER_GO_ONLINE: 'partner:go_online',
  PARTNER_GO_OFFLINE: 'partner:go_offline',
  PARTNER_STATUS_CHANGED: 'partner:status_changed',
  PARTNER_LOCATION: 'partner:location',
  LOCATION_UPDATE: 'location:update',
  SETTLEMENT_CLOSED: 'settlement:closed',
  SETTLEMENT_DISPUTE: 'settlement:dispute',
} as const;

export interface OrderStatusChangedPayload {
  orderId: string;
  orderNumber: string;
  status: OrderStatusType;
  message: string;
  partnerId?: string | null;
  partnerName?: string | null;
  pickupOtp?: string | null;
  pickupOtpExpiry?: string | null;
}

export interface DeliveryOfferPayload {
  orderId: string;
  orderNumber: string;
  itemCount: number;
  totalAmount: number;
  commission: number;
  pickupAddress: string;
  deliveryLocality: string;
  deliveryAddress: OrderAddressSnapshotDto;
}

export interface LocationUpdatePayload {
  orderId: string;
  partnerId: string;
  lat: number;
  lng: number;
  accuracy?: number;
  timestamp: string;
}

export interface SettlementNotificationPayload {
  settlementId: string;
  businessDate: string;
  amountEarned: number;
  status: SettlementStatusType;
  message: string;
}
