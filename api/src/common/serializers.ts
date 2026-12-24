import type {
  BannerDto,
  CategoryDto,
  CommissionDto,
  CouponDto,
  DailySettlementDto,
  OrderDto,
  ProductDto,
  ReviewDto,
  UserDto,
} from '../shared/types';
import { paiseToRupees } from '../shared/database';
import type {
  Banner,
  Category,
  Commission,
  Coupon,
  CustomerAddress,
  DailySettlement,
  DeliveryPartnerProfile,
  Order,
  OrderAddressSnapshot,
  OrderItem,
  OrderRating,
  OrderStatusHistory,
  Payment,
  Product,
  ProductHighlight,
  ProductImage,
  ProductOffer,
  ProductSpecification,
  ProductVariant,
  RelatedProduct,
  Review,
  User,
  WishlistItem,
} from '../shared/database';

function maskAccountNumber(acc: string | null | undefined): string | null {
  if (!acc) return null;
  if (acc.length <= 4) return '****';
  return `${'*'.repeat(acc.length - 4)}${acc.slice(-4)}`;
}

export type FullUserRecord = User & {
  addresses?: CustomerAddress[];
  wishlistItems?: WishlistItem[];
  deliveryProfile?: DeliveryPartnerProfile | null;
};

export function serializeUser(user: FullUserRecord, includeBankMasked = true): UserDto {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
    phoneVerifiedAt: user.phoneVerifiedAt?.toISOString() ?? null,
    hasPassword: Boolean(user.passwordHash),
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    passwordChangedAt: user.passwordChangedAt?.toISOString() ?? null,
    role: user.role,
    avatar: user.avatar,
    isActive: user.isActive,
    ...(user.addresses
      ? {
          addresses: user.addresses.map((a) => ({
            id: a.id,
            label: a.label,
            recipientName: a.recipientName ?? null,
            houseNo: a.houseNo ?? null,
            floor: (a as { floor?: string | null }).floor ?? null,
            buildingName: a.buildingName ?? null,
            street: a.street,
            area: a.area ?? null,
            landmark: a.landmark ?? null,
            city: a.city,
            state: a.state ?? null,
            pincode: a.pincode,
            phone: a.phone,
            formattedAddress: (a as { formattedAddress?: string | null }).formattedAddress ?? null,
            lat: a.lat,
            lng: a.lng,
            locationAccuracy: (a as { locationAccuracy?: number | null }).locationAccuracy ?? null,
            locationSource: (a as { locationSource?: string | null }).locationSource ?? null,
            confirmedAt: (a as { confirmedAt?: Date | null }).confirmedAt?.toISOString() ?? null,
            isDefault: a.isDefault,
          })),
        }
      : {}),
    ...(user.wishlistItems
      ? { wishlistProductIds: user.wishlistItems.map((w) => w.productId) }
      : {}),
    ...(user.deliveryProfile
      ? {
          deliveryProfile: {
            id: user.deliveryProfile.id,
            vehicleType: user.deliveryProfile.vehicleType,
            vehicleNumber: user.deliveryProfile.vehicleNumber,
            licenseNumber: user.deliveryProfile.licenseNumber,
            currentLat: user.deliveryProfile.currentLat,
            currentLng: user.deliveryProfile.currentLng,
            lastLocationAt: user.deliveryProfile.lastLocationAt?.toISOString() ?? null,
            isOnline: user.deliveryProfile.isOnline,
            isAvailable: user.deliveryProfile.isAvailable,
            maxActiveOrders: user.deliveryProfile.maxActiveOrders,
            ratingAvg: user.deliveryProfile.ratingAvg ?? 0,
            ratingCount: user.deliveryProfile.ratingCount ?? 0,
            totalEarningsPaise: user.deliveryProfile.totalEarningsPaise,
            totalOrders: user.deliveryProfile.totalOrders,
            commissionRate: user.deliveryProfile.commissionRate,
            walletBalancePaise: user.deliveryProfile.walletBalancePaise,
            bankHolderName: includeBankMasked ? user.deliveryProfile.bankHolderName : null,
            bankAccountMasked: includeBankMasked
              ? maskAccountNumber(user.deliveryProfile.bankAccountNo)
              : null,
            bankIfsc: includeBankMasked ? user.deliveryProfile.bankIfsc : null,
          },
        }
      : { deliveryProfile: null }),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export function serializeCategory(
  cat: Category & {
    parentCategory?: { name: string } | null;
    subCategories?: Category[];
    _count?: { products?: number; subCategoryProducts?: number; subCategories?: number };
  },
): CategoryDto {
  return {
    id: cat.id,
    name: cat.name,
    slug: cat.slug,
    icon: cat.icon,
    image: cat.image,
    imageAlt: cat.imageAlt ?? null,
    description: cat.description,
    backgroundColor: cat.backgroundColor ?? '#EFFAF3',
    isActive: cat.isActive,
    isArchived: cat.isArchived,
    showOnHomepage: cat.showOnHomepage,
    showInNavigation: cat.showInNavigation,
    seoTitle: cat.seoTitle,
    seoDescription: cat.seoDescription,
    sortOrder: cat.sortOrder,
    parentCategoryId: cat.parentCategoryId,
    parentCategoryName: cat.parentCategory?.name ?? null,
    productCount: cat.parentCategoryId
      ? (cat._count?.subCategoryProducts ?? 0) + (cat._count?.products ?? 0)
      : (cat._count?.products ?? 0),
    subCategoryCount: cat._count?.subCategories ?? cat.subCategories?.length ?? 0,
    ...(cat.subCategories ? { subCategories: cat.subCategories.map((s) => serializeCategory(s)) } : {}),
    createdAt: cat.createdAt.toISOString(),
    updatedAt: cat.updatedAt.toISOString(),
  };
}

export type FullProductRecord = Product & {
  category?: Category | null;
  subCategoryRef?: Category | null;
  images?: ProductImage[];
  variants?: ProductVariant[];
  highlightItems?: ProductHighlight[];
  specifications?: ProductSpecification[];
  productOffers?: ProductOffer[];
  relatedFrom?: RelatedProduct[];
};

export function serializeProduct(product: FullProductRecord): ProductDto {
  const computedDiscount =
    product.mrpPaise > product.pricePaise
      ? Math.round(((product.mrpPaise - product.pricePaise) / product.mrpPaise) * 100)
      : 0;
  return {
    id: product.id,
    name: product.name,
    shortDescription: product.shortDescription ?? null,
    description: product.description,
    status: product.status ?? 'PUBLISHED',
    autoRecommendations: product.autoRecommendations ?? true,
    categoryId: product.categoryId,
    category: product.category
      ? {
          id: product.category.id,
          name: product.category.name,
          slug: product.category.slug,
          icon: product.category.icon,
        }
      : null,
    subCategoryId: product.subCategoryId,
    subCategoryRef: product.subCategoryRef
      ? {
          id: product.subCategoryRef.id,
          name: product.subCategoryRef.name,
          slug: product.subCategoryRef.slug,
          image: product.subCategoryRef.image,
        }
      : null,
    subCategory: product.subCategoryRef?.name ?? product.subCategory,
    images: (product.images ?? [])
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((img) => img.url),
    ...(product.variants
      ? {
          variants: product.variants
            .slice()
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((v) => ({
              id: v.id,
              productId: v.productId,
              sku: v.sku,
              packSize: v.packSize,
              unit: v.unit,
              pricePaise: v.pricePaise,
              mrpPaise: v.mrpPaise,
              price: paiseToRupees(v.pricePaise),
              mrp: paiseToRupees(v.mrpPaise),
              discountPercent:
                v.mrpPaise > v.pricePaise
                  ? Math.round(((v.mrpPaise - v.pricePaise) / v.mrpPaise) * 100)
                  : 0,
              stock: v.stock,
              image: v.image,
              isAvailable: v.isAvailable,
              isDefault: v.isDefault,
              sortOrder: v.sortOrder,
            })),
        }
      : {}),
    ...(product.highlightItems
      ? {
          highlightItems: product.highlightItems
            .slice()
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((h) => ({
              id: h.id,
              icon: h.icon,
              label: h.label,
              value: h.value,
              sortOrder: h.sortOrder,
            })),
        }
      : {}),
    ...(product.specifications
      ? {
          specifications: product.specifications
            .slice()
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((s) => ({
              id: s.id,
              label: s.label,
              value: s.value,
              sortOrder: s.sortOrder,
            })),
        }
      : {}),
    ...(product.productOffers
      ? {
          productOffers: product.productOffers
            .slice()
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((o) => ({
              id: o.id,
              productId: o.productId,
              couponId: o.couponId,
              title: o.title,
              description: o.description,
              couponCode: o.couponCode,
              discountType: o.discountType,
              discountValue: o.discountValue,
              minOrderPaise: o.minOrderPaise,
              minOrderValue: o.minOrderPaise !== null && o.minOrderPaise !== undefined ? paiseToRupees(o.minOrderPaise) : null,
              startsAt: o.startsAt?.toISOString() ?? null,
              endsAt: o.endsAt?.toISOString() ?? null,
              isActive: o.isActive,
              sortOrder: o.sortOrder,
            })),
        }
      : {}),
    ...(product.relatedFrom
      ? {
          relatedProductIds: product.relatedFrom
            .slice()
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((r) => r.relatedProductId),
        }
      : {}),
    pricePaise: product.pricePaise,
    mrpPaise: product.mrpPaise,
    price: paiseToRupees(product.pricePaise),
    mrp: paiseToRupees(product.mrpPaise),
    discountPercent: computedDiscount,
    stock: product.stock,
    lowStockThreshold: product.lowStockThreshold,
    maxPurchaseQty: product.maxPurchaseQty,
    weight: product.weight,
    unit: product.unit,
    tags: product.tags,
    nutritionalInfo: (product.nutritionalInfo as Record<string, string> | null) ?? null,
    isActive: product.isActive,
    isFeatured: product.isFeatured,
    isVegetarian: product.isVegetarian,
    displayOrder: product.displayOrder,
    ratingAvg: product.ratingAvg,
    ratingCount: product.ratingCount,
    soldCount: product.soldCount,
    highlights: Array.isArray(product.highlights)
      ? (product.highlights as Array<{ label: string; value: string }>)
      : [],
    information: Array.isArray(product.information)
      ? (product.information as Array<{ label: string; value: string }>)
      : [],
    offers: Array.isArray(product.offers)
      ? (product.offers as Array<{ text: string; color: string }>)
      : [],
    easyRefunds: product.easyRefunds,
    fastDelivery: product.fastDelivery,
    netQuantity: product.netQuantity,
    countryOfOrigin: product.countryOfOrigin,
    shelfLife: product.shelfLife,
    sellerName: product.sellerName,
    sellerAddress: product.sellerAddress,
    brand: product.brand,
    sku: product.sku,
    packSize: product.packSize,
    ingredients: product.ingredients,
    storageInstructions: product.storageInstructions,
    usageInstructions: product.usageInstructions,
    manufacturer: product.manufacturer,
    isHomePage: product.isHomePage,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

export function serializeReview(
  review: Review & { user?: { name: string } | null; product?: { name: string } | null },
): ReviewDto {
  return {
    id: review.id,
    userId: review.userId,
    userName: review.user?.name ?? 'Customer',
    productId: review.productId,
    ...(review.product ? { productName: review.product.name } : {}),
    rating: review.rating,
    comment: review.comment,
    isVerifiedPurchase: review.isVerifiedPurchase ?? false,
    isApproved: review.isApproved ?? true,
    moderatedAt: review.moderatedAt?.toISOString() ?? null,
    createdAt: review.createdAt.toISOString(),
  };
}

export function serializeBanner(banner: Banner): BannerDto {
  return {
    id: banner.id,
    title: banner.title,
    internalName: banner.internalName ?? banner.title,
    placement: banner.placement,
    image: banner.image,
    mobileImage: banner.mobileImage ?? null,
    altText: banner.altText ?? null,
    redirectType: banner.redirectType ?? null,
    redirectTargetId: banner.redirectTargetId ?? null,
    link: banner.link,
    startsAt: banner.startsAt?.toISOString() ?? null,
    endsAt: banner.endsAt?.toISOString() ?? null,
    isActive: banner.isActive,
    sortOrder: banner.sortOrder,
    createdAt: banner.createdAt.toISOString(),
    updatedAt: banner.updatedAt.toISOString(),
  };
}

export function serializeCoupon(coupon: Coupon): CouponDto {
  return {
    id: coupon.id,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    minOrderValuePaise: coupon.minOrderPaise,
    maxDiscountPaise: coupon.maxDiscountPaise,
    maxUses: coupon.maxUses,
    usedCount: coupon.usedCount,
    expiresAt: coupon.expiresAt.toISOString(),
    isActive: coupon.isActive,
  };
}

export type FullOrderRecord = Order & {
  customer?: Pick<User, 'id' | 'name' | 'phone' | 'email'> | null;
  deliveryPartner?: (Pick<User, 'id' | 'name' | 'phone' | 'avatar'> & {
    deliveryProfile?: Partial<
      Pick<
        DeliveryPartnerProfile,
        'currentLat' | 'currentLng' | 'lastLocationAt' | 'vehicleType' | 'vehicleNumber' | 'ratingAvg' | 'ratingCount'
      >
    > | null;
  }) | null;
  items?: OrderItem[];
  addressSnapshot?: OrderAddressSnapshot | null;
  payment?: Payment | null;
  statusHistory?: OrderStatusHistory[];
  rating?: OrderRating | null;
};

export interface OrderSerializationVisibility {
  includeDeliveryOtp: boolean;
  includePickupOtp: boolean;
}

export function serializeOrder(
  order: FullOrderRecord,
  visibility: OrderSerializationVisibility = { includeDeliveryOtp: false, includePickupOtp: false },
): OrderDto {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    customerId: order.customerId,
    customer: order.customer
      ? {
          id: order.customer.id,
          name: order.customer.name,
          phone: order.customer.phone,
          email: order.customer.email,
        }
      : null,
    deliveryPartnerId: order.deliveryPartnerId,
    deliveryPartner: order.deliveryPartner
      ? {
          id: order.deliveryPartner.id,
          name: order.deliveryPartner.name,
          phone: order.deliveryPartner.phone ?? '',
          avatar: order.deliveryPartner.avatar,
          currentLat: order.deliveryPartner.deliveryProfile?.currentLat ?? null,
          currentLng: order.deliveryPartner.deliveryProfile?.currentLng ?? null,
          lastLocationAt:
            order.deliveryPartner.deliveryProfile?.lastLocationAt?.toISOString() ?? null,
          vehicleType: order.deliveryPartner.deliveryProfile?.vehicleType ?? null,
          vehicleNumber: order.deliveryPartner.deliveryProfile?.vehicleNumber ?? null,
          ratingAvg: order.deliveryPartner.deliveryProfile?.ratingAvg ?? 0,
          ratingCount: order.deliveryPartner.deliveryProfile?.ratingCount ?? 0,
        }
      : null,
    status: order.status,
    items: (order.items ?? []).map((item) => ({
      id: item.id,
      productId: item.productId,
      variantId: item.variantId ?? null,
      variantLabel: item.variantLabel ?? null,
      productName: item.productName,
      productImage: item.productImage,
      quantity: item.quantity,
      unitPricePaise: item.unitPricePaise,
      unitPrice: paiseToRupees(item.unitPricePaise),
      lineTotalPaise: item.lineTotalPaise,
    })),
    addressSnapshot: order.addressSnapshot
      ? {
          label: order.addressSnapshot.label,
          recipientName: order.addressSnapshot.recipientName ?? null,
          houseNo: order.addressSnapshot.houseNo ?? null,
          buildingName: order.addressSnapshot.buildingName ?? null,
          street: order.addressSnapshot.street,
          area: order.addressSnapshot.area ?? null,
          landmark: order.addressSnapshot.landmark ?? null,
          city: order.addressSnapshot.city,
          state: order.addressSnapshot.state ?? null,
          pincode: order.addressSnapshot.pincode,
          phone: order.addressSnapshot.phone,
          lat: order.addressSnapshot.lat,
          lng: order.addressSnapshot.lng,
        }
      : { street: '', city: '', pincode: '' },
    payment: order.payment
      ? {
          id: order.payment.id,
          method: order.payment.method,
          status: order.payment.status,
          amountPaise: order.payment.amountPaise,
          amount: paiseToRupees(order.payment.amountPaise),
          gatewayOrderId: order.payment.gatewayOrderId,
          gatewayPaymentId: order.payment.gatewayPaymentId,
          verifiedAt: order.payment.verifiedAt?.toISOString() ?? null,
        }
      : null,
    couponCode: order.couponCode,
    subtotalPaise: order.subtotalPaise,
    productDiscountPaise: order.productDiscountPaise ?? 0,
    discountPaise: order.discountPaise,
    deliveryChargePaise: order.deliveryChargePaise,
    distanceFeePaise: order.distanceFeePaise ?? 0,
    handlingFeePaise: order.handlingFeePaise ?? 0,
    platformFeePaise: order.platformFeePaise ?? 0,
    taxPaise: order.taxPaise,
    totalPaise: order.totalPaise,
    subtotal: paiseToRupees(order.subtotalPaise),
    productDiscountAmount: paiseToRupees(order.productDiscountPaise ?? 0),
    discountAmount: paiseToRupees(order.discountPaise),
    deliveryCharge: paiseToRupees(order.deliveryChargePaise),
    distanceFee: paiseToRupees(order.distanceFeePaise ?? 0),
    handlingFee: paiseToRupees(order.handlingFeePaise ?? 0),
    platformFee: paiseToRupees(order.platformFeePaise ?? 0),
    taxAmount: paiseToRupees(order.taxPaise),
    totalAmount: paiseToRupees(order.totalPaise),
    deliveryInstructions: order.deliveryInstructions ?? [],
    deliveryNote: order.deliveryNote ?? null,
    deliveryZoneName: order.deliveryZoneName ?? null,
    estimatedDeliveryMinutes: order.estimatedDeliveryMinutes ?? null,
    estimatedArrivalAt: order.estimatedArrivalAt?.toISOString() ?? null,
    remainingDistanceKm: order.remainingDistanceKm ?? null,
    assignmentAttempts: order.assignmentAttempts,
    statusHistory: (order.statusHistory ?? []).map((h) => ({
      id: h.id,
      previousStatus: h.previousStatus ?? null,
      status: h.status,
      note: h.note,
      reason: h.reason ?? null,
      updatedById: h.updatedById ?? null,
      updatedByRole: h.updatedByRole ?? null,
      createdAt: h.createdAt.toISOString(),
    })),
    deliveryOtp: visibility.includeDeliveryOtp ? order.deliveryOtp : null,
    deliveryOtpExpiresAt: visibility.includeDeliveryOtp
      ? (order.deliveryOtpExpiresAt?.toISOString() ?? null)
      : null,
    deliveryOtpVerifiedAt: order.deliveryOtpVerifiedAt?.toISOString() ?? null,
    pickupOtp: visibility.includePickupOtp ? order.pickupOtp : null,
    pickupOtpExpiry: visibility.includePickupOtp ? (order.pickupOtpExpiry?.toISOString() ?? null) : null,
    arrivedAtStoreAt: order.arrivedAtStoreAt?.toISOString() ?? null,
    pickedUpAt: order.pickedUpAt?.toISOString() ?? null,
    outForDeliveryAt: order.outForDeliveryAt?.toISOString() ?? null,
    arrivedAtCustomerAt: order.arrivedAtCustomerAt?.toISOString() ?? null,
    deliveredAt: order.deliveredAt?.toISOString() ?? null,
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    cancellationReason: order.cancellationReason ?? null,
    cancellationNote: order.cancellationNote ?? null,
    cancelledByRole: order.cancelledByRole ?? null,
    refundStatus: order.refundStatus ?? null,
    refundReference: order.refundReference ?? null,
    rating: order.rating
      ? {
          id: order.rating.id,
          orderId: order.rating.orderId,
          customerId: order.rating.customerId,
          partnerId: order.rating.partnerId,
          stars: order.rating.stars,
          tags: order.rating.tags ?? [],
          comment: order.rating.comment ?? null,
          createdAt: order.rating.createdAt.toISOString(),
        }
      : null,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

export function serializeCommission(
  c: Commission & { order?: Pick<Order, 'orderNumber'> | null },
): CommissionDto {
  return {
    id: c.id,
    deliveryPartnerId: c.deliveryPartnerId,
    orderId: c.orderId,
    orderNumber: c.order?.orderNumber,
    orderValuePaise: c.orderValuePaise,
    orderValue: paiseToRupees(c.orderValuePaise),
    commissionRate: c.commissionRate,
    commissionAmountPaise: c.commissionAmountPaise,
    commissionAmount: paiseToRupees(c.commissionAmountPaise),
    status: c.status,
    creditedAt: c.creditedAt?.toISOString() ?? null,
    createdAt: c.createdAt.toISOString(),
  };
}

export function serializeSettlement(
  s: DailySettlement & {
    partner?: Pick<User, 'id' | 'name' | 'phone' | 'avatar'> | null;
    closedBy?: Pick<User, 'name'> | null;
  },
): DailySettlementDto {
  return {
    id: s.id,
    partnerId: s.partnerId,
    partner: s.partner
      ? {
          id: s.partner.id,
          name: s.partner.name,
          phone: s.partner.phone,
          avatar: s.partner.avatar,
        }
      : null,
    businessDate: s.businessDate,
    totalOrders: s.totalOrders,
    totalOrderValuePaise: s.totalOrderValuePaise,
    commissionRate: s.commissionRate,
    commissionEarnedPaise: s.commissionEarnedPaise,
    cashCollectedPaise: s.cashCollectedPaise,
    amountToSubmitPaise: s.amountToSubmitPaise,
    amountSubmittedPaise: s.amountSubmittedPaise,
    differencePaise: s.differencePaise,
    totalOrderValue: paiseToRupees(s.totalOrderValuePaise),
    commissionEarned: paiseToRupees(s.commissionEarnedPaise),
    cashCollected: paiseToRupees(s.cashCollectedPaise),
    amountToSubmit: paiseToRupees(s.amountToSubmitPaise),
    amountSubmitted: paiseToRupees(s.amountSubmittedPaise),
    difference: paiseToRupees(s.differencePaise),
    status: s.status,
    closedAt: s.closedAt?.toISOString() ?? null,
    closedByName: s.closedBy?.name ?? null,
    adminNotes: s.adminNotes,
    partnerNotes: s.partnerNotes,
  };
}
