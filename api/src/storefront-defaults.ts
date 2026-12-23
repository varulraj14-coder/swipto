import type {
  CarouselConfigDto,
  CategoriesConfigDto,
  CmsBannerItemDto,
  CmsSectionDto,
  FooterSettingsDto,
  HeaderConfigDto,
} from './shared/storefront-types';

export const CATEGORY_PASTEL_COLORS = [
  '#E8F8F0', // pastel-mint
  '#EFFAF3', // light-green
  '#EAF4FF', // pastel-sky
  '#FFFBE6', // pastel-yellow
  '#FFF3E6', // pastel-orange
  '#FFEFE8', // pastel-peach
  '#FFF0F3', // pastel-pink
];

export const DEFAULT_HEADER_CONFIG: HeaderConfigDto = {
  brandName: 'swipto',
  logoUrl: '/images/brand/swipto-logo.png',
  mobileLogoUrl: '/images/brand/swipto-logo.png',
  deliveryMessage: 'Delivery in 10 mins',
  deliveryTimeText: '10 mins',
  searchPlaceholders: [
    'Search "Amul Milk"',
    'Search "Aashirvaad Atta"',
    'Search "Alphonso Mango"',
    'Search "boAt Earbuds"',
  ],
  trendingKeywords: ['Alphonso Mangoes', 'Makhana', 'Cold Coffee', 'Atta 5kg'],
  recentKeywords: ['Milk', 'Paneer', 'Whole Wheat Bread'],
  showWishlist: true,
  showOffersLink: true,
  announcementText: null,
  announcementBgColor: '#006B39',
  announcementTextColor: '#FFFFFF',
  showAnnouncement: false,
};

export const DEFAULT_CAROUSEL_CONFIG: CarouselConfigDto = {
  autoplay: true,
  durationMs: 4000,
  showIndicators: true,
  pauseOnHover: true,
};

export const DEFAULT_CATEGORIES_CONFIG: CategoriesConfigDto = {
  title: 'Shop by Category',
  seeAllText: 'View All',
  seeAllLink: '/category/all',
  desktopColumns: 10,
  mobileColumns: 5,
  defaultCount: 20,
};

export const DEFAULT_FOOTER_SETTINGS: FooterSettingsDto = {
  logoUrl: '/images/brand/swipto-logo.png',
  brandName: 'swipto',
  description:
    "Swipto is Chennai's fastest 10-minute quick commerce store for fresh groceries, dairy, snacks, personal care, and electronics.",
  contactEmail: 'support@swipto.in',
  contactPhone: '+91 44 4000 1010',
  socialLinks: [],
  appLinks: [],
  paymentBadges: ['UPI', 'Visa / Mastercard', 'RuPay', 'COD'],
  usefulLinks: [
    { label: 'Offers & Coupons', href: '/offers' },
    { label: 'My Wishlist', href: '/wishlist' },
    { label: 'Shopping Cart', href: '/cart' },
    { label: 'Track Orders', href: '/orders' },
  ],
  popularCategories: [
    { label: 'Fruits & Vegetables', href: '/category/grocery-and-staples' },
    { label: 'Dairy & Eggs', href: '/category/all' },
    { label: 'Snacks & Munchies', href: '/category/snacks-and-ready-to-eat-foods' },
    { label: 'Rice & Grains', href: '/category/rice-and-grains' },
  ],
  supportLinks: [
    { label: 'Help & Support', href: '/account/support' },
    { label: 'Returns & Refunds', href: '/account/returns' },
    { label: 'Saved Addresses', href: '/account/addresses' },
    { label: 'Notifications', href: '/account/notifications' },
  ],
  copyrightText: '© 2026 Swipto Commerce Pvt. Ltd. All rights reserved.',
  legalText: 'Privacy Policy • Terms of Service • FSSAI Lic. 12423008001922',
};

export const DEFAULT_HERO_BANNERS: CmsBannerItemDto[] = [
  {
    id: 'hero-default-1',
    internalName: 'Hero Slide 1 - Farm Fresh',
    title: 'Farm Fresh, Delivered Fast',
    slot: 'HERO_CAROUSEL',
    mode: 'full_image',
    image: '/stitch/image_1.png',
    mobileImage: '/stitch/image_1.png',
    altText: 'Fresh vegetables and fruits basket',
    redirectType: 'MAIN_CATEGORY',
    link: '/category/grocery-and-staples',
    startsAt: null,
    endsAt: null,
    sortOrder: 0,
    isActive: true,
  },
  {
    id: 'hero-default-2',
    internalName: 'Hero Slide 2 - Morning Essentials',
    title: 'Morning Essentials by 7 AM',
    slot: 'HERO_CAROUSEL',
    mode: 'full_image',
    image: '/stitch/image_2.png',
    mobileImage: '/stitch/image_2.png',
    altText: 'Breakfast milk bread and eggs',
    redirectType: 'COLLECTION',
    link: '/category/all',
    startsAt: null,
    endsAt: null,
    sortOrder: 1,
    isActive: true,
  },
];

