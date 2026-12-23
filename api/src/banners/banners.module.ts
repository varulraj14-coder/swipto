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
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { BannerPlacementType } from '@prisma/client';
import * as multer from 'multer';
import { USER_ROLES } from '../shared/constants';
import { PrismaService } from '../prisma/prisma.module';
import { StorageService, imageFileFilter } from '../storage/storage.module';
import { Public, Roles } from '../common/decorators/auth.decorators';
import { serializeBanner } from '../common/serializers';

const HERO_PLACEMENTS: BannerPlacementType[] = ['HERO_MAIN', 'HERO_CAROUSEL'];
const MIDDLE_PLACEMENTS: BannerPlacementType[] = ['SECONDARY_CENTER', 'SECONDARY_MIDDLE'];

function normalizePlacement(raw?: string): BannerPlacementType {
  const val = String(raw || 'HERO_CAROUSEL').toUpperCase();
  if (val === 'HERO_MAIN' || val === 'HERO_CAROUSEL') return 'HERO_CAROUSEL';
  if (val === 'SECONDARY_LEFT') return 'SECONDARY_LEFT';
  if (val === 'SECONDARY_CENTER' || val === 'SECONDARY_MIDDLE') return 'SECONDARY_MIDDLE';
  if (val === 'SECONDARY_RIGHT') return 'SECONDARY_RIGHT';
  if (val === 'PROMO_STRIP') return 'PROMO_STRIP';
  throw new BadRequestException(`Invalid banner placement: ${raw}`);
}

export function validateBannerDestination(link?: string | null): string | null {
  const trimmed = link?.trim() || '';
  if (!trimmed) return null;
  const isInternal = /^\/(?![\/\\])[^\s\\]*$/.test(trimmed);
  const isHttps = /^https:\/\/[^\s\\]+$/i.test(trimmed);
  if (!isInternal && !isHttps) {
    throw new BadRequestException(
      'Destination URL must be a relative path (e.g. /category/all) or an https:// URL',
    );
  }
  return trimmed;
}

function isWithinSchedule(startsAt?: Date | null, endsAt?: Date | null, now = new Date()): boolean {
  if (startsAt && startsAt > now) return false;
  if (endsAt && endsAt < now) return false;
  return true;
}

function parseOptionalDate(raw: unknown): Date | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || String(raw).trim() === '') return null;
  const d = new Date(String(raw));
  if (Number.isNaN(d.getTime())) {
    throw new BadRequestException(`Invalid schedule date: ${String(raw)}`);
  }
  return d;
}

type BannerUploadedFiles = {
  image?: Express.Multer.File[];
  desktopImage?: Express.Multer.File[];
  mobileImage?: Express.Multer.File[];
};

