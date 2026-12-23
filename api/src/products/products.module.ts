import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as multer from 'multer';
import { USER_ROLES } from '../shared/constants';
import { Prisma, rupeesToPaise, type Category } from '../shared/database';
import { PrismaService } from '../prisma/prisma.module';
import { StorageService, imageFileFilter } from '../storage/storage.module';
import { CurrentUser, Public, Roles, type AuthenticatedUser } from '../common/decorators/auth.decorators';
import { serializeCategory, serializeProduct, serializeReview } from '../common/serializers';

function parseJsonField<T>(val: unknown, fallback: T): T {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val !== 'string') return val as T;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  private async validateSubCategory(categoryId: string, subCategoryId: string | null) {
    if (!subCategoryId) return null;
    const sub = await this.prisma.category.findUnique({ where: { id: subCategoryId } });
    if (!sub) throw new BadRequestException('Selected subcategory does not exist');
    if (sub.parentCategoryId !== categoryId) {
      throw new BadRequestException('Selected subcategory does not belong to the chosen parent category');
    }
    return sub;
  }

  async list(
    query: {
      subCategory?: string;
      subCategoryId?: string;
      category?: string;
      search?: string;
      brand?: string;
      sort?: string;
      page?: string;
      limit?: string;
      minPrice?: string;
      maxPrice?: string;
      pricePreset?: string;
      minDiscount?: string;
      rating?: string;
      inStock?: string;
      isHomePage?: string;
      includeInactive?: string;
    },
    isAdmin = false,
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
    const where: Prisma.ProductWhereInput = {};

    // Public API callers can NEVER expose inactive or draft products
    if (!(isAdmin && query.includeInactive === 'true')) {
      where.isActive = true;
      where.status = 'PUBLISHED';
      where.category = { isActive: true, isArchived: false };
    }

    let selectedCategory: Category | null = null;
    let selectedSubCategory: Category | null = null;
    let childCategoryIds: string[] = [];

    if (query.category && query.category !== 'all') {
      selectedCategory = await this.prisma.category.findUnique({ where: { id: query.category } });
      if (selectedCategory) {
        const children = await this.prisma.category.findMany({
          where: {
            parentCategoryId: selectedCategory.id,
            ...(isAdmin && query.includeInactive === 'true'
              ? {}
              : { isActive: true, isArchived: false }),
          },
          select: { id: true },
        });
        childCategoryIds = children.map((c) => c.id);
      }
    }

    if (query.subCategoryId) {
      if (selectedCategory) {
        selectedSubCategory = await this.validateSubCategory(selectedCategory.id, query.subCategoryId);
      } else {
        selectedSubCategory = await this.prisma.category.findUnique({
          where: { id: query.subCategoryId },
        });
        if (!selectedSubCategory) {
          throw new BadRequestException('Selected subcategory does not exist');
        }
      }
    }

    const andClauses: Prisma.ProductWhereInput[] = [];
    if (selectedSubCategory) {
      // Specific subcategory selected: ONLY products assigned to this subcategory
      andClauses.push({
        OR: [
          { subCategoryId: selectedSubCategory.id },
          { categoryId: selectedSubCategory.id },
        ],
      });
    } else if (query.subCategory) {
      andClauses.push({ subCategory: query.subCategory });
    } else if (query.category && query.category !== 'all') {
      // Parent "All" selected: products directly in parent OR in its active child subcategories ONLY
      const allAllowedCatIds = [query.category, ...childCategoryIds];
      andClauses.push({
        OR: [
          { categoryId: { in: allAllowedCatIds } },
          ...(childCategoryIds.length ? [{ subCategoryId: { in: childCategoryIds } }] : []),
        ],
      });
    }
    if (query.brand?.trim()) {
      where.brand = { contains: query.brand.trim(), mode: 'insensitive' };
    }
    if (query.isHomePage === 'true') {
      where.isHomePage = true;
    }
    if (query.inStock === 'true') {
      where.stock = { gt: 0 };
    }
    if (query.rating) {
      where.ratingAvg = { gte: Number(query.rating) };
    }

    // Strict price preset boundaries (under50 excludes 50; under150 excludes 150; above150 includes 150)
    const priceFilter: Prisma.IntFilter = {};
    if (query.pricePreset === 'under50') {
      priceFilter.lt = 5000;
    } else if (query.pricePreset === 'under150') {
      priceFilter.lt = 15000;
    } else if (query.pricePreset === 'above150') {
      priceFilter.gte = 15000;
    } else {
      if (query.minPrice) priceFilter.gte = rupeesToPaise(Number(query.minPrice));
      if (query.maxPrice) priceFilter.lte = rupeesToPaise(Number(query.maxPrice));
    }
    if (Object.keys(priceFilter).length > 0) {
      where.pricePaise = priceFilter;
    }

    if (query.minDiscount && Number(query.minDiscount) > 0) {
      where.discountPercent = { gte: Number(query.minDiscount) };
    }

    if (query.search?.trim()) {
      const q = query.search.trim();
      const qLower = q.toLowerCase();
      andClauses.push({
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { shortDescription: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { brand: { contains: q, mode: 'insensitive' } },
          { sku: { contains: q, mode: 'insensitive' } },
          { subCategory: { contains: q, mode: 'insensitive' } },
          { tags: { has: qLower } },
        ],
      });
    }
    if (andClauses.length > 0) {
      where.AND = andClauses;
    }

    let orderBy: Prisma.ProductOrderByWithRelationInput[] = [{ soldCount: 'desc' }, { id: 'asc' }];
    const s = query.sort;
    if (s === 'price_asc' || s === 'price-asc') orderBy = [{ pricePaise: 'asc' }, { id: 'asc' }];
    else if (s === 'price_desc' || s === 'price-desc') orderBy = [{ pricePaise: 'desc' }, { id: 'asc' }];
    else if (s === 'rating') orderBy = [{ ratingAvg: 'desc' }, { id: 'asc' }];
    else if (s === 'popularity') orderBy = [{ soldCount: 'desc' }, { id: 'asc' }];
    else if (s === 'discount') orderBy = [{ discountPercent: 'desc' }, { id: 'asc' }];
    else if (s === 'relevance') orderBy = [{ displayOrder: 'asc' }, { soldCount: 'desc' }, { id: 'asc' }];
    else orderBy = [{ displayOrder: 'asc' }, { createdAt: 'desc' }, { id: 'asc' }];

    const [products, total, availableSubCategories] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          category: true,
          subCategoryRef: true,
          images: { orderBy: { sortOrder: 'asc' } },
          variants: { orderBy: { sortOrder: 'asc' } },
        },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.product.count({ where }),
      query.category && query.category !== 'all'
        ? this.prisma.category.findMany({
            where: { parentCategoryId: query.category, isActive: true, isArchived: false },
            include: {
              _count: {
                select: {
                  products: { where: { isActive: true } },
                  subCategoryProducts: { where: { isActive: true } },
                },
              },
            },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          })
        : Promise.resolve([]),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      products: products.map(serializeProduct),
      subCategories: availableSubCategories.map((c) => c.name),
      availableSubCategories: availableSubCategories.map(serializeCategory),
      selectedCategory: selectedCategory ? serializeCategory(selectedCategory) : null,
      selectedSubCategory: selectedSubCategory ? serializeCategory(selectedSubCategory) : null,
      totalPages,
      currentPage: page,
      pageSize: limit,
      hasMore: page < totalPages,
      total,
    };
  }

  async autocomplete(query?: string) {
    if (!query?.trim()) return [];
    const q = query.trim();
    const qLower = q.toLowerCase();
    const products = await this.prisma.product.findMany({
      where: {
        isActive: true,
        status: 'PUBLISHED',
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { brand: { contains: q, mode: 'insensitive' } },
          { sku: { contains: q, mode: 'insensitive' } },
          { subCategory: { contains: q, mode: 'insensitive' } },
          { tags: { has: qLower } },
        ],
      },
      include: {
        category: true,
        images: { orderBy: { sortOrder: 'asc' } },
        variants: { orderBy: { sortOrder: 'asc' } },
      },
      take: 6,
    });
    return products.map(serializeProduct);
  }

  async getById(id: string, isAdmin = false) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        subCategoryRef: true,
        images: { orderBy: { sortOrder: 'asc' } },
        variants: { orderBy: { sortOrder: 'asc' } },
        highlightItems: { orderBy: { sortOrder: 'asc' } },
        specifications: { orderBy: { sortOrder: 'asc' } },
        productOffers: { orderBy: { sortOrder: 'asc' } },
        relatedFrom: { orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!product) throw new NotFoundException('Product not found');
    if (!isAdmin && (!product.isActive || product.status === 'DRAFT')) {
      throw new NotFoundException('Product not found');
    }

    const now = new Date();
    const visibleOffers = isAdmin
      ? product.productOffers
      : product.productOffers.filter(
          (o) =>
            o.isActive &&
            (!o.startsAt || o.startsAt <= now) &&
            (!o.endsAt || o.endsAt >= now),
        );

    const reviews = await this.prisma.review.findMany({
      where: isAdmin ? { productId: id } : { productId: id, isApproved: true },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return {
      product: serializeProduct({ ...product, productOffers: visibleOffers }),
      reviews: reviews.map(serializeReview),
    };
  }

  async getRelated(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        relatedFrom: { orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!product) throw new NotFoundException('Product not found');

    const includeSpec = {
      category: true,
      subCategoryRef: true,
      images: { orderBy: { sortOrder: 'asc' as const } },
      variants: { orderBy: { sortOrder: 'asc' as const } },
    };

    const pickedIds: string[] = [];
    const result: Array<Awaited<ReturnType<typeof this.prisma.product.findFirst>>> = [];

    if (product.relatedFrom.length > 0) {
      const manualIds = product.relatedFrom
        .map((r) => r.relatedProductId)
        .filter((rid) => rid !== product.id);
      if (manualIds.length > 0) {
        const manualProducts = await this.prisma.product.findMany({
          where: { id: { in: manualIds }, isActive: true, status: 'PUBLISHED' },
          include: includeSpec,
        });
        const byId = new Map(manualProducts.map((p) => [p.id, p]));
        for (const mid of manualIds) {
          const found = byId.get(mid);
          if (found) {
            result.push(found);
            pickedIds.push(found.id);
          }
        }
      }
    }

    if (product.autoRecommendations && result.length < 10) {
      const needed = 10 - result.length;
      const excludeIds = [product.id, ...pickedIds];

      if (product.subCategoryId) {
        const sameSub = await this.prisma.product.findMany({
          where: {
            id: { notIn: excludeIds },
            subCategoryId: product.subCategoryId,
            isActive: true,
            status: 'PUBLISHED',
          },
          include: includeSpec,
          orderBy: { soldCount: 'desc' },
          take: needed,
        });
        for (const p of sameSub) {
          result.push(p);
          excludeIds.push(p.id);
        }
      }

      if (result.length < 10) {
        const sameCat = await this.prisma.product.findMany({
          where: {
            id: { notIn: excludeIds },
            categoryId: product.categoryId,
            isActive: true,
            status: 'PUBLISHED',
          },
          include: includeSpec,
          orderBy: { soldCount: 'desc' },
          take: 10 - result.length,
        });
        for (const p of sameCat) {
          result.push(p);
        }
      }
    }

    return result
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
      .map(serializeProduct);
  }

  async create(body: Record<string, unknown>, files?: Express.Multer.File[]) {
    const name = String(body.name || '').trim();
    const description = String(body.description || '').trim();
    const categoryId = String(body.category || body.categoryId || '').trim();
    const subCategoryId = body.subCategoryId ? String(body.subCategoryId).trim() || null : null;
    const validatedSub = await this.validateSubCategory(categoryId, subCategoryId);
    const price = Number(body.price);
    const mrp = Number(body.mrp ?? body.price);

    if (!name || !categoryId || Number.isNaN(price) || price <= 0) {
      throw new BadRequestException('name, categoryId, and positive price are required');
    }

    const uploadedUrls: string[] = [];
    if (files && files.length > 0) {
      for (const f of files) {
        uploadedUrls.push(await this.storageService.saveImage(f));
      }
    } else if (body.images) {
      const parsed = parseJsonField<string[]>(body.images, []);
      uploadedUrls.push(...parsed);
    }

    type VariantInput = {
      id?: string;
      sku?: string | null;
      packSize: string;
      unit?: string | null;
      price: number;
      mrp?: number;
      stock: number;
      image?: string | null;
      isAvailable?: boolean;
      isDefault?: boolean;
    };
    type HighlightInput = { icon?: string; label: string; value: string };
    type SpecInput = { label: string; value: string };
    type OfferInput = {
      couponId?: string | null;
      title: string;
      description?: string | null;
      couponCode?: string | null;
      discountType?: 'PERCENTAGE' | 'FIXED' | null;
      discountValue?: number | null;
      minOrderValue?: number | null;
      startsAt?: string | null;
      endsAt?: string | null;
      isActive?: boolean;
    };

    const parsedVariants = parseJsonField<VariantInput[]>(body.variants, [])
      .filter((v) => v && String(v.packSize || '').trim() && Number(v.price) > 0);
    const parsedHighlights = parseJsonField<HighlightInput[]>(body.highlightItems, [])
      .filter((h) => h && h.label?.trim() && h.value?.trim());
    const parsedSpecs = parseJsonField<SpecInput[]>(body.specifications, [])
      .filter((s) => s && s.label?.trim() && s.value?.trim());
    const parsedOffers = parseJsonField<OfferInput[]>(body.productOffers, [])
      .filter((o) => o && o.title?.trim());
    const parsedRelatedIds = parseJsonField<string[]>(body.relatedProductIds, [])
      .filter((rid) => typeof rid === 'string' && rid.trim());

    const defaultVar =
      parsedVariants.find((v) => v.isDefault) ?? parsedVariants[0] ?? null;

    const pricePaise = defaultVar ? rupeesToPaise(Number(defaultVar.price)) : rupeesToPaise(price);
    const mrpPaise = defaultVar
      ? rupeesToPaise(Math.max(Number(defaultVar.price), Number(defaultVar.mrp ?? defaultVar.price)))
      : rupeesToPaise(Math.max(price, mrp));
    const discountPercent =
      mrpPaise > pricePaise ? Math.round(((mrpPaise - pricePaise) / mrpPaise) * 100) : 0;
    const totalStock =
      parsedVariants.length > 0
        ? parsedVariants.reduce((sum, v) => sum + Math.max(0, Math.floor(Number(v.stock || 0))), 0)
        : Math.max(0, Number(body.stock ?? 0));

    const status = String(body.status || 'PUBLISHED').toUpperCase() === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';
    const autoRecommendations =
      body.autoRecommendations === undefined ? true : String(body.autoRecommendations) === 'true';

    const legacyHighlights =
      parsedHighlights.length > 0
        ? parsedHighlights.map((h) => ({ label: h.label.trim(), value: h.value.trim() }))
        : parseJsonField<Array<{ label: string; value: string }>>(body.highlights, []);
    const legacyInfo =
      parsedSpecs.length > 0
        ? parsedSpecs.map((s) => ({ label: s.label.trim(), value: s.value.trim() }))
        : parseJsonField<Array<{ label: string; value: string }>>(body.information, []);

    const variantRows =
      parsedVariants.length > 0
        ? parsedVariants.map((v, idx) => {
            const vPrice = rupeesToPaise(Number(v.price));
            const vMrp = rupeesToPaise(Math.max(Number(v.price), Number(v.mrp ?? v.price)));
            const vStock = Math.max(0, Math.floor(Number(v.stock || 0)));
            return {
              sku: v.sku ? String(v.sku).trim() : null,
              packSize: String(v.packSize).trim(),
              unit: v.unit ? String(v.unit).trim() : null,
              pricePaise: vPrice,
              mrpPaise: vMrp,
              discountPercent: vMrp > vPrice ? Math.round(((vMrp - vPrice) / vMrp) * 100) : 0,
              stock: vStock,
              image: v.image || null,
              isAvailable: v.isAvailable !== false && vStock >= 0,
              isDefault: defaultVar ? v === defaultVar : idx === 0,
              sortOrder: idx,
            };
          })
        : [
            {
              sku: body.sku ? String(body.sku) : null,
              packSize:
                (body.packSize ? String(body.packSize).trim() : '') ||
                [body.weight, body.unit].filter(Boolean).join(' ').trim() ||
                '1 Unit',
              unit: body.unit ? String(body.unit) : null,
              pricePaise,
              mrpPaise,
              discountPercent,
              stock: totalStock,
              image: uploadedUrls[0] || null,
              isAvailable: totalStock > 0,
              isDefault: true,
              sortOrder: 0,
            },
          ];

    const created = await this.prisma.product.create({
      data: {
        name,
        shortDescription: body.shortDescription ? String(body.shortDescription).trim() : null,
        description: description || name,
        status,
        autoRecommendations,
        categoryId,
        subCategoryId,
        subCategory: validatedSub?.name ?? (body.subCategory ? String(body.subCategory) : null),
        pricePaise,
        mrpPaise,
        discountPercent,
        stock: totalStock,
        lowStockThreshold: Number(body.lowStockThreshold ?? 5),
        maxPurchaseQty: body.maxPurchaseQty ? Number(body.maxPurchaseQty) : null,
        displayOrder: body.displayOrder !== undefined ? Number(body.displayOrder) : 0,
        isFeatured: String(body.isFeatured) === 'true',
        isVegetarian:
          body.isVegetarian !== undefined && body.isVegetarian !== ''
            ? String(body.isVegetarian) === 'true'
            : null,
        weight: body.weight ? String(body.weight) : null,
        unit: defaultVar?.unit ?? (body.unit ? String(body.unit) : null),
        tags: parseJsonField<string[]>(body.tags, []),
        highlights: legacyHighlights,
        information: legacyInfo,
        offers: parseJsonField<Array<{ text: string; color: string }>>(body.offers, []),
        easyRefunds: String(body.easyRefunds) === 'true',
        fastDelivery: body.fastDelivery === undefined ? true : String(body.fastDelivery) === 'true',
        isActive: body.isActive === undefined ? true : String(body.isActive) === 'true',
        isHomePage: String(body.isHomePage) === 'true',
        netQuantity: body.netQuantity ? String(body.netQuantity) : null,
        countryOfOrigin: body.countryOfOrigin ? String(body.countryOfOrigin) : null,
        shelfLife: body.shelfLife ? String(body.shelfLife) : null,
        sellerName: body.sellerName ? String(body.sellerName) : null,
        sellerAddress: body.sellerAddress ? String(body.sellerAddress) : null,
        brand: body.brand ? String(body.brand) : null,
        sku: defaultVar?.sku ?? (body.sku ? String(body.sku) : null),
        packSize: defaultVar?.packSize ?? (body.packSize ? String(body.packSize) : null),
        ingredients: body.ingredients ? String(body.ingredients) : null,
        storageInstructions: body.storageInstructions ? String(body.storageInstructions) : null,
        usageInstructions: body.usageInstructions ? String(body.usageInstructions) : null,
        manufacturer: body.manufacturer ? String(body.manufacturer) : null,
        images: uploadedUrls.length
          ? { create: uploadedUrls.map((url, idx) => ({ url, sortOrder: idx })) }
          : undefined,
        variants: { create: variantRows },
        highlightItems: legacyHighlights.length
          ? {
              create: (parsedHighlights.length > 0 ? parsedHighlights : legacyHighlights.map((h) => ({ ...h, icon: 'verified' }))).map(
                (h, idx) => ({
                  icon: h.icon || 'verified',
                  label: h.label.trim(),
                  value: h.value.trim(),
                  sortOrder: idx,
                }),
              ),
            }
          : undefined,
        specifications: legacyInfo.length
          ? {
              create: legacyInfo.map((s, idx) => ({
                label: s.label.trim(),
                value: s.value.trim(),
                sortOrder: idx,
              })),
            }
          : undefined,
        productOffers: parsedOffers.length
          ? {
              create: parsedOffers.map((o, idx) => ({
                couponId: o.couponId || null,
                title: o.title.trim(),
                description: o.description?.trim() || null,
                couponCode: o.couponCode?.trim().toUpperCase() || null,
                discountType: o.discountType || null,
                discountValue: o.discountValue !== undefined && o.discountValue !== null ? Number(o.discountValue) : null,
                minOrderPaise: o.minOrderValue !== undefined && o.minOrderValue !== null ? rupeesToPaise(Number(o.minOrderValue)) : null,
                startsAt: o.startsAt ? new Date(o.startsAt) : null,
                endsAt: o.endsAt ? new Date(o.endsAt) : null,
                isActive: o.isActive !== false,
                sortOrder: idx,
              })),
            }
          : undefined,
        relatedFrom: parsedRelatedIds.length
          ? {
              create: [...new Set(parsedRelatedIds)].map((rid, idx) => ({
                relatedProductId: rid,
                sortOrder: idx,
              })),
            }
          : undefined,
      },
      include: {
        category: true,
        subCategoryRef: true,
        images: { orderBy: { sortOrder: 'asc' } },
        variants: { orderBy: { sortOrder: 'asc' } },
        highlightItems: { orderBy: { sortOrder: 'asc' } },
        specifications: { orderBy: { sortOrder: 'asc' } },
        productOffers: { orderBy: { sortOrder: 'asc' } },
        relatedFrom: { orderBy: { sortOrder: 'asc' } },
      },
    });

    return serializeProduct(created);
  }

  async update(id: string, body: Record<string, unknown>, files?: Express.Multer.File[]) {
    const existing = await this.prisma.product.findUnique({
      where: { id },
      include: { images: true },
    });
    if (!existing) throw new NotFoundException('Product not found');

    let nextImageUrls: string[] | undefined;
    if (body.keepImages !== undefined || (files && files.length > 0)) {
      const kept =
        body.keepImages !== undefined
          ? parseJsonField<string[]>(body.keepImages, [])
          : existing.images.slice().sort((a, b) => a.sortOrder - b.sortOrder).map((i) => i.url);
      const uploaded: string[] = [];
      if (files && files.length > 0) {
        for (const f of files) {
          uploaded.push(await this.storageService.saveImage(f));
        }
      }
      nextImageUrls = [...kept, ...uploaded];
    } else if (body.images !== undefined) {
      nextImageUrls = parseJsonField<string[]>(body.images, []);
    }

    const nextCategoryId =
      body.category !== undefined || body.categoryId !== undefined
        ? String(body.category ?? body.categoryId)
        : existing.categoryId;
    const nextSubCategoryId =
      body.subCategoryId !== undefined
        ? String(body.subCategoryId).trim() || null
        : nextCategoryId !== existing.categoryId
          ? null
          : existing.subCategoryId;
    const validatedSub = await this.validateSubCategory(nextCategoryId, nextSubCategoryId);

    const hasVariantsPayload = body.variants !== undefined;
    type VarPayload = {
      id?: string;
      sku?: string | null;
      packSize: string;
      unit?: string | null;
      price: number;
      mrp?: number;
      stock: number;
      image?: string | null;
      isAvailable?: boolean;
      isDefault?: boolean;
    };
    const parsedVars = hasVariantsPayload
      ? parseJsonField<VarPayload[]>(body.variants, []).filter(
          (v) => v && String(v.packSize || '').trim() && Number(v.price) > 0,
        )
      : [];
    const defaultVar =
      parsedVars.length > 0 ? (parsedVars.find((v) => v.isDefault) ?? parsedVars[0]) : null;

    const pricePaise = defaultVar
      ? rupeesToPaise(Number(defaultVar.price))
      : body.price !== undefined
        ? rupeesToPaise(Number(body.price))
        : existing.pricePaise;
    const mrpPaise = defaultVar
      ? rupeesToPaise(Math.max(Number(defaultVar.price), Number(defaultVar.mrp ?? defaultVar.price)))
      : body.mrp !== undefined
        ? rupeesToPaise(Number(body.mrp))
        : existing.mrpPaise;
    const discountPercent =
      mrpPaise > pricePaise ? Math.round(((mrpPaise - pricePaise) / mrpPaise) * 100) : 0;
    const nextStock =
      parsedVars.length > 0
        ? parsedVars.reduce((sum, v) => sum + Math.max(0, Math.floor(Number(v.stock || 0))), 0)
        : body.stock !== undefined
          ? Math.max(0, Number(body.stock))
          : existing.stock;

    const hasHighlightsPayload = body.highlightItems !== undefined;
    const parsedHighlightItems = hasHighlightsPayload
      ? parseJsonField<Array<{ icon?: string; label: string; value: string }>>(body.highlightItems, []).filter(
          (h) => h && h.label?.trim() && h.value?.trim(),
        )
      : null;

    const hasSpecsPayload = body.specifications !== undefined;
    const parsedSpecs = hasSpecsPayload
      ? parseJsonField<Array<{ label: string; value: string }>>(body.specifications, []).filter(
          (s) => s && s.label?.trim() && s.value?.trim(),
        )
      : null;

    const hasOffersPayload = body.productOffers !== undefined;
    const parsedOffers = hasOffersPayload
      ? parseJsonField<
          Array<{
            couponId?: string | null;
            title: string;
            description?: string | null;
            couponCode?: string | null;
            discountType?: 'PERCENTAGE' | 'FIXED' | null;
            discountValue?: number | null;
            minOrderValue?: number | null;
            startsAt?: string | null;
            endsAt?: string | null;
            isActive?: boolean;
          }>
        >(body.productOffers, []).filter((o) => o && o.title?.trim())
      : null;

    const hasRelatedPayload = body.relatedProductIds !== undefined;
    const parsedRelatedIds = hasRelatedPayload
      ? [...new Set(parseJsonField<string[]>(body.relatedProductIds, []).filter((rid) => rid && rid !== id))]
      : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (nextImageUrls !== undefined) {
        await tx.productImage.deleteMany({ where: { productId: id } });
      }
      if (hasVariantsPayload && parsedVars.length > 0) {
        // Preserve existing variant IDs that remain (so OrderItem FKs stay intact)
        const existingVars = await tx.productVariant.findMany({ where: { productId: id } });
        const keepIds = new Set(parsedVars.map((v) => v.id).filter(Boolean) as string[]);
        for (const ev of existingVars) {
          if (!keepIds.has(ev.id)) {
            await tx.productVariant.delete({ where: { id: ev.id } });
          }
        }
        for (let idx = 0; idx < parsedVars.length; idx++) {
          const v = parsedVars[idx];
          const vPrice = rupeesToPaise(Number(v.price));
          const vMrp = rupeesToPaise(Math.max(Number(v.price), Number(v.mrp ?? v.price)));
          const vStock = Math.max(0, Math.floor(Number(v.stock || 0)));
          const vData = {
            sku: v.sku ? String(v.sku).trim() : null,
            packSize: String(v.packSize).trim(),
            unit: v.unit ? String(v.unit).trim() : null,
            pricePaise: vPrice,
            mrpPaise: vMrp,
            discountPercent: vMrp > vPrice ? Math.round(((vMrp - vPrice) / vMrp) * 100) : 0,
            stock: vStock,
            image: v.image || null,
            isAvailable: v.isAvailable !== false,
            isDefault: defaultVar ? v === defaultVar : idx === 0,
            sortOrder: idx,
          };
          if (v.id && existingVars.some((ev) => ev.id === v.id)) {
            await tx.productVariant.update({ where: { id: v.id }, data: vData });
          } else {
            await tx.productVariant.create({ data: { productId: id, ...vData } });
          }
        }
      }
      if (parsedHighlightItems !== null) {
        await tx.productHighlight.deleteMany({ where: { productId: id } });
      }
      if (parsedSpecs !== null) {
        await tx.productSpecification.deleteMany({ where: { productId: id } });
      }
      if (parsedOffers !== null) {
        await tx.productOffer.deleteMany({ where: { productId: id } });
      }
      if (parsedRelatedIds !== null) {
        await tx.relatedProduct.deleteMany({ where: { productId: id } });
      }

      return tx.product.update({
        where: { id },
        data: {
          name: body.name !== undefined ? String(body.name) : existing.name,
          shortDescription:
            body.shortDescription !== undefined
              ? String(body.shortDescription).trim() || null
              : existing.shortDescription,
          description:
            body.description !== undefined ? String(body.description) : existing.description,
          status:
            body.status !== undefined
              ? String(body.status).toUpperCase() === 'DRAFT'
                ? 'DRAFT'
                : 'PUBLISHED'
              : existing.status,
          autoRecommendations:
            body.autoRecommendations !== undefined
              ? String(body.autoRecommendations) === 'true'
              : existing.autoRecommendations,
          categoryId: nextCategoryId,
          subCategoryId: nextSubCategoryId,
          subCategory:
            validatedSub?.name ??
            (body.subCategory !== undefined
              ? String(body.subCategory)
              : nextCategoryId !== existing.categoryId
                ? null
                : existing.subCategory),
          pricePaise,
          mrpPaise,
          discountPercent,
          stock: nextStock,
          lowStockThreshold:
            body.lowStockThreshold !== undefined
              ? Number(body.lowStockThreshold)
              : existing.lowStockThreshold,
          maxPurchaseQty:
            body.maxPurchaseQty !== undefined
              ? body.maxPurchaseQty
                ? Number(body.maxPurchaseQty)
                : null
              : existing.maxPurchaseQty,
          displayOrder:
            body.displayOrder !== undefined ? Number(body.displayOrder) : existing.displayOrder,
          isFeatured:
            body.isFeatured !== undefined
              ? String(body.isFeatured) === 'true'
              : existing.isFeatured,
          isVegetarian:
            body.isVegetarian !== undefined
              ? body.isVegetarian === ''
                ? null
                : String(body.isVegetarian) === 'true'
              : existing.isVegetarian,
          weight: body.weight !== undefined ? String(body.weight) : existing.weight,
          unit:
            defaultVar?.unit ??
            (body.unit !== undefined ? String(body.unit) : existing.unit),
          tags:
            body.tags !== undefined ? parseJsonField<string[]>(body.tags, existing.tags) : existing.tags,
          highlights:
            parsedHighlightItems !== null
              ? parsedHighlightItems.map((h) => ({ label: h.label.trim(), value: h.value.trim() }))
              : body.highlights !== undefined
                ? parseJsonField<Prisma.InputJsonValue>(body.highlights, [])
                : (existing.highlights ?? undefined),
          information:
            parsedSpecs !== null
              ? parsedSpecs.map((s) => ({ label: s.label.trim(), value: s.value.trim() }))
              : body.information !== undefined
                ? parseJsonField<Prisma.InputJsonValue>(body.information, [])
                : (existing.information ?? undefined),
          offers:
            body.offers !== undefined
              ? parseJsonField<Prisma.InputJsonValue>(body.offers, [])
              : (existing.offers ?? undefined),
          easyRefunds:
            body.easyRefunds !== undefined
              ? String(body.easyRefunds) === 'true'
              : existing.easyRefunds,
          fastDelivery:
            body.fastDelivery !== undefined
              ? String(body.fastDelivery) === 'true'
              : existing.fastDelivery,
          isActive:
            body.isActive !== undefined ? String(body.isActive) === 'true' : existing.isActive,
          isHomePage:
            body.isHomePage !== undefined
              ? String(body.isHomePage) === 'true'
              : existing.isHomePage,
          netQuantity:
            body.netQuantity !== undefined ? String(body.netQuantity) : existing.netQuantity,
          countryOfOrigin:
            body.countryOfOrigin !== undefined
              ? String(body.countryOfOrigin)
              : existing.countryOfOrigin,
          shelfLife: body.shelfLife !== undefined ? String(body.shelfLife) : existing.shelfLife,
          sellerName: body.sellerName !== undefined ? String(body.sellerName) : existing.sellerName,
          sellerAddress:
            body.sellerAddress !== undefined ? String(body.sellerAddress) : existing.sellerAddress,
          brand: body.brand !== undefined ? String(body.brand) || null : existing.brand,
          sku: defaultVar?.sku ?? (body.sku !== undefined ? String(body.sku) || null : existing.sku),
          packSize:
            defaultVar?.packSize ??
            (body.packSize !== undefined ? String(body.packSize) || null : existing.packSize),
          ingredients:
            body.ingredients !== undefined ? String(body.ingredients) || null : existing.ingredients,
          storageInstructions:
            body.storageInstructions !== undefined
              ? String(body.storageInstructions) || null
              : existing.storageInstructions,
          usageInstructions:
            body.usageInstructions !== undefined
              ? String(body.usageInstructions) || null
              : existing.usageInstructions,
          manufacturer:
            body.manufacturer !== undefined ? String(body.manufacturer) || null : existing.manufacturer,
          ...(nextImageUrls !== undefined
            ? {
                images: {
                  create: nextImageUrls.map((url, idx) => ({ url, sortOrder: idx })),
                },
              }
            : {}),
          ...(parsedHighlightItems !== null && parsedHighlightItems.length > 0
            ? {
                highlightItems: {
                  create: parsedHighlightItems.map((h, idx) => ({
                    icon: h.icon || 'verified',
                    label: h.label.trim(),
                    value: h.value.trim(),
                    sortOrder: idx,
                  })),
                },
              }
            : {}),
          ...(parsedSpecs !== null && parsedSpecs.length > 0
            ? {
                specifications: {
                  create: parsedSpecs.map((s, idx) => ({
                    label: s.label.trim(),
                    value: s.value.trim(),
                    sortOrder: idx,
                  })),
                },
              }
            : {}),
          ...(parsedOffers !== null && parsedOffers.length > 0
            ? {
                productOffers: {
                  create: parsedOffers.map((o, idx) => ({
                    couponId: o.couponId || null,
                    title: o.title.trim(),
                    description: o.description?.trim() || null,
                    couponCode: o.couponCode?.trim().toUpperCase() || null,
                    discountType: o.discountType || null,
                    discountValue: o.discountValue !== undefined && o.discountValue !== null ? Number(o.discountValue) : null,
                    minOrderPaise: o.minOrderValue !== undefined && o.minOrderValue !== null ? rupeesToPaise(Number(o.minOrderValue)) : null,
                    startsAt: o.startsAt ? new Date(o.startsAt) : null,
                    endsAt: o.endsAt ? new Date(o.endsAt) : null,
                    isActive: o.isActive !== false,
                    sortOrder: idx,
                  })),
                },
              }
            : {}),
          ...(parsedRelatedIds !== null && parsedRelatedIds.length > 0
            ? {
                relatedFrom: {
                  create: parsedRelatedIds.map((rid, idx) => ({
                    relatedProductId: rid,
                    sortOrder: idx,
                  })),
                },
              }
            : {}),
        },
        include: {
          category: true,
          subCategoryRef: true,
          images: { orderBy: { sortOrder: 'asc' } },
          variants: { orderBy: { sortOrder: 'asc' } },
          highlightItems: { orderBy: { sortOrder: 'asc' } },
          specifications: { orderBy: { sortOrder: 'asc' } },
          productOffers: { orderBy: { sortOrder: 'asc' } },
          relatedFrom: { orderBy: { sortOrder: 'asc' } },
        },
      });
    });

    return serializeProduct(updated);
  }

  async bulkUpdate(body: {
    ids: string[];
    categoryId?: string;
    subCategoryId?: string | null;
    stock?: number;
    isActive?: boolean;
  }) {
    if (!Array.isArray(body.ids) || !body.ids.length) {
      throw new BadRequestException('ids array is required');
    }
    const data: Prisma.ProductUncheckedUpdateManyInput = {};
    if (body.categoryId) {
      data.categoryId = body.categoryId;
      if (body.subCategoryId === undefined) data.subCategoryId = null;
    }
    if (body.subCategoryId !== undefined) {
      if (body.subCategoryId && body.categoryId) {
        await this.validateSubCategory(body.categoryId, body.subCategoryId);
      }
      data.subCategoryId = body.subCategoryId;
    }
    if (body.stock !== undefined) data.stock = Math.max(0, Math.floor(Number(body.stock)));
    if (body.isActive !== undefined) data.isActive = Boolean(body.isActive);

    const res = await this.prisma.product.updateMany({
      where: { id: { in: body.ids } },
      data,
    });
    return { updatedCount: res.count };
  }

  async updateStock(id: string, stock: number) {
    if (Number.isNaN(stock) || stock < 0) {
      throw new BadRequestException('Stock must be a non-negative integer');
    }
    const updated = await this.prisma.product.update({
      where: { id },
      data: { stock: Math.floor(stock) },
      include: { category: true, images: { orderBy: { sortOrder: 'asc' } } },
    });
    return serializeProduct(updated);
  }

  async remove(id: string) {
    const existing = await this.prisma.product.findUnique({
      where: { id },
      include: { images: true },
    });
    if (!existing) throw new NotFoundException('Product not found');

    const orderItemsCount = await this.prisma.orderItem.count({ where: { productId: id } });
    if (orderItemsCount > 0) {
      // Soft-deactivate products referenced by historical orders to protect order integrity
      await this.prisma.product.update({ where: { id }, data: { isActive: false } });
      return { deactivated: true };
    }

    for (const img of existing.images) {
      await this.storageService.deleteImage(img.url);
    }
    await this.prisma.product.delete({ where: { id } });
    return { deactivated: false };
  }
}

