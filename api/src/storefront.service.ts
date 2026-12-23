import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { BannerPlacementType, HomepageSectionType, Prisma, ProductSelectionType } from '@prisma/client';
import { PrismaService } from './prisma/prisma.module';
import { serializeProduct } from './common/serializers';
import { validateBannerDestination } from './banners/banners.module';
import {
  CATEGORY_PASTEL_COLORS,
  DEFAULT_CAROUSEL_CONFIG,
  DEFAULT_CATEGORIES_CONFIG,
  DEFAULT_FOOTER_SETTINGS,
  DEFAULT_HEADER_CONFIG,
  DEFAULT_HERO_BANNERS,
  DEFAULT_SECONDARY_BANNERS,
  buildDefaultSections,
} from './storefront-defaults';
import type {
  AdminStorefrontOverviewDto,
  BannerPlacementSlot,
  CarouselConfigDto,
  CategoriesConfigDto,
  CmsBannerItemDto,
  CmsCategoryItemDto,
  CmsSectionDto,
  FooterSettingsDto,
  HeaderConfigDto,
  HomepageVersionSummaryDto,
  HydratedCouponDto,
  HydratedSectionDto,
  StorefrontHomePayload,
  StorefrontSnapshotDto,
} from './shared/storefront-types';

function isWithinSchedule(startsAt?: string | Date | null, endsAt?: string | Date | null, now = new Date()): boolean {
  if (startsAt && new Date(startsAt) > now) return false;
  if (endsAt && new Date(endsAt) < now) return false;
  return true;
}

@Injectable()
export class StorefrontCmsService {
  private initPromise: Promise<StorefrontSnapshotDto> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  private async ensureInitialized(): Promise<StorefrontSnapshotDto> {
    const existing = await this.prisma.homepageSettings.findUnique({ where: { key: 'default' } });
    if (existing) {
      return this.readPublishedSnapshotFromDb();
    }

    if (!this.initPromise) {
      this.initPromise = this.initializeDefaultSnapshot().finally(() => {
        this.initPromise = null;
      });
    }
    return this.initPromise;
  }

