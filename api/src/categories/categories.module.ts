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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as multer from 'multer';
import { USER_ROLES } from '../shared/constants';
import type { CategoryPageSettingsDto } from '../shared/types';
import { PrismaService } from '../prisma/prisma.module';
import { StorageService, imageFileFilter } from '../storage/storage.module';
import { Public, Roles } from '../common/decorators/auth.decorators';
import { serializeCategory } from '../common/serializers';

export const DEFAULT_CATEGORY_PAGE_SETTINGS: CategoryPageSettingsDto = {
  showCategorySwitcher: true,
  showEmptyCategories: true,
  showEmptySubCategories: true,
  defaultCategorySlug: null,
  defaultSort: 'relevance',
  pageSize: 10,
  pricePresets: [
    { key: 'all', label: 'All Prices' },
    { key: 'under50', label: 'Under ₹50', maxPaise: 5000 },
    { key: 'under150', label: 'Under ₹150', maxPaise: 15000 },
    { key: 'above150', label: '₹150 & Above', minPaise: 15000 },
  ],
  discountPresets: [0, 10, 20],
  defaultInStockOnly: true,
  showProductCount: true,
  showDiscountBadge: true,
  showWishlistButton: true,
  showDeliveryTime: true,
  showLoadMore: true,
};

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  private async ensureNoCircularParent(categoryId: string | null, parentCategoryId: string | null) {
    if (!parentCategoryId) return;
    if (categoryId && categoryId === parentCategoryId) {
      throw new BadRequestException('A category cannot be its own parent');
    }
    const parent = await this.prisma.category.findUnique({ where: { id: parentCategoryId } });
    if (!parent) throw new BadRequestException('Parent category not found');

    // Walk up the hierarchy to prevent cycles
    let cursor: string | null = parent.parentCategoryId;
    const seen = new Set<string>([parent.id]);
    if (categoryId) seen.add(categoryId);
    while (cursor) {
      if (seen.has(cursor)) {
        throw new BadRequestException('Circular category relationship is not allowed');
      }
      seen.add(cursor);
      const next = await this.prisma.category.findUnique({
        where: { id: cursor },
        select: { parentCategoryId: true },
      });
      cursor = next?.parentCategoryId ?? null;
    }
  }

  async getPublishedPageSettings(): Promise<CategoryPageSettingsDto> {
    const row = await this.prisma.categoryPageSettings.findUnique({ where: { key: 'default' } });
    if (!row) return DEFAULT_CATEGORY_PAGE_SETTINGS;
    return {
      ...DEFAULT_CATEGORY_PAGE_SETTINGS,
      ...(row.publishedConfig as unknown as Partial<CategoryPageSettingsDto>),
    };
  }

  async getAdminPageSettings() {
    let row = await this.prisma.categoryPageSettings.findUnique({ where: { key: 'default' } });
    if (!row) {
      row = await this.prisma.categoryPageSettings.create({
        data: {
          key: 'default',
          publishedConfig: DEFAULT_CATEGORY_PAGE_SETTINGS as unknown as object,
          draftConfig: DEFAULT_CATEGORY_PAGE_SETTINGS as unknown as object,
          hasUnpublishedChanges: false,
        },
      });
    }
    return {
      published: {
        ...DEFAULT_CATEGORY_PAGE_SETTINGS,
        ...(row.publishedConfig as unknown as Partial<CategoryPageSettingsDto>),
      },
      draft: {
        ...DEFAULT_CATEGORY_PAGE_SETTINGS,
        ...((row.draftConfig ?? row.publishedConfig) as unknown as Partial<CategoryPageSettingsDto>),
      },
      hasUnpublishedChanges: row.hasUnpublishedChanges,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async saveDraftPageSettings(partial: Partial<CategoryPageSettingsDto>, userId?: string) {
    const curr = await this.getAdminPageSettings();
    const draft = { ...curr.draft, ...partial };
    await this.prisma.categoryPageSettings.update({
      where: { key: 'default' },
      data: {
        draftConfig: draft as unknown as object,
        hasUnpublishedChanges: true,
        updatedById: userId ?? null,
      },
    });
    return { draft, hasUnpublishedChanges: true };
  }

  async publishPageSettings(userId?: string) {
    const curr = await this.getAdminPageSettings();
    await this.prisma.categoryPageSettings.update({
      where: { key: 'default' },
      data: {
        publishedConfig: curr.draft as unknown as object,
        hasUnpublishedChanges: false,
        updatedById: userId ?? null,
      },
    });
    return { published: curr.draft, hasUnpublishedChanges: false };
  }

  async restoreDefaultPageSettings(userId?: string) {
    await this.prisma.categoryPageSettings.upsert({
      where: { key: 'default' },
      update: {
        publishedConfig: DEFAULT_CATEGORY_PAGE_SETTINGS as unknown as object,
        draftConfig: DEFAULT_CATEGORY_PAGE_SETTINGS as unknown as object,
        hasUnpublishedChanges: false,
        updatedById: userId ?? null,
      },
      create: {
        key: 'default',
        publishedConfig: DEFAULT_CATEGORY_PAGE_SETTINGS as unknown as object,
        draftConfig: DEFAULT_CATEGORY_PAGE_SETTINGS as unknown as object,
        hasUnpublishedChanges: false,
        updatedById: userId ?? null,
      },
    });
    return { published: DEFAULT_CATEGORY_PAGE_SETTINGS, draft: DEFAULT_CATEGORY_PAGE_SETTINGS };
  }

  async listActive(params?: { parentsOnly?: boolean; navOnly?: boolean; includeEmpty?: boolean }) {
    const settings = await this.getPublishedPageSettings();
    const categories = await this.prisma.category.findMany({
      where: {
        isActive: true,
        isArchived: false,
        ...(params?.parentsOnly ? { parentCategoryId: null } : {}),
        ...(params?.navOnly ? { showInNavigation: true } : {}),
      },
      include: {
        parentCategory: { select: { name: true } },
        subCategories: {
          where: { isActive: true, isArchived: false },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          include: {
            _count: {
              select: {
                products: { where: { isActive: true } },
                subCategoryProducts: { where: { isActive: true } },
              },
            },
          },
        },
        _count: {
          select: {
            products: { where: { isActive: true } },
            subCategoryProducts: { where: { isActive: true } },
            subCategories: { where: { isActive: true, isArchived: false } },
          },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    const mapped = categories.map(serializeCategory);
    if (params?.includeEmpty === false || (params?.navOnly && !settings.showEmptyCategories)) {
      return mapped.filter((c) => (c.productCount ?? 0) > 0);
    }
    return mapped;
  }

  async listAllAdmin(query?: { parentId?: string; status?: string; search?: string }) {
    const where: Record<string, unknown> = {};
    if (query?.parentId === 'root') where.parentCategoryId = null;
    else if (query?.parentId === 'sub') where.parentCategoryId = { not: null };
    else if (query?.parentId) where.parentCategoryId = query.parentId;

    if (query?.status === 'active') {
      where.isActive = true;
      where.isArchived = false;
    } else if (query?.status === 'inactive') {
      where.isActive = false;
      where.isArchived = false;
    } else if (query?.status === 'archived') {
      where.isArchived = true;
    }

    if (query?.search?.trim()) {
      where.OR = [
        { name: { contains: query.search.trim(), mode: 'insensitive' } },
        { slug: { contains: query.search.trim(), mode: 'insensitive' } },
      ];
    }

    const categories = await this.prisma.category.findMany({
      where,
      include: {
        parentCategory: { select: { name: true } },
        _count: {
          select: {
            products: true,
            subCategoryProducts: true,
            subCategories: true,
          },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return categories.map(serializeCategory);
  }

  async getBySlug(slug: string) {
    const category = await this.prisma.category.findFirst({
      where: { slug, isActive: true, isArchived: false },
      include: {
        parentCategory: { select: { name: true } },
        subCategories: {
          where: { isActive: true, isArchived: false },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          include: {
            _count: {
              select: {
                products: { where: { isActive: true } },
                subCategoryProducts: { where: { isActive: true } },
              },
            },
          },
        },
        _count: {
          select: {
            products: { where: { isActive: true } },
            subCategoryProducts: { where: { isActive: true } },
            subCategories: { where: { isActive: true, isArchived: false } },
          },
        },
      },
    });
    if (!category) throw new NotFoundException('Category not found');
    return serializeCategory(category);
  }

  async getSubCategories(categoryId: string) {
    const subs = await this.prisma.category.findMany({
      where: { parentCategoryId: categoryId, isActive: true, isArchived: false },
      include: {
        _count: {
          select: {
            products: { where: { isActive: true } },
            subCategoryProducts: { where: { isActive: true } },
          },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return subs.map(serializeCategory);
  }

  async getFiltersForCategory(categoryId: string) {
    const settings = await this.getPublishedPageSettings();
    const where =
      categoryId === 'all'
        ? { isActive: true }
        : { isActive: true, categoryId };

    const [products, subCategories] = await Promise.all([
      this.prisma.product.findMany({
        where,
        select: { brand: true, pricePaise: true, mrpPaise: true, stock: true },
      }),
      categoryId === 'all' ? Promise.resolve([]) : this.getSubCategories(categoryId),
    ]);

    const brands = Array.from(new Set(products.map((p) => p.brand).filter(Boolean))).sort();
    const inStockCount = products.filter((p) => p.stock > 0).length;

    return {
      settings,
      subCategories,
      brands,
      inStockCount,
      totalActiveProducts: products.length,
      pricePresets: settings.pricePresets,
      discountPresets: settings.discountPresets,
    };
  }

  async create(
    body: {
      name: string;
      slug?: string;
      icon?: string;
      image?: string;
      imageAlt?: string;
      description?: string;
      backgroundColor?: string;
      parentCategoryId?: string;
      sortOrder?: number | string;
      isActive?: boolean | string;
      showOnHomepage?: boolean | string;
      showInNavigation?: boolean | string;
      seoTitle?: string;
      seoDescription?: string;
    },
    file?: Express.Multer.File,
  ) {
    if (!body.name?.trim()) throw new BadRequestException('Category name is required');
    const parentId = body.parentCategoryId?.trim() || null;
    await this.ensureNoCircularParent(null, parentId);

    const rawSlug = body.slug?.trim() ? toSlug(body.slug) : toSlug(body.name);
    let slug = rawSlug;
    const dup = await this.prisma.category.findUnique({ where: { slug } });
    if (dup) slug = `${rawSlug}-${Date.now().toString(36).slice(-4)}`;

    let image = body.image || null;
    if (file) {
      image = await this.storageService.saveImage(file);
    }

    const created = await this.prisma.category.create({
      data: {
        name: body.name.trim(),
        slug,
        icon: body.icon || null,
        image,
        imageAlt: body.imageAlt?.trim() || null,
        description: body.description || null,
        backgroundColor: body.backgroundColor || '#EFFAF3',
        parentCategoryId: parentId,
        sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : 0,
        isActive: body.isActive === undefined ? true : String(body.isActive) === 'true',
        showOnHomepage:
          body.showOnHomepage === undefined ? !parentId : String(body.showOnHomepage) === 'true',
        showInNavigation:
          body.showInNavigation === undefined ? true : String(body.showInNavigation) === 'true',
        seoTitle: body.seoTitle || null,
        seoDescription: body.seoDescription || null,
      },
      include: {
        parentCategory: { select: { name: true } },
        _count: { select: { products: true, subCategoryProducts: true, subCategories: true } },
      },
    });
    return serializeCategory(created);
  }

  async update(
    id: string,
    body: {
      name?: string;
      slug?: string;
      icon?: string;
      image?: string;
      imageAlt?: string;
      description?: string;
      backgroundColor?: string;
      parentCategoryId?: string;
      sortOrder?: number | string;
      isActive?: boolean | string;
      isArchived?: boolean | string;
      showOnHomepage?: boolean | string;
      showInNavigation?: boolean | string;
      seoTitle?: string;
      seoDescription?: string;
    },
    file?: Express.Multer.File,
  ) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Category not found');

    const nextParentId =
      body.parentCategoryId !== undefined
        ? body.parentCategoryId?.trim() || null
        : existing.parentCategoryId;
    await this.ensureNoCircularParent(id, nextParentId);

    let image = body.image ?? existing.image;
    if (file) {
      image = await this.storageService.saveImage(file);
    }

    let nextSlug = existing.slug;
    if (body.slug?.trim() && toSlug(body.slug) !== existing.slug) {
      nextSlug = toSlug(body.slug);
    } else if (body.name && body.name.trim() !== existing.name) {
      nextSlug = toSlug(body.name);
    }
    if (nextSlug !== existing.slug) {
      const conflict = await this.prisma.category.findUnique({ where: { slug: nextSlug } });
      if (conflict && conflict.id !== id) {
        nextSlug = `${nextSlug}-${Date.now().toString(36).slice(-4)}`;
      }
    }

    const updated = await this.prisma.category.update({
      where: { id },
      data: {
        name: body.name ? body.name.trim() : existing.name,
        slug: nextSlug,
        icon: body.icon !== undefined ? body.icon || null : existing.icon,
        image,
        imageAlt: body.imageAlt !== undefined ? body.imageAlt?.trim() || null : existing.imageAlt,
        description: body.description !== undefined ? body.description || null : existing.description,
        backgroundColor:
          body.backgroundColor !== undefined ? body.backgroundColor : existing.backgroundColor,
        parentCategoryId: nextParentId,
        sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : existing.sortOrder,
        isActive:
          body.isActive !== undefined ? String(body.isActive) === 'true' : existing.isActive,
        isArchived:
          body.isArchived !== undefined ? String(body.isArchived) === 'true' : existing.isArchived,
        showOnHomepage:
          body.showOnHomepage !== undefined
            ? String(body.showOnHomepage) === 'true'
            : existing.showOnHomepage,
        showInNavigation:
          body.showInNavigation !== undefined
            ? String(body.showInNavigation) === 'true'
            : existing.showInNavigation,
        seoTitle: body.seoTitle !== undefined ? body.seoTitle || null : existing.seoTitle,
        seoDescription:
          body.seoDescription !== undefined ? body.seoDescription || null : existing.seoDescription,
      },
      include: {
        parentCategory: { select: { name: true } },
        _count: { select: { products: true, subCategoryProducts: true, subCategories: true } },
      },
    });
    return serializeCategory(updated);
  }

  async reorder(orderedIds: string[]) {
    if (!Array.isArray(orderedIds) || !orderedIds.length) {
      throw new BadRequestException('orderedIds array is required');
    }
    await this.prisma.$transaction(
      orderedIds.map((id, idx) =>
        this.prisma.category.update({
          where: { id },
          data: { sortOrder: idx },
        }),
      ),
    );
  }

  async archive(id: string, archived = true) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Category not found');
    const updated = await this.prisma.category.update({
      where: { id },
      data: { isArchived: archived, isActive: archived ? false : true },
    });
    return serializeCategory(updated);
  }

  async bulkVisibility(ids: string[], patch: { isActive?: boolean; showOnHomepage?: boolean; showInNavigation?: boolean }) {
    if (!Array.isArray(ids) || !ids.length) throw new BadRequestException('ids array required');
    await this.prisma.category.updateMany({
      where: { id: { in: ids } },
      data: patch,
    });
  }

  async remove(id: string) {
    const existing = await this.prisma.category.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Category not found');

    const [productCount, subCount, subProdCount] = await Promise.all([
      this.prisma.product.count({ where: { categoryId: id } }),
      this.prisma.category.count({ where: { parentCategoryId: id } }),
      this.prisma.product.count({ where: { subCategoryId: id } }),
    ]);
    if (productCount > 0 || subCount > 0 || subProdCount > 0) {
      throw new BadRequestException(
        'Cannot delete category while products or subcategories are linked. Archive it or reassign first.',
      );
    }

    await this.prisma.category.delete({ where: { id } });
  }
}

@ApiTags('Categories')
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List active categories' })
  async list(
    @Query('parentsOnly') parentsOnly?: string,
    @Query('navOnly') navOnly?: string,
  ) {
    return {
      success: true,
      categories: await this.categoriesService.listActive({
        parentsOnly: parentsOnly === 'true',
        navOnly: navOnly === 'true',
      }),
    };
  }

  @Get('admin')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all categories & subcategories for admin' })
  async listAdmin(
    @Query('parentId') parentId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return {
      success: true,
      categories: await this.categoriesService.listAllAdmin({ parentId, status, search }),
    };
  }

  @Public()
  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get active category by slug with subcategories' })
  async getBySlug(@Param('slug') slug: string) {
    return { success: true, category: await this.categoriesService.getBySlug(slug) };
  }

  @Public()
  @Get(':id/subcategories')
  @ApiOperation({ summary: 'List active subcategories for parent category' })
  async getSubCategories(@Param('id') id: string) {
    return {
      success: true,
      subCategories: await this.categoriesService.getSubCategories(id),
    };
  }

  @Public()
  @Get(':id/filters')
  @ApiOperation({ summary: 'Get dynamic filter metadata for category' })
  async getFilters(@Param('id') id: string) {
    return {
      success: true,
      ...(await this.categoriesService.getFiltersForCategory(id)),
    };
  }

  @Patch('reorder')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  async reorder(@Body('orderedIds') orderedIds: string[]) {
    await this.categoriesService.reorder(orderedIds);
    return { success: true };
  }

  @Post('bulk-visibility')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  async bulkVisibility(
    @Body()
    body: {
      ids: string[];
      isActive?: boolean;
      showOnHomepage?: boolean;
      showInNavigation?: boolean;
    },
  ) {
    await this.categoriesService.bulkVisibility(body.ids, {
      ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      ...(body.showOnHomepage !== undefined ? { showOnHomepage: body.showOnHomepage } : {}),
      ...(body.showInNavigation !== undefined ? { showInNavigation: body.showInNavigation } : {}),
    });
    return { success: true };
  }

  @Post(':id/archive')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  async archive(@Param('id') id: string, @Body('archived') archived?: boolean) {
    return {
      success: true,
      category: await this.categoriesService.archive(id, archived !== false),
    };
  }

  @Post()
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('image', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: imageFileFilter,
    }),
  )
  @ApiOperation({ summary: 'Create category or subcategory (admin)' })
  async create(@Body() body: { name: string } & Record<string, string>, @UploadedFile() file?: Express.Multer.File) {
    return { success: true, category: await this.categoriesService.create(body, file) };
  }

  @Patch(':id')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('image', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: imageFileFilter,
    }),
  )
  @ApiOperation({ summary: 'Update category or subcategory (admin)' })
  async update(
    @Param('id') id: string,
    @Body() body: Record<string, string>,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return { success: true, category: await this.categoriesService.update(id, body, file) };
  }

  @Delete(':id')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete empty category (admin)' })
  async remove(@Param('id') id: string) {
    await this.categoriesService.remove(id);
    return { success: true, message: 'Category deleted successfully' };
  }
}

@Controller('admin/category-settings')
@Roles(USER_ROLES.ADMIN)
export class AdminCategorySettingsController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  async get() {
    return { success: true, ...(await this.categoriesService.getAdminPageSettings()) };
  }

  @Patch()
  async saveDraft(@Body() body: Partial<CategoryPageSettingsDto>) {
    return { success: true, ...(await this.categoriesService.saveDraftPageSettings(body)) };
  }

  @Post('publish')
  async publish() {
    return { success: true, ...(await this.categoriesService.publishPageSettings()) };
  }

  @Post('restore-default')
  async restoreDefault() {
    return { success: true, ...(await this.categoriesService.restoreDefaultPageSettings()) };
  }
}

@Controller('category-settings')
export class PublicCategorySettingsController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Public()
  @Get()
  async getPublished() {
    return {
      success: true,
      settings: await this.categoriesService.getPublishedPageSettings(),
    };
  }
}

@Module({
  controllers: [
    CategoriesController,
    AdminCategorySettingsController,
    PublicCategorySettingsController,
  ],
  providers: [CategoriesService],
  exports: [CategoriesService],
})
export class CategoriesModule {}