@Injectable()
export class BannersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  async listActive() {
    const now = new Date();
    const banners = await this.prisma.banner.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });
    const eligible = banners.filter(
      (b) => b.image?.trim() && isWithinSchedule(b.startsAt, b.endsAt, now),
    );
    const heroes = eligible
      .filter((b) => HERO_PLACEMENTS.includes(b.placement))
      .slice(0, 4);
    const left = eligible.find((b) => b.placement === 'SECONDARY_LEFT');
    const middle = eligible.find((b) => MIDDLE_PLACEMENTS.includes(b.placement));
    const right = eligible.find((b) => b.placement === 'SECONDARY_RIGHT');

    return [...heroes, left, middle, right]
      .filter((b): b is NonNullable<typeof b> => Boolean(b))
      .map(serializeBanner);
  }

  async listAllAdmin() {
    const banners = await this.prisma.banner.findMany({
      orderBy: { sortOrder: 'asc' },
    });
    return banners.map(serializeBanner);
  }

  private async enforceSlotLimits(
    placement: BannerPlacementType,
    isActive: boolean,
    excludeId?: string,
  ) {
    if (!isActive) return;
    if (HERO_PLACEMENTS.includes(placement)) {
      const count = await this.prisma.banner.count({
        where: {
          placement: { in: HERO_PLACEMENTS },
          isActive: true,
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
      });
      if (count >= 4) {
        throw new BadRequestException(
          'Maximum 4 active hero carousel slides are allowed. Deactivate an existing slide first.',
        );
      }
      return;
    }

    if (
      placement === 'SECONDARY_LEFT' ||
      MIDDLE_PLACEMENTS.includes(placement) ||
      placement === 'SECONDARY_RIGHT'
    ) {
      const matchPlacements = MIDDLE_PLACEMENTS.includes(placement)
        ? MIDDLE_PLACEMENTS
        : [placement];
      const existing = await this.prisma.banner.findFirst({
        where: {
          placement: { in: matchPlacements },
          isActive: true,
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
      });
      if (existing) {
        throw new BadRequestException(
          'Only one active banner is allowed for this secondary slot. Edit or deactivate the existing banner first.',
        );
      }
    }
  }

  async create(body: Record<string, unknown>, files?: BannerUploadedFiles) {
    const desktopFile = files?.desktopImage?.[0] ?? files?.image?.[0];
    const mobileFile = files?.mobileImage?.[0];
    const imageUrlFromBody = typeof body.image === 'string' ? body.image.trim() : '';

    if (!desktopFile && !imageUrlFromBody) {
      throw new BadRequestException('Desktop banner image is required');
    }

    const internalName = String(body.internalName ?? body.title ?? '').trim();
    if (!internalName) {
      throw new BadRequestException('Internal banner name is required');
    }

    const placement = normalizePlacement(body.placement ? String(body.placement) : 'HERO_CAROUSEL');
    const isActive = body.isActive === undefined ? true : String(body.isActive) === 'true';
    await this.enforceSlotLimits(placement, isActive);

    const validatedLink = validateBannerDestination(
      body.link !== undefined ? String(body.link) : null,
    );
    const startsAt = parseOptionalDate(body.startsAt) ?? null;
    const endsAt = parseOptionalDate(body.endsAt) ?? null;
    if (startsAt && endsAt && endsAt < startsAt) {
      throw new BadRequestException('Schedule end date must be after start date');
    }

    const desktopImage = desktopFile
      ? await this.storageService.saveImage(desktopFile)
      : imageUrlFromBody;
    const mobileImage = mobileFile
      ? await this.storageService.saveImage(mobileFile)
      : typeof body.mobileImage === 'string' && body.mobileImage.trim()
        ? body.mobileImage.trim()
        : null;

    const banner = await this.prisma.banner.create({
      data: {
        title: internalName,
        internalName,
        placement,
        mode: 'full_image',
        image: desktopImage,
        mobileImage,
        altText: body.altText ? String(body.altText).trim() : internalName,
        redirectType: body.redirectType ? String(body.redirectType).trim() : null,
        redirectTargetId: body.redirectTargetId ? String(body.redirectTargetId).trim() : null,
        link: validatedLink,
        startsAt,
        endsAt,
        sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : 0,
        isActive,
      },
    });
    return serializeBanner(banner);
  }

  async update(id: string, body: Record<string, unknown>, files?: BannerUploadedFiles) {
    const existing = await this.prisma.banner.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Banner not found');

    const placement =
      body.placement !== undefined
        ? normalizePlacement(String(body.placement))
        : existing.placement;
    const isActive =
      body.isActive !== undefined ? String(body.isActive) === 'true' : existing.isActive;
    await this.enforceSlotLimits(placement, isActive, id);

    const desktopFile = files?.desktopImage?.[0] ?? files?.image?.[0];
    const mobileFile = files?.mobileImage?.[0];

    let image = existing.image;
    if (desktopFile) {
      image = await this.storageService.saveImage(desktopFile);
    } else if (body.removeImage === 'true') {
      image = '';
    } else if (typeof body.image === 'string' && body.image.trim()) {
      image = body.image.trim();
    }

    let mobileImage = existing.mobileImage;
    if (mobileFile) {
      mobileImage = await this.storageService.saveImage(mobileFile);
    } else if (body.removeMobileImage === 'true') {
      mobileImage = null;
    } else if (body.mobileImage !== undefined) {
      mobileImage = String(body.mobileImage).trim() || null;
    }

    const internalName =
      body.internalName !== undefined || body.title !== undefined
        ? String(body.internalName ?? body.title).trim() || existing.internalName || existing.title
        : existing.internalName || existing.title;

    const validatedLink =
      body.link !== undefined
        ? validateBannerDestination(String(body.link))
        : existing.link;

    const startsAt =
      body.startsAt !== undefined ? parseOptionalDate(body.startsAt) : existing.startsAt;
    const endsAt = body.endsAt !== undefined ? parseOptionalDate(body.endsAt) : existing.endsAt;
    if (startsAt && endsAt && endsAt < startsAt) {
      throw new BadRequestException('Schedule end date must be after start date');
    }

    const updated = await this.prisma.banner.update({
      where: { id },
      data: {
        title: internalName,
        internalName,
        placement,
        mode: 'full_image',
        image,
        mobileImage,
        altText:
          body.altText !== undefined ? String(body.altText).trim() || null : existing.altText,
        redirectType:
          body.redirectType !== undefined
            ? String(body.redirectType).trim() || null
            : existing.redirectType,
        redirectTargetId:
          body.redirectTargetId !== undefined
            ? String(body.redirectTargetId).trim() || null
            : existing.redirectTargetId,
        link: validatedLink,
        startsAt,
        endsAt,
        sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : existing.sortOrder,
        isActive,
      },
    });
    return serializeBanner(updated);
  }

  async remove(id: string) {
    const existing = await this.prisma.banner.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Banner not found');
    await this.prisma.banner.delete({ where: { id } });
  }
}

@ApiTags('Banners')
@Controller('banners')
export class BannersController {
  constructor(private readonly bannersService: BannersService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Get active, scheduled homepage full-image banners' })
  async listActive() {
    return { success: true, banners: await this.bannersService.listActive() };
  }

  @Get('admin')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get all banners (admin)' })
  async listAdmin() {
    return { success: true, banners: await this.bannersService.listAllAdmin() };
  }

  @Post()
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'image', maxCount: 1 },
        { name: 'desktopImage', maxCount: 1 },
        { name: 'mobileImage', maxCount: 1 },
      ],
      {
        storage: multer.memoryStorage(),
        limits: { fileSize: 5 * 1024 * 1024 },
        fileFilter: imageFileFilter,
      },
    ),
  )
  @ApiOperation({ summary: 'Create banner (admin)' })
  async create(
    @Body() body: Record<string, unknown>,
    @UploadedFiles() files?: BannerUploadedFiles,
  ) {
    return { success: true, banner: await this.bannersService.create(body, files) };
  }

  @Patch(':id')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'image', maxCount: 1 },
        { name: 'desktopImage', maxCount: 1 },
        { name: 'mobileImage', maxCount: 1 },
      ],
      {
        storage: multer.memoryStorage(),
        limits: { fileSize: 5 * 1024 * 1024 },
        fileFilter: imageFileFilter,
      },
    ),
  )
  @ApiOperation({ summary: 'Update banner (admin)' })
  async update(
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
    @UploadedFiles() files?: BannerUploadedFiles,
  ) {
    return { success: true, banner: await this.bannersService.update(id, body, files) };
  }

  @Delete(':id')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete banner (admin)' })
  async remove(@Param('id') id: string) {
    await this.bannersService.remove(id);
    return { success: true, message: 'Banner deleted successfully' };
  }
}

@Module({
  controllers: [BannersController],
  providers: [BannersService],
  exports: [BannersService],
})
export class BannersModule {}