  private async initializeDefaultSnapshot(): Promise<StorefrontSnapshotDto> {
    // Re-check inside lock in case another replica/request just finished initializing
    const existing = await this.prisma.homepageSettings.findUnique({ where: { key: 'default' } });
    if (existing) {
      return this.readPublishedSnapshotFromDb();
    }

    // Build initial snapshot from existing DB categories/coupons + Stitch defaults
    const [categories, firstCoupon] = await Promise.all([
      this.prisma.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' }, take: 20 }),
      this.prisma.coupon.findFirst({
        where: { isActive: true, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const fruitsCat = categories.find((c) => /grocery|fruit|veg/i.test(c.name)) ?? categories[0];
    const snacksCat = categories.find((c) => /snack/i.test(c.name)) ?? categories[1];

    const initialCats: CmsCategoryItemDto[] = categories.map((c, idx) => ({
      categoryId: c.id,
      slug: c.slug,
      name: c.name,
      displayName: c.name.length > 22 ? c.name.split(' and ')[0] : c.name,
      image: c.image,
      icon: c.icon,
      bgColor: CATEGORY_PASTEL_COLORS[idx % CATEGORY_PASTEL_COLORS.length],
      isVisible: true,
      sortOrder: idx,
    }));

    const sections = buildDefaultSections({
      fruitsCatId: fruitsCat?.id ?? null,
      fruitsSlug: fruitsCat?.slug ?? null,
      snacksCatId: snacksCat?.id ?? null,
      snacksSlug: snacksCat?.slug ?? null,
      couponCode: firstCoupon?.code ?? null,
      couponId: firstCoupon?.id ?? null,
    });

    if (firstCoupon) {
      const promoSec = sections.find((s) => s.type === 'PROMO_BANNER');
      if (promoSec) {
        promoSec.title =
          firstCoupon.discountType === 'FIXED'
            ? `Flat ₹${firstCoupon.discountValue} OFF on Your Order`
            : `${firstCoupon.discountValue}% OFF on Your Order`;
        promoSec.subtitle = `Valid on orders above ₹${Math.round(firstCoupon.minOrderPaise / 100)}. Delivered in 10 minutes.`;
      }
    }

    const snapshot: StorefrontSnapshotDto = {
      header: DEFAULT_HEADER_CONFIG,
      carousel: DEFAULT_CAROUSEL_CONFIG,
      categoriesConfig: DEFAULT_CATEGORIES_CONFIG,
      heroBanners: DEFAULT_HERO_BANNERS,
      secondaryBanners: DEFAULT_SECONDARY_BANNERS,
      categories: initialCats,
      sections,
      footer: DEFAULT_FOOTER_SETTINGS,
    };

    try {
      await this.commitSnapshotTransaction(snapshot, {
        label: 'Initial Stitch Reference Layout',
        publishedById: null,
        publishedByName: 'System',
        keepExistingDraft: false,
      });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'P2002') {
        const afterRace = await this.prisma.homepageSettings.findUnique({ where: { key: 'default' } });
        if (afterRace) {
          return this.readPublishedSnapshotFromDb();
        }
      }
      throw err;
    }

    return snapshot;
  }

  private async readPublishedSnapshotFromDb(): Promise<StorefrontSnapshotDto> {
    const [settings, footer, banners, hpCats, sections] = await Promise.all([
      this.prisma.homepageSettings.findUnique({ where: { key: 'default' } }),
      this.prisma.footerSettings.findUnique({ where: { key: 'default' } }),
      this.prisma.banner.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.prisma.homepageCategory.findMany({
        include: { category: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.homepageSection.findMany({
        include: { products: { orderBy: { sortOrder: 'asc' } } },
        orderBy: { displayOrder: 'asc' },
      }),
    ]);

    const mappedBanners: CmsBannerItemDto[] = banners.map((b) => {
      const normalizedSlot: BannerPlacementSlot =
        b.placement === 'HERO_MAIN' || b.placement === 'HERO_CAROUSEL'
          ? 'HERO_CAROUSEL'
          : b.placement === 'SECONDARY_CENTER' || b.placement === 'SECONDARY_MIDDLE'
            ? 'SECONDARY_MIDDLE'
            : (b.placement as BannerPlacementSlot);
      return {
        id: b.id,
        internalName: b.internalName || b.title,
        title: b.internalName || b.title,
        slot: normalizedSlot,
        mode: 'full_image',
        badgeText: b.badgeText,
        subtitle: b.subtitle,
        description: b.description,
        ctaText: b.ctaText,
        image: b.image,
        mobileImage: b.mobileImage,
        bgColor: b.bgColor,
        textColor: b.textColor,
        buttonColor: b.buttonColor,
        altText: b.altText,
        redirectType: (b.redirectType as CmsBannerItemDto['redirectType']) ?? null,
        redirectTargetId: b.redirectTargetId ?? null,
        link: b.link,
        startsAt: b.startsAt?.toISOString() ?? null,
        endsAt: b.endsAt?.toISOString() ?? null,
        sortOrder: b.sortOrder,
        isActive: b.isActive,
      };
    });

    const heroBanners = mappedBanners
      .filter((b) => b.slot === 'HERO_CAROUSEL')
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .slice(0, 4);

    // Pick at most one banner per secondary slot (prefer active one if multiple historical rows exist)
    const pickSecondary = (slot: BannerPlacementSlot) => {
      const matches = mappedBanners.filter((b) => b.slot === slot);
      return matches.find((b) => b.isActive) ?? matches[0] ?? null;
    };
    const secondaryBanners = (['SECONDARY_LEFT', 'SECONDARY_MIDDLE', 'SECONDARY_RIGHT'] as BannerPlacementSlot[])
      .map(pickSecondary)
      .filter((b): b is CmsBannerItemDto => Boolean(b));

    const mappedCats: CmsCategoryItemDto[] = hpCats.map((hc) => ({
      categoryId: hc.categoryId,
      slug: hc.category.slug,
      name: hc.category.name,
      displayName: hc.displayName ?? hc.category.name,
      image: hc.category.image,
      icon: hc.category.icon,
      bgColor: hc.bgColor,
      isVisible: hc.isVisible && hc.category.isActive,
      sortOrder: hc.sortOrder,
    }));

    const mappedSections: CmsSectionDto[] = sections.map((s) => ({
      id: s.id,
      internalName: s.internalName,
      title: s.title,
      subtitle: s.subtitle,
      type: s.type as CmsSectionDto['type'],
      selectionType: (s.selectionType as CmsSectionDto['selectionType']) ?? null,
      categoryId: s.categoryId,
      subCategory: s.subCategory,
      brand: s.brand,
      maxPricePaise: s.maxPricePaise,
      itemCount: s.itemCount,
      seeAllText: s.seeAllText,
      seeAllLink: s.seeAllLink,
      bgColor: s.bgColor,
      textColor: s.textColor,
      buttonText: s.buttonText,
      buttonLink: s.buttonLink,
      couponCode: s.couponCode,
      couponId: s.couponId,
      bannerImage: s.bannerImage,
      bannerMobileImage: s.bannerMobileImage,
      displayOrder: s.displayOrder,
      isVisible: s.isVisible,
      isSystem: s.isSystem,
      startsAt: s.startsAt?.toISOString() ?? null,
      endsAt: s.endsAt?.toISOString() ?? null,
      productIds: s.products.map((p) => p.productId),
      metadata: (s.metadata as Record<string, unknown> | null) ?? null,
    }));

    return {
      header: (settings?.headerConfig as unknown as HeaderConfigDto) ?? DEFAULT_HEADER_CONFIG,
      carousel: (settings?.carouselConfig as unknown as CarouselConfigDto) ?? DEFAULT_CAROUSEL_CONFIG,
      categoriesConfig:
        (settings?.categoriesConfig as unknown as CategoriesConfigDto) ?? DEFAULT_CATEGORIES_CONFIG,
      heroBanners,
      secondaryBanners,
      categories: mappedCats,
      sections: mappedSections,
      footer: footer
        ? {
            logoUrl: footer.logoUrl,
            brandName: footer.brandName,
            description: footer.description,
            contactEmail: footer.contactEmail,
            contactPhone: footer.contactPhone,
            socialLinks: (footer.socialLinks as unknown as FooterSettingsDto['socialLinks']) ?? [],
            appLinks: (footer.appLinks as unknown as FooterSettingsDto['appLinks']) ?? [],
            paymentBadges: (footer.paymentBadges as unknown as string[]) ?? [],
            usefulLinks: (footer.usefulLinks as unknown as FooterSettingsDto['usefulLinks']) ?? [],
            popularCategories:
              (footer.popularCategories as unknown as FooterSettingsDto['popularCategories']) ?? [],
            supportLinks: (footer.supportLinks as unknown as FooterSettingsDto['supportLinks']) ?? [],
            copyrightText: footer.copyrightText,
            legalText: footer.legalText,
          }
        : DEFAULT_FOOTER_SETTINGS,
    };
  }

  private async getDraftSnapshot(): Promise<StorefrontSnapshotDto> {
    await this.ensureInitialized();
    const settings = await this.prisma.homepageSettings.findUnique({ where: { key: 'default' } });
    if (settings?.draftConfig) {
      return settings.draftConfig as unknown as StorefrontSnapshotDto;
    }
    return this.readPublishedSnapshotFromDb();
  }

  private async saveDraftSnapshot(draft: StorefrontSnapshotDto, updatedById?: string) {
    await this.prisma.homepageSettings.update({
      where: { key: 'default' },
      data: {
        draftConfig: draft as unknown as Prisma.InputJsonValue,
        hasUnpublishedChanges: true,
        updatedById: updatedById ?? null,
      },
    });
  }

  private async resolveSectionProducts(section: CmsSectionDto) {
    const take = Math.min(40, Math.max(1, section.itemCount || 12));
    const include = { category: true, images: { orderBy: { sortOrder: 'asc' as const } } };

    if (section.selectionType === 'MANUAL') {
      if (!section.productIds?.length) return [];
      const rows = await this.prisma.product.findMany({
        where: { id: { in: section.productIds }, isActive: true },
        include,
      });
      const byId = new Map(rows.map((r) => [r.id, r]));
      return section.productIds
        .map((id) => byId.get(id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, take)
        .map((p) => serializeProduct(p));
    }

    const where: Prisma.ProductWhereInput = { isActive: true };
    let orderBy: Prisma.ProductOrderByWithRelationInput = { createdAt: 'desc' };

    switch (section.selectionType) {
      case 'CATEGORY':
        if (section.categoryId) where.categoryId = section.categoryId;
        orderBy = { soldCount: 'desc' };
        break;
      case 'SUBCATEGORY':
        if (section.categoryId) where.categoryId = section.categoryId;
        if (section.subCategory) where.subCategory = section.subCategory;
        break;
      case 'BEST_SELLING':
        orderBy = { soldCount: 'desc' };
        break;
      case 'RECENT':
        orderBy = { createdAt: 'desc' };
        break;
      case 'FEATURED':
        where.isHomePage = true;
        orderBy = { soldCount: 'desc' };
        break;
      case 'DISCOUNTED':
        where.discountPercent = { gt: 0 };
        orderBy = { discountPercent: 'desc' };
        break;
      case 'UNDER_PRICE':
        where.pricePaise = { lte: section.maxPricePaise ?? 9900 };
        orderBy = { pricePaise: 'asc' };
        break;
      case 'TOP_RATED':
        orderBy = { ratingAvg: 'desc' };
        break;
      case 'BRAND':
        if (section.brand) where.brand = { contains: section.brand, mode: 'insensitive' };
        break;
      default:
        orderBy = { soldCount: 'desc' };
    }

    const rows = await this.prisma.product.findMany({ where, include, orderBy, take });
    return rows.map((p) => serializeProduct(p));
  }

  private async resolveCoupon(section: CmsSectionDto, now: Date): Promise<HydratedCouponDto | null> {
    if (section.type !== 'PROMO_BANNER') return null;
    if (!section.couponId && !section.couponCode) return null;

    const c = await this.prisma.coupon.findFirst({
      where: {
        ...(section.couponId ? { id: section.couponId } : { code: section.couponCode! }),
        isActive: true,
        expiresAt: { gt: now },
      },
    });
    if (!c) return null;
    if (c.maxUses !== null && c.usedCount >= c.maxUses) return null;

    return {
      id: c.id,
      code: c.code,
      discountType: c.discountType,
      discountValue: c.discountValue,
      minOrderPaise: c.minOrderPaise,
      maxDiscountPaise: c.maxDiscountPaise,
      expiresAt: c.expiresAt.toISOString(),
    };
  }

  async hydrateSnapshot(
    snapshot: StorefrontSnapshotDto,
    isPreview: boolean,
    meta?: { versionNumber?: number | null; publishedAt?: string | null },
  ): Promise<StorefrontHomePayload> {
    const now = new Date();

    const heroBanners = snapshot.heroBanners
      .filter(
        (b) =>
          Boolean(b.image?.trim()) &&
          (isPreview ? b.isActive : b.isActive && isWithinSchedule(b.startsAt, b.endsAt, now)),
      )
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .slice(0, 4)
      .map((b) => ({ ...b, mode: 'full_image' as const }));

    const secondaryOrder: BannerPlacementSlot[] = [
      'SECONDARY_LEFT',
      'SECONDARY_MIDDLE',
      'SECONDARY_RIGHT',
    ];
    const secondaryNormalized = snapshot.secondaryBanners.map((b) => ({
      ...b,
      slot: (b.slot === 'SECONDARY_CENTER' ? 'SECONDARY_MIDDLE' : b.slot) as BannerPlacementSlot,
      mode: 'full_image' as const,
    }));
    const secondaryBanners = secondaryOrder
      .map((slot) =>
        secondaryNormalized.find(
          (b) =>
            b.slot === slot &&
            Boolean(b.image?.trim()) &&
            (isPreview ? b.isActive : b.isActive && isWithinSchedule(b.startsAt, b.endsAt, now)),
        ),
      )
      .filter((b): b is NonNullable<typeof b> => Boolean(b));

    // Hydrate categories live from DB so renamed/updated images always reflect!
    const catIds = snapshot.categories.map((c) => c.categoryId);
    const liveCats = await this.prisma.category.findMany({
      where: { id: { in: catIds }, isActive: true },
    });
    const catMap = new Map(liveCats.map((c) => [c.id, c]));

    const categories: CmsCategoryItemDto[] = snapshot.categories
      .filter((c) => c.isVisible && catMap.has(c.categoryId) && !catMap.get(c.categoryId)!.parentCategoryId)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .slice(0, snapshot.categoriesConfig.defaultCount || 12)
      .map((hc) => {
        const live = catMap.get(hc.categoryId)!;
        return {
          ...hc,
          slug: live.slug,
          name: live.name,
          image: live.image,
          imageAlt: live.imageAlt ?? null,
          icon: live.icon,
        };
      });

    const visibleSections = snapshot.sections
      .filter((s) => (isPreview ? s.isVisible : s.isVisible && isWithinSchedule(s.startsAt, s.endsAt, now)))
      .sort((a, b) => a.displayOrder - b.displayOrder);

    const hydratedSections: HydratedSectionDto[] = await Promise.all(
      visibleSections.map(async (section) => {
        if (section.type === 'PRODUCT_SECTION') {
          const products = await this.resolveSectionProducts(section);
          return { ...section, products: products as unknown as HydratedSectionDto['products'], coupon: null };
        }
        if (section.type === 'PROMO_BANNER') {
          const coupon = await this.resolveCoupon(section, now);
          return { ...section, products: [], coupon };
        }
        return { ...section, products: [], coupon: null };
      }),
    );

    return {
      isPreview,
      versionNumber: meta?.versionNumber ?? null,
      publishedAt: meta?.publishedAt ?? null,
      header: snapshot.header,
      carousel: snapshot.carousel,
      categoriesConfig: snapshot.categoriesConfig,
      heroBanners,
      secondaryBanners,
      categories,
      sections: hydratedSections,
      footer: snapshot.footer,
    };
  }

  async getPublicHome(): Promise<StorefrontHomePayload> {
    const snapshot = await this.ensureInitialized();
    const settings = await this.prisma.homepageSettings.findUnique({ where: { key: 'default' } });
    let versionMeta: { versionNumber: number | null; publishedAt: string | null } = {
      versionNumber: null,
      publishedAt: null,
    };
    if (settings?.publishedVersionId) {
      const v = await this.prisma.homepageVersion.findUnique({
        where: { id: settings.publishedVersionId },
      });
      if (v) versionMeta = { versionNumber: v.versionNumber, publishedAt: v.createdAt.toISOString() };
    }
    return this.hydrateSnapshot(snapshot, false, versionMeta);
  }

  async getAdminOverview(): Promise<AdminStorefrontOverviewDto> {
    const published = await this.ensureInitialized();
    const settings = await this.prisma.homepageSettings.findUnique({ where: { key: 'default' } });
    const draft = (settings?.draftConfig as unknown as StorefrontSnapshotDto) ?? published;

    let publishedVersion: HomepageVersionSummaryDto | null = null;
    if (settings?.publishedVersionId) {
      const v = await this.prisma.homepageVersion.findUnique({
        where: { id: settings.publishedVersionId },
      });
      if (v) {
        publishedVersion = {
          id: v.id,
          versionNumber: v.versionNumber,
          label: v.label,
          publishedByName: v.publishedByName,
          isPublished: v.isPublished,
          createdAt: v.createdAt.toISOString(),
        };
      }
    }

    const featuredProducts = await this.prisma.product.count({
      where: { isActive: true, isHomePage: true },
    });

    const now = new Date();
    const scheduledCount = [
      ...draft.heroBanners,
      ...draft.secondaryBanners,
      ...draft.sections.filter((s) => s.type === 'PROMO_BANNER'),
    ].filter((x) => (x.startsAt && new Date(x.startsAt) > now) || (x.endsAt && new Date(x.endsAt) > now)).length;

    return {
      settings: {
        hasUnpublishedChanges: settings?.hasUnpublishedChanges ?? false,
        publishedVersionId: settings?.publishedVersionId ?? null,
        updatedAt: settings?.updatedAt.toISOString() ?? new Date().toISOString(),
      },
      stats: {
        activeHeroBanners: draft.heroBanners.filter((b) => b.isActive).length,
        activeSecondaryBanners: draft.secondaryBanners.filter((b) => b.isActive).length,
        visibleCategories: draft.categories.filter((c) => c.isVisible).length,
        activeProductSections: draft.sections.filter((s) => s.type === 'PRODUCT_SECTION' && s.isVisible).length,
        featuredProducts,
        scheduledPromotions: scheduledCount,
        unpublishedChanges: settings?.hasUnpublishedChanges ?? false,
      },
      draft,
      publishedVersion,
    };
  }

  async updateDraftSettings(
    partial: Partial<StorefrontSnapshotDto>,
    userId?: string,
  ): Promise<StorefrontSnapshotDto> {
    const current = await this.getDraftSnapshot();
    const normalizeAndValidateBanners = (list: CmsBannerItemDto[] | undefined, isHero: boolean) => {
      if (!list) return undefined;
      const cleaned = list
        .slice(0, isHero ? 4 : 3)
        .map((b, i) => ({
          ...b,
          internalName: (b.internalName || b.title || '').trim(),
          title: (b.internalName || b.title || '').trim() || `Banner ${i + 1}`,
          mode: 'full_image' as const,
          link: validateBannerDestination(b.link),
          sortOrder: isHero ? i : b.sortOrder,
        }));
      return cleaned;
    };
    const nextHero = normalizeAndValidateBanners(partial.heroBanners, true);
    const nextSecondary = normalizeAndValidateBanners(partial.secondaryBanners, false);

    const next: StorefrontSnapshotDto = {
      header: partial.header ? { ...current.header, ...partial.header } : current.header,
      carousel: partial.carousel ? { ...current.carousel, ...partial.carousel } : current.carousel,
      categoriesConfig: partial.categoriesConfig
        ? { ...current.categoriesConfig, ...partial.categoriesConfig }
        : current.categoriesConfig,
      heroBanners: nextHero ?? current.heroBanners,
      secondaryBanners: nextSecondary ?? current.secondaryBanners,
      categories: partial.categories ?? current.categories,
      sections: partial.sections ?? current.sections,
      footer: partial.footer ? { ...current.footer, ...partial.footer } : current.footer,
    };
    await this.saveDraftSnapshot(next, userId);
    return next;
  }

  async addSection(body: Partial<CmsSectionDto>, userId?: string): Promise<CmsSectionDto> {
    if (!body.title?.trim()) throw new BadRequestException('Section title is required');
    const draft = await this.getDraftSnapshot();
    const id = `sec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const maxOrder = draft.sections.reduce((m, s) => Math.max(m, s.displayOrder), -1);

    const section: CmsSectionDto = {
      id,
      internalName: body.internalName?.trim() || body.title.trim(),
      title: body.title.trim(),
      subtitle: body.subtitle ?? null,
      type: body.type || 'PRODUCT_SECTION',
      selectionType: body.selectionType ?? (body.type === 'PROMO_BANNER' ? null : 'MANUAL'),
      categoryId: body.categoryId ?? null,
      subCategory: body.subCategory ?? null,
      brand: body.brand ?? null,
      maxPricePaise: body.maxPricePaise ?? null,
      itemCount: body.itemCount ?? 12,
      seeAllText: body.seeAllText ?? 'See All',
      seeAllLink: body.seeAllLink ?? '/category/all',
      bgColor: body.bgColor ?? (body.type === 'PROMO_BANNER' ? '#006B39' : null),
      textColor: body.textColor ?? (body.type === 'PROMO_BANNER' ? '#FFFFFF' : null),
      buttonText: body.buttonText ?? null,
      buttonLink: body.buttonLink ?? null,
      couponCode: body.couponCode ?? null,
      couponId: body.couponId ?? null,
      bannerImage: body.bannerImage ?? null,
      bannerMobileImage: body.bannerMobileImage ?? null,
      displayOrder: body.displayOrder ?? maxOrder + 1,
      isVisible: body.isVisible ?? true,
      isSystem: false,
      startsAt: body.startsAt ?? null,
      endsAt: body.endsAt ?? null,
      productIds: body.productIds ?? [],
      metadata: body.metadata ?? null,
    };

    draft.sections = [...draft.sections, section].sort((a, b) => a.displayOrder - b.displayOrder);
    await this.saveDraftSnapshot(draft, userId);
    return section;
  }

  async updateSection(
    id: string,
    body: Partial<CmsSectionDto>,
    userId?: string,
  ): Promise<CmsSectionDto> {
    const draft = await this.getDraftSnapshot();
    const idx = draft.sections.findIndex((s) => s.id === id);
    if (idx === -1) throw new NotFoundException('Section not found');

    const updated: CmsSectionDto = {
      ...draft.sections[idx],
      ...body,
      id: draft.sections[idx].id,
      isSystem: draft.sections[idx].isSystem,
    };
    draft.sections[idx] = updated;
    await this.saveDraftSnapshot(draft, userId);
    return updated;
  }

  async deleteSection(id: string, userId?: string): Promise<void> {
    const draft = await this.getDraftSnapshot();
    const target = draft.sections.find((s) => s.id === id);
    if (!target) throw new NotFoundException('Section not found');
    if (target.isSystem) {
      throw new BadRequestException('System sections cannot be deleted; hide them instead');
    }
    draft.sections = draft.sections
      .filter((s) => s.id !== id)
      .map((s, i) => ({ ...s, displayOrder: i }));
    await this.saveDraftSnapshot(draft, userId);
  }

  async reorderSections(orderedIds: string[], userId?: string): Promise<CmsSectionDto[]> {
    const draft = await this.getDraftSnapshot();
    const byId = new Map(draft.sections.map((s) => [s.id, s]));
    const reordered: CmsSectionDto[] = [];
    orderedIds.forEach((id) => {
      const sec = byId.get(id);
      if (sec) {
        reordered.push({ ...sec, displayOrder: reordered.length });
        byId.delete(id);
      }
    });
    for (const remaining of byId.values()) {
      reordered.push({ ...remaining, displayOrder: reordered.length });
    }
    draft.sections = reordered;
    await this.saveDraftSnapshot(draft, userId);
    return reordered;
  }

  async previewDraft(override?: Partial<StorefrontSnapshotDto>): Promise<StorefrontHomePayload> {
    const draft = await this.getDraftSnapshot();
    const merged: StorefrontSnapshotDto = override
      ? {
          header: override.header ? { ...draft.header, ...override.header } : draft.header,
          carousel: override.carousel ? { ...draft.carousel, ...override.carousel } : draft.carousel,
          categoriesConfig: override.categoriesConfig
            ? { ...draft.categoriesConfig, ...override.categoriesConfig }
            : draft.categoriesConfig,
          heroBanners: override.heroBanners ?? draft.heroBanners,
          secondaryBanners: override.secondaryBanners ?? draft.secondaryBanners,
          categories: override.categories ?? draft.categories,
          sections: override.sections ?? draft.sections,
          footer: override.footer ? { ...draft.footer, ...override.footer } : draft.footer,
        }
      : draft;

    return this.hydrateSnapshot(merged, true);
  }

  private async commitSnapshotTransaction(
    snapshot: StorefrontSnapshotDto,
    meta: { label?: string; publishedById?: string | null; publishedByName?: string | null; keepExistingDraft?: boolean },
  ) {
    return this.prisma.$transaction(async (tx) => {
      // 1. Validate coupon, banner, category, and product references
      const [validCoupons, existingBanners, existingCatsRows, existingProdRows] = await Promise.all([
        tx.coupon.findMany({ select: { id: true, code: true } }),
        tx.banner.findMany({ select: { id: true } }),
        tx.category.findMany({ select: { id: true } }),
        tx.product.findMany({ select: { id: true } }),
      ]);
      const validCouponIds = new Set(validCoupons.map((c) => c.id));
      const couponByCode = new Map(validCoupons.map((c) => [c.code.toUpperCase(), c.id]));
      const existingBannerIds = new Set(existingBanners.map((b) => b.id));
      const existingCats = new Set(existingCatsRows.map((c) => c.id));
      const existingProdIds = new Set(existingProdRows.map((p) => p.id));

      // 2. Sync Banner + BannerPlacement for hero (max 4) & secondary (3 slots)
      const allCmsBanners = [
        ...snapshot.heroBanners.slice(0, 4).map((b, i) => ({
          ...b,
          slot: 'HERO_CAROUSEL' as BannerPlacementType,
          sortOrder: i,
        })),
        ...snapshot.secondaryBanners.slice(0, 3).map((b, i) => {
          const secSlot: BannerPlacementType =
            b.slot === 'SECONDARY_LEFT' ||
            b.slot === 'SECONDARY_RIGHT' ||
            b.slot === 'SECONDARY_MIDDLE'
              ? (b.slot as BannerPlacementType)
              : b.slot === 'SECONDARY_CENTER'
                ? 'SECONDARY_MIDDLE'
                : (['SECONDARY_LEFT', 'SECONDARY_MIDDLE', 'SECONDARY_RIGHT'][i] as BannerPlacementType);
          return {
            ...b,
            slot: secSlot,
            sortOrder: 900001 + i,
          };
        }),
      ];
      const keepIds: string[] = [];
      const newBannerRows: Prisma.BannerCreateManyInput[] = [];
      const newPlacementRows: Prisma.BannerPlacementCreateManyInput[] = [];

      for (const b of allCmsBanners) {
        const targetId = b.id || `banner-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        keepIds.push(targetId);
        const safeName = (b.internalName || b.title || 'Banner').trim();
        const data = {
          title: safeName,
          internalName: safeName,
          image: b.image || '',
          mobileImage: b.mobileImage ?? null,
          link: validateBannerDestination(b.link),
          redirectType: b.redirectType ?? null,
          redirectTargetId: b.redirectTargetId ?? null,
          placement: b.slot,
          mode: 'full_image',
          badgeText: b.badgeText ?? null,
          subtitle: b.subtitle ?? null,
          description: b.description ?? null,
          ctaText: b.ctaText ?? null,
          bgColor: b.bgColor ?? null,
          textColor: b.textColor ?? null,
          buttonColor: b.buttonColor ?? null,
          altText: b.altText ?? safeName,
          startsAt: b.startsAt ? new Date(b.startsAt) : null,
          endsAt: b.endsAt ? new Date(b.endsAt) : null,
          isActive: Boolean(b.isActive && b.image?.trim()),
          sortOrder: b.sortOrder,
        };
        if (existingBannerIds.has(targetId)) {
          await tx.banner.update({ where: { id: targetId }, data });
          await tx.bannerPlacement.upsert({
            where: { bannerId: targetId },
            update: { slot: b.slot, sortOrder: b.sortOrder },
            create: { bannerId: targetId, slot: b.slot, sortOrder: b.sortOrder },
          });
        } else {
          newBannerRows.push({ id: targetId, ...data });
          newPlacementRows.push({ bannerId: targetId, slot: b.slot, sortOrder: b.sortOrder });
        }
      }
      if (newBannerRows.length > 0) {
        await tx.banner.createMany({ data: newBannerRows });
        await tx.bannerPlacement.createMany({ data: newPlacementRows, skipDuplicates: true });
      }
      // Deactivate removed banners instead of deleting image files referenced by older versions!
      await tx.banner.updateMany({
        where: {
          id: { notIn: keepIds },
          placement: {
            in: ['HERO_MAIN', 'HERO_CAROUSEL', 'SECONDARY_LEFT', 'SECONDARY_CENTER', 'SECONDARY_MIDDLE', 'SECONDARY_RIGHT'],
          },
        },
        data: { isActive: false },
      });

      // 3. Sync HomepageCategory (only for categories that still exist!)
      await tx.homepageCategory.deleteMany({});
      const catRows: Prisma.HomepageCategoryCreateManyInput[] = [];
      for (let i = 0; i < snapshot.categories.length; i++) {
        const c = snapshot.categories[i];
        if (!existingCats.has(c.categoryId)) continue;
        catRows.push({
          categoryId: c.categoryId,
          displayName: c.displayName ?? null,
          bgColor: c.bgColor || '#EFFAF3',
          isVisible: c.isVisible,
          sortOrder: i,
        });
      }
      if (catRows.length > 0) {
        await tx.homepageCategory.createMany({ data: catRows });
      }

      // 4. Sync HomepageSection + HomepageSectionProduct
      await tx.homepageSection.deleteMany({});
      const sectionRows: Prisma.HomepageSectionCreateManyInput[] = [];
      const sectionProductRows: Prisma.HomepageSectionProductCreateManyInput[] = [];
      for (let i = 0; i < snapshot.sections.length; i++) {
        const s = snapshot.sections[i];
        const resolvedCouponId =
          s.couponId && validCouponIds.has(s.couponId)
            ? s.couponId
            : s.couponCode
              ? couponByCode.get(s.couponCode.toUpperCase()) ?? null
              : null;
        sectionRows.push({
          id: s.id,
          internalName: s.internalName,
          title: s.title,
          subtitle: s.subtitle ?? null,
          type: s.type as HomepageSectionType,
          selectionType: (s.selectionType as ProductSelectionType) ?? null,
          categoryId: s.categoryId ?? null,
          subCategory: s.subCategory ?? null,
          brand: s.brand ?? null,
          maxPricePaise: s.maxPricePaise ?? null,
          itemCount: s.itemCount || 12,
          seeAllText: s.seeAllText ?? null,
          seeAllLink: s.seeAllLink ?? null,
          bgColor: s.bgColor ?? null,
          textColor: s.textColor ?? null,
          buttonText: s.buttonText ?? null,
          buttonLink: s.buttonLink ?? null,
          couponCode: s.couponCode ?? null,
          couponId: resolvedCouponId,
          bannerImage: s.bannerImage ?? null,
          bannerMobileImage: s.bannerMobileImage ?? null,
          displayOrder: i,
          isVisible: s.isVisible,
          isSystem: s.isSystem,
          startsAt: s.startsAt ? new Date(s.startsAt) : null,
          endsAt: s.endsAt ? new Date(s.endsAt) : null,
          metadata: (s.metadata as Prisma.InputJsonValue) ?? undefined,
        });
        if (s.productIds?.length) {
          const validPids = s.productIds.filter((pid) => existingProdIds.has(pid));
          validPids.forEach((pid, idx) => {
            sectionProductRows.push({ sectionId: s.id, productId: pid, sortOrder: idx });
          });
        }
      }
      if (sectionRows.length > 0) {
        await tx.homepageSection.createMany({ data: sectionRows });
      }
      if (sectionProductRows.length > 0) {
        await tx.homepageSectionProduct.createMany({ data: sectionProductRows, skipDuplicates: true });
      }

      // 5. Sync FooterSettings
      await tx.footerSettings.upsert({
        where: { key: 'default' },
        update: {
          logoUrl: snapshot.footer.logoUrl ?? null,
          brandName: snapshot.footer.brandName,
          description: snapshot.footer.description,
          contactEmail: snapshot.footer.contactEmail ?? null,
          contactPhone: snapshot.footer.contactPhone ?? null,
          socialLinks: snapshot.footer.socialLinks as unknown as Prisma.InputJsonValue,
          appLinks: snapshot.footer.appLinks as unknown as Prisma.InputJsonValue,
          paymentBadges: snapshot.footer.paymentBadges as unknown as Prisma.InputJsonValue,
          usefulLinks: snapshot.footer.usefulLinks as unknown as Prisma.InputJsonValue,
          popularCategories: snapshot.footer.popularCategories as unknown as Prisma.InputJsonValue,
          supportLinks: snapshot.footer.supportLinks as unknown as Prisma.InputJsonValue,
          copyrightText: snapshot.footer.copyrightText,
          legalText: snapshot.footer.legalText ?? null,
        },
        create: {
          key: 'default',
          logoUrl: snapshot.footer.logoUrl ?? null,
          brandName: snapshot.footer.brandName,
          description: snapshot.footer.description,
          contactEmail: snapshot.footer.contactEmail ?? null,
          contactPhone: snapshot.footer.contactPhone ?? null,
          socialLinks: snapshot.footer.socialLinks as unknown as Prisma.InputJsonValue,
          appLinks: snapshot.footer.appLinks as unknown as Prisma.InputJsonValue,
          paymentBadges: snapshot.footer.paymentBadges as unknown as Prisma.InputJsonValue,
          usefulLinks: snapshot.footer.usefulLinks as unknown as Prisma.InputJsonValue,
          popularCategories: snapshot.footer.popularCategories as unknown as Prisma.InputJsonValue,
          supportLinks: snapshot.footer.supportLinks as unknown as Prisma.InputJsonValue,
          copyrightText: snapshot.footer.copyrightText,
          legalText: snapshot.footer.legalText ?? null,
        },
      });

      // 6. Create immutable HomepageVersion record
      const lastVersion = await tx.homepageVersion.findFirst({ orderBy: { versionNumber: 'desc' } });
      const nextNum = (lastVersion?.versionNumber ?? 0) + 1;
      const version = await tx.homepageVersion.create({
        data: {
          versionNumber: nextNum,
          label: meta.label || `Version ${nextNum}`,
          snapshot: snapshot as unknown as Prisma.InputJsonValue,
          publishedById: meta.publishedById ?? null,
          publishedByName: meta.publishedByName ?? 'Admin',
          isPublished: true,
        },
      });

      // 7. Upsert HomepageSettings
      await tx.homepageSettings.upsert({
        where: { key: 'default' },
        update: {
          headerConfig: snapshot.header as unknown as Prisma.InputJsonValue,
          carouselConfig: snapshot.carousel as unknown as Prisma.InputJsonValue,
          categoriesConfig: snapshot.categoriesConfig as unknown as Prisma.InputJsonValue,
          draftConfig: meta.keepExistingDraft
            ? undefined
            : (snapshot as unknown as Prisma.InputJsonValue),
          publishedVersionId: version.id,
          hasUnpublishedChanges: false,
          updatedById: meta.publishedById ?? null,
        },
        create: {
          key: 'default',
          headerConfig: snapshot.header as unknown as Prisma.InputJsonValue,
          carouselConfig: snapshot.carousel as unknown as Prisma.InputJsonValue,
          categoriesConfig: snapshot.categoriesConfig as unknown as Prisma.InputJsonValue,
          draftConfig: snapshot as unknown as Prisma.InputJsonValue,
          publishedVersionId: version.id,
          hasUnpublishedChanges: false,
          updatedById: meta.publishedById ?? null,
        },
      });

      return version;
    }, { maxWait: 10000, timeout: 30000 });
  }

  async publish(opts: { label?: string; userId?: string; userName?: string }) {
    const draft = await this.getDraftSnapshot();
    const version = await this.commitSnapshotTransaction(draft, {
      label: opts.label,
      publishedById: opts.userId ?? null,
      publishedByName: opts.userName ?? 'Admin',
    });
    return {
      version: {
        id: version.id,
        versionNumber: version.versionNumber,
        label: version.label,
        publishedByName: version.publishedByName,
        isPublished: version.isPublished,
        createdAt: version.createdAt.toISOString(),
      },
      snapshot: draft,
    };
  }

  async listVersions(): Promise<HomepageVersionSummaryDto[]> {
    await this.ensureInitialized();
    const versions = await this.prisma.homepageVersion.findMany({
      orderBy: { versionNumber: 'desc' },
      take: 30,
    });
    return versions.map((v) => ({
      id: v.id,
      versionNumber: v.versionNumber,
      label: v.label,
      publishedByName: v.publishedByName,
      isPublished: v.isPublished,
      createdAt: v.createdAt.toISOString(),
    }));
  }

  async restoreVersion(id: string, opts: { userId?: string; userName?: string }) {
    const target = await this.prisma.homepageVersion.findUnique({ where: { id } });
    if (!target) throw new NotFoundException('Homepage version not found');
    const snapshot = target.snapshot as unknown as StorefrontSnapshotDto;
    const restored = await this.commitSnapshotTransaction(snapshot, {
      label: `Restored from v${target.versionNumber}`,
      publishedById: opts.userId ?? null,
      publishedByName: opts.userName ?? 'Admin',
    });
    return {
      version: {
        id: restored.id,
        versionNumber: restored.versionNumber,
        label: restored.label,
        publishedByName: restored.publishedByName,
        isPublished: restored.isPublished,
        createdAt: restored.createdAt.toISOString(),
      },
      snapshot,
    };
  }
}
