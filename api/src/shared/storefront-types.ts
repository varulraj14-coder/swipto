export type BannerPlacementSlot =
  | 'HERO_MAIN'
  | 'HERO_CAROUSEL'
  | 'SECONDARY_LEFT'
  | 'SECONDARY_CENTER'
  | 'SECONDARY_MIDDLE'
  | 'SECONDARY_RIGHT'
  | 'PROMO_STRIP';

export type BannerRedirectType =
  | 'MAIN_CATEGORY'
  | 'SUBCATEGORY'
  | 'PRODUCT'
  | 'OFFERS'
  | 'COLLECTION'
  | 'SEARCH'
  | 'INTERNAL_URL'
  | 'EXTERNAL_URL';

export type HomepageSectionKind =
  | 'HERO_CAROUSEL'
  | 'SECONDARY_BANNERS'
  | 'CATEGORIES'
  | 'PRODUCT_SECTION'
  | 'PROMO_BANNER';

export type ProductSelectionKind =
  | 'MANUAL'
  | 'CATEGORY'
  | 'SUBCATEGORY'
  | 'BEST_SELLING'
  | 'RECENT'
  | 'FEATURED'
  | 'DISCOUNTED'
  | 'UNDER_PRICE'
  | 'TOP_RATED'
  | 'BRAND';

export interface HeaderConfigDto {
  brandName: string;
  logoUrl?: string | null;
  mobileLogoUrl?: string | null;
  deliveryMessage: string;
  deliveryTimeText: string;
  searchPlaceholders: string[];
  trendingKeywords: string[];
  recentKeywords: string[];
  showWishlist: boolean;
  showOffersLink: boolean;
  announcementText?: string | null;
  announcementBgColor?: string | null;
  announcementTextColor?: string | null;
  showAnnouncement: boolean;
}

export interface CarouselConfigDto {
  autoplay: boolean;
  durationMs: number;
  showIndicators: boolean;
  pauseOnHover: boolean;
}

export interface CategoriesConfigDto {
  title: string;
  seeAllText: string;
  seeAllLink: string;
  desktopColumns: number;
  mobileColumns: number;
  defaultCount: number;
}

export interface CmsBannerItemDto {
  id: string;
  title: string;
  internalName?: string;
  slot: BannerPlacementSlot;
  mode: 'template' | 'full_image';
  badgeText?: string | null;
  subtitle?: string | null;
  description?: string | null;
  ctaText?: string | null;
  image: string;
  mobileImage?: string | null;
  bgColor?: string | null;
  textColor?: string | null;
  buttonColor?: string | null;
  altText?: string | null;
  redirectType?: BannerRedirectType | null;
  redirectTargetId?: string | null;
  link?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface CmsCategoryItemDto {
  categoryId: string;
  slug: string;
  name: string;
  displayName?: string | null;
  image?: string | null;
  imageAlt?: string | null;
  icon?: string | null;
  bgColor: string;
  isVisible: boolean;
  sortOrder: number;
}

export interface CmsSectionDto {
  id: string;
  internalName: string;
  title: string;
  subtitle?: string | null;
  type: HomepageSectionKind;
  selectionType?: ProductSelectionKind | null;
  categoryId?: string | null;
  subCategory?: string | null;
  brand?: string | null;
  maxPricePaise?: number | null;
  itemCount: number;
  seeAllText?: string | null;
  seeAllLink?: string | null;
  bgColor?: string | null;
  textColor?: string | null;
  buttonText?: string | null;
  buttonLink?: string | null;
  couponCode?: string | null;
  couponId?: string | null;
  bannerImage?: string | null;
  bannerMobileImage?: string | null;
  displayOrder: number;
  isVisible: boolean;
  isSystem: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  productIds: string[];
  metadata?: Record<string, unknown> | null;
}

export interface FooterLinkItemDto {
  label: string;
  href: string;
}

export interface FooterSettingsDto {
  logoUrl?: string | null;
  brandName: string;
  description: string;
  contactEmail?: string | null;
  contactPhone?: string | null;
  socialLinks: FooterLinkItemDto[];
  appLinks: FooterLinkItemDto[];
  paymentBadges: string[];
  usefulLinks: FooterLinkItemDto[];
  popularCategories: FooterLinkItemDto[];
  supportLinks: FooterLinkItemDto[];
  copyrightText: string;
  legalText?: string | null;
}

export interface StorefrontSnapshotDto {
  header: HeaderConfigDto;
  carousel: CarouselConfigDto;
  categoriesConfig: CategoriesConfigDto;
  heroBanners: CmsBannerItemDto[];
  secondaryBanners: CmsBannerItemDto[];
  categories: CmsCategoryItemDto[];
  sections: CmsSectionDto[];
  footer: FooterSettingsDto;
}

export interface HydratedCouponDto {
  id: string;
  code: string;
  discountType: 'PERCENTAGE' | 'FIXED';
  discountValue: number;
  minOrderPaise: number;
  maxDiscountPaise?: number | null;
  expiresAt: string;
}

export interface HydratedProductSummary {
  id: string;
  name: string;
  brand?: string | null;
  description: string;
  categoryId: string;
  category?: { id: string; name: string; slug: string; icon?: string | null } | null;
  subCategory?: string | null;
  images: string[];
  pricePaise: number;
  mrpPaise: number;
  price: number;
  mrp: number;
  discountPercent?: number | null;
  stock: number;
  lowStockThreshold: number;
  weight?: string | null;
  unit?: string | null;
  packSize?: string | null;
  tags: string[];
  isActive: boolean;
  ratingAvg: number;
  ratingCount: number;
  soldCount: number;
  highlights: Array<{ label: string; value: string }>;
  information: Array<{ label: string; value: string }>;
  offers: Array<{ text: string; color: string }>;
  easyRefunds: boolean;
  fastDelivery: boolean;
  isHomePage: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HydratedSectionDto extends CmsSectionDto {
  products: HydratedProductSummary[];
  coupon: HydratedCouponDto | null;
}

export interface StorefrontHomePayload {
  isPreview: boolean;
  versionNumber?: number | null;
  publishedAt?: string | null;
  header: HeaderConfigDto;
  carousel: CarouselConfigDto;
  categoriesConfig: CategoriesConfigDto;
  heroBanners: CmsBannerItemDto[];
  secondaryBanners: CmsBannerItemDto[];
  categories: CmsCategoryItemDto[];
  sections: HydratedSectionDto[];
  footer: FooterSettingsDto;
}

export interface HomepageVersionSummaryDto {
  id: string;
  versionNumber: number;
  label?: string | null;
  publishedByName?: string | null;
  isPublished: boolean;
  createdAt: string;
}

export interface AdminStorefrontOverviewDto {
  settings: {
    hasUnpublishedChanges: boolean;
    publishedVersionId?: string | null;
    updatedAt: string;
  };
  stats: {
    activeHeroBanners: number;
    activeSecondaryBanners: number;
    visibleCategories: number;
    activeProductSections: number;
    featuredProducts: number;
    scheduledPromotions: number;
    unpublishedChanges: boolean;
  };
  draft: StorefrontSnapshotDto;
  publishedVersion: HomepageVersionSummaryDto | null;
}