export const DEFAULT_SECONDARY_BANNERS: CmsBannerItemDto[] = [
  {
    id: 'sec-left',
    internalName: 'Left Banner - Snacks & Munchies',
    title: 'Snacks & Munchies',
    slot: 'SECONDARY_LEFT',
    mode: 'full_image',
    image: '/stitch/image_3.png',
    mobileImage: '/stitch/image_3.png',
    altText: 'Snacks and munchies',
    redirectType: 'MAIN_CATEGORY',
    link: '/category/snacks-and-ready-to-eat-foods',
    startsAt: null,
    endsAt: null,
    sortOrder: 0,
    isActive: true,
  },
  {
    id: 'sec-center',
    internalName: 'Middle Banner - Breakfast Essentials',
    title: 'Breakfast Essentials',
    slot: 'SECONDARY_MIDDLE',
    mode: 'full_image',
    image: '/stitch/image_2.png',
    mobileImage: '/stitch/image_2.png',
    altText: 'Breakfast essentials',
    redirectType: 'MAIN_CATEGORY',
    link: '/category/biscuits-and-bakery-items',
    startsAt: null,
    endsAt: null,
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'sec-right',
    internalName: 'Right Banner - Ice Cream & Desserts',
    title: 'Ice Cream & Desserts',
    slot: 'SECONDARY_RIGHT',
    mode: 'full_image',
    image: '/stitch/image_4.png',
    mobileImage: '/stitch/image_4.png',
    altText: 'Ice cream and desserts',
    redirectType: 'SEARCH',
    link: '/search?q=chocolate',
    startsAt: null,
    endsAt: null,
    sortOrder: 2,
    isActive: true,
  },
];

export function buildDefaultSections(opts: {
  fruitsCatId?: string | null;
  fruitsSlug?: string | null;
  snacksCatId?: string | null;
  snacksSlug?: string | null;
  couponCode?: string | null;
  couponId?: string | null;
}): CmsSectionDto[] {
  return [
    {
      id: 'sec-hero',
      internalName: 'Hero Carousel',
      title: 'Hero Carousel',
      type: 'HERO_CAROUSEL',
      itemCount: 5,
      displayOrder: 0,
      isVisible: true,
      isSystem: true,
      productIds: [],
    },
    {
      id: 'sec-secondary',
      internalName: 'Secondary Banners',
      title: 'Secondary Banners',
      type: 'SECONDARY_BANNERS',
      itemCount: 3,
      displayOrder: 1,
      isVisible: true,
      isSystem: true,
      productIds: [],
    },
    {
      id: 'sec-categories',
      internalName: 'Shop by Category',
      title: 'Shop by Category',
      type: 'CATEGORIES',
      itemCount: 20,
      seeAllText: 'View All',
      seeAllLink: '/category/all',
      displayOrder: 2,
      isVisible: true,
      isSystem: true,
      productIds: [],
    },
    {
      id: 'sec-bestsellers',
      internalName: 'Best Sellers',
      title: 'Best Sellers',
      type: 'PRODUCT_SECTION',
      selectionType: 'BEST_SELLING',
      itemCount: 12,
      seeAllText: 'See All',
      seeAllLink: '/category/all',
      displayOrder: 3,
      isVisible: true,
      isSystem: false,
      productIds: [],
    },
    {
      id: 'sec-produce',
      internalName: 'Fresh Fruits & Vegetables',
      title: 'Fresh Fruits & Vegetables',
      type: 'PRODUCT_SECTION',
      selectionType: opts.fruitsCatId ? 'CATEGORY' : 'FEATURED',
      categoryId: opts.fruitsCatId ?? null,
      itemCount: 12,
      seeAllText: 'See All',
      seeAllLink: opts.fruitsSlug ? `/category/${opts.fruitsSlug}` : '/category/all',
      displayOrder: 4,
      isVisible: true,
      isSystem: false,
      productIds: [],
    },
    {
      id: 'sec-promo-1',
      internalName: 'Promotional Coupon Banner',
      title: 'Flat ₹50 OFF on Your Order',
      subtitle: 'Valid on orders above ₹200. Delivered in 10 minutes.',
      type: 'PROMO_BANNER',
      itemCount: 1,
      bgColor: '#006B39',
      textColor: '#FFFFFF',
      buttonText: 'Copy & Apply',
      buttonLink: '/cart',
      couponCode: opts.couponCode ?? 'SWIFTOO50',
      couponId: opts.couponId ?? null,
      displayOrder: 5,
      isVisible: true,
      isSystem: false,
      productIds: [],
    },
    {
      id: 'sec-snacks',
      internalName: 'Snacks & Munchies',
      title: 'Snacks & Munchies',
      type: 'PRODUCT_SECTION',
      selectionType: opts.snacksCatId ? 'CATEGORY' : 'DISCOUNTED',
      categoryId: opts.snacksCatId ?? null,
      itemCount: 12,
      seeAllText: 'See All',
      seeAllLink: opts.snacksSlug ? `/category/${opts.snacksSlug}` : '/category/all',
      displayOrder: 6,
      isVisible: true,
      isSystem: false,
      productIds: [],
    },
    {
      id: 'sec-essentials',
      internalName: 'Daily Essentials',
      title: 'Daily Essentials',
      type: 'PRODUCT_SECTION',
      selectionType: 'FEATURED',
      itemCount: 12,
      seeAllText: 'See All',
      seeAllLink: '/category/all',
      displayOrder: 7,
      isVisible: true,
      isSystem: false,
      productIds: [],
    },
  ];
}