@ApiTags('Products')
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List products with search, filtering, and pagination' })
  async list(
    @Query() query: Record<string, string | undefined>,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const result = await this.productsService.list(query, user?.role === USER_ROLES.ADMIN);
    return { success: true, ...result };
  }

  @Patch('bulk')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Bulk update products (admin)' })
  async bulkUpdate(
    @Body()
    body: {
      ids: string[];
      categoryId?: string;
      subCategoryId?: string | null;
      stock?: number;
      isActive?: boolean;
    },
  ) {
    return { success: true, ...(await this.productsService.bulkUpdate(body)) };
  }

  @Public()
  @Get('autocomplete')
  @ApiOperation({ summary: 'Search autocomplete suggestions' })
  async autocomplete(@Query('query') query?: string) {
    return { success: true, products: await this.productsService.autocomplete(query) };
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get product detail with top reviews' })
  async getById(
    @Param('id') id: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const result = await this.productsService.getById(id, user?.role === USER_ROLES.ADMIN);
    return { success: true, ...result };
  }

  @Public()
  @Get(':id/related')
  @ApiOperation({ summary: 'Get related products' })
  async getRelated(@Param('id') id: string) {
    return { success: true, products: await this.productsService.getRelated(id) };
  }

  @Post()
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FilesInterceptor('images', 8, {
      storage: multer.memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: imageFileFilter,
    }),
  )
  @ApiOperation({ summary: 'Create product (admin)' })
  async create(
    @Body() body: Record<string, unknown>,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    return { success: true, product: await this.productsService.create(body, files) };
  }

  @Patch(':id')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FilesInterceptor('images', 8, {
      storage: multer.memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: imageFileFilter,
    }),
  )
  @ApiOperation({ summary: 'Update product (admin)' })
  async update(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    return { success: true, product: await this.productsService.update(id, body, files) };
  }

  @Patch(':id/stock')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update product stock (admin)' })
  async updateStock(@Param('id') id: string, @Body('stock') stock: number) {
    return { success: true, product: await this.productsService.updateStock(id, Number(stock)) };
  }

  @Delete(':id')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete or deactivate product (admin)' })
  async remove(@Param('id') id: string) {
    const result = await this.productsService.remove(id);
    return {
      success: true,
      message: result.deactivated
        ? 'Product archived (referenced by existing orders)'
        : 'Product deleted successfully',
    };
  }
}

@Module({
  controllers: [ProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
