import {
  Module,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  BadRequestException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import * as multer from 'multer';
import {
  CurrentUser,
  Roles,
  Public,
  type AuthenticatedUser,
} from './common/decorators/auth.decorators';
import { PrismaService } from './prisma/prisma.module';
import { StorageService, imageFileFilter } from './storage/storage.module';
import { StorefrontCmsService } from './storefront.service';
import type { CmsSectionDto, StorefrontSnapshotDto } from './shared/storefront-types';
import { z } from 'zod';

const form = z.object({
  kind: z.enum(['Help', 'Return']),
  orderId: z.string().max(100).optional(),
  itemId: z.string().max(100).optional(),
  subject: z.string().trim().min(2).max(90),
  message: z.string().trim().min(5).max(2000),
});
const review = z.object({
  status: z.enum(['Received', 'In review', 'Resolved', 'Declined']),
  reply: z.string().trim().min(2).max(2000),
});

@Controller('storefront')
class StorefrontController {
  constructor(
    private db: PrismaService,
    private cms: StorefrontCmsService,
  ) {}

  @Public()
  @Get('home')
  async home() {
    return {
      success: true,
      ...(await this.cms.getPublicHome()),
    };
  }

  @Public()
  @Get('offers')
  async offers() {
    const whitelist = (process.env.STOREFRONT_COUPONS || '')
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    const available = await this.db.coupon.findMany({
      where: {
        code: { in: whitelist },
        isActive: true,
        expiresAt: { gt: new Date() },
      },
    });
    return {
      success: true,
      coupons: available
        .filter((c) => c.maxUses === null || c.usedCount < c.maxUses)
        .map(
          ({
            code,
            discountValue,
            discountType,
            minOrderPaise,
            maxDiscountPaise,
            expiresAt,
          }) => ({
            code,
            discountValue,
            discountType,
            minOrderPaise,
            maxDiscountPaise,
            expiresAt,
          }),
        ),
    };
  }

  @Roles('CUSTOMER')
  @Get('requests')
  async mine(@CurrentUser() user: AuthenticatedUser) {
    return {
      success: true,
      requests: await this.db.storeRequest.findMany({
        where: { customerId: user.id },
        orderBy: { updatedAt: 'desc' },
      }),
    };
  }

  @Roles('CUSTOMER')
  @Post('requests')
  async send(@CurrentUser() user: AuthenticatedUser, @Body() input: unknown) {
    const parsed = form.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException('Check the request details');
    const data = parsed.data;
    if (data.orderId || data.kind === 'Return' || data.itemId) {
      if (!data.orderId) throw new BadRequestException('Select an order');
      const order = await this.db.order.findFirst({
        where: { id: data.orderId, customerId: user.id },
        include: { items: true },
      });
      if (
        !order ||
        (data.kind === 'Return' &&
          (order.status !== 'DELIVERED' || !data.itemId)) ||
        (data.itemId && !order.items.some((i) => i.id === data.itemId))
      )
        throw new BadRequestException('Check your order and item');
    }
    return {
      success: true,
      request: await this.db.storeRequest.create({
        data: { ...data, customerId: user.id },
      }),
    };
  }

  @Roles('ADMIN')
  @Get('inbox')
  async inbox() {
    return {
      success: true,
      requests: await this.db.storeRequest.findMany({
        orderBy: { updatedAt: 'desc' },
      }),
    };
  }

  @Roles('ADMIN')
  @Patch('inbox/:id')
  async respond(@Param('id') id: string, @Body() input: unknown) {
    const parsed = review.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException('Add a reply and status');
    return {
      success: true,
      request: await this.db.storeRequest.update({
        where: { id },
        data: parsed.data,
      }),
    };
  }
}

@Controller('admin/storefront')
@Roles('ADMIN')
class AdminStorefrontController {
  constructor(
    private cms: StorefrontCmsService,
    private storage: StorageService,
  ) {}

  @Get()
  async overview() {
    return { success: true, ...(await this.cms.getAdminOverview()) };
  }

  @Patch('settings')
  async updateSettings(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Partial<StorefrontSnapshotDto>,
  ) {
    const draft = await this.cms.updateDraftSettings(body, user.id);
    return { success: true, draft };
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('image', {
      storage: multer.memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
      fileFilter: imageFileFilter,
    }),
  )
  async uploadImage(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Image file is required');
    const saved = await this.storage.saveImage(file);
    return { success: true, path: saved, url: saved };
  }

  @Post('sections')
  async addSection(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Partial<CmsSectionDto>,
  ) {
    return { success: true, section: await this.cms.addSection(body, user.id) };
  }

  @Patch('sections/reorder')
  async reorderSections(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { orderedIds: string[] },
  ) {
    if (!Array.isArray(body?.orderedIds)) {
      throw new BadRequestException('orderedIds array is required');
    }
    return {
      success: true,
      sections: await this.cms.reorderSections(body.orderedIds, user.id),
    };
  }

  @Patch('sections/:id')
  async updateSection(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: Partial<CmsSectionDto>,
  ) {
    return {
      success: true,
      section: await this.cms.updateSection(id, body, user.id),
    };
  }

  @Delete('sections/:id')
  async deleteSection(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    await this.cms.deleteSection(id, user.id);
    return { success: true };
  }

  @Post('preview')
  async preview(@Body() body?: Partial<StorefrontSnapshotDto>) {
    return { success: true, ...(await this.cms.previewDraft(body)) };
  }

  @Post('publish')
  async publish(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body?: { label?: string },
  ) {
    return {
      success: true,
      ...(await this.cms.publish({
        label: body?.label,
        userId: user.id,
        userName: user.name,
      })),
    };
  }

  @Get('versions')
  async versions() {
    return { success: true, versions: await this.cms.listVersions() };
  }

  @Post('restore/:id')
  async restore(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return {
      success: true,
      ...(await this.cms.restoreVersion(id, {
        userId: user.id,
        userName: user.name,
      })),
    };
  }
}

@Module({
  controllers: [StorefrontController, AdminStorefrontController],
  providers: [StorefrontCmsService],
  exports: [StorefrontCmsService],
})
export class StorefrontModule {}
