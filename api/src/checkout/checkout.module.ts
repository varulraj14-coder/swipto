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
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { USER_ROLES } from '../shared/constants';
import type {
  CheckoutQuoteDto,
  CheckoutQuoteItemDto,
  CheckoutSessionDto,
  DeliveryInstructionOptionDto,
  DeliverySettingsDto,
  DeliveryZoneDto,
  ServiceabilityResultDto,
} from '../shared/types';
import type { DeliverySettings, DeliveryZone, Prisma } from '../shared/database';
import { PrismaService } from '../prisma/prisma.module';
import { CouponsModule, CouponsService } from '../coupons/coupons.module';
import { CurrentUser, Public, Roles, type AuthenticatedUser } from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

export const UNSERVICEABLE_MESSAGE =
  'Sorry, we do not deliver to this location yet. Please select another delivery address.';

export const DEFAULT_INSTRUCTION_OPTIONS: DeliveryInstructionOptionDto[] = [
  {
    id: 'leave-at-door',
    label: 'Leave at the door',
    enabled: true,
    sortOrder: 0,
    conflictsWith: ['leave-with-security'],
  },
  {
    id: 'avoid-bell',
    label: 'Avoid ringing the bell',
    enabled: true,
    sortOrder: 1,
    conflictsWith: [],
  },
  {
    id: 'call-before-delivery',
    label: 'Call before delivery',
    enabled: true,
    sortOrder: 2,
    conflictsWith: [],
  },
  {
    id: 'leave-with-security',
    label: 'Leave with security',
    enabled: true,
    sortOrder: 3,
    conflictsWith: ['leave-at-door'],
  },
];

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function isWithinOperatingHours(
  openingTime: string,
  closingTime: string,
  now: Date = new Date(),
): boolean {
  const parseHHMM = (str: string) => {
    const [h, m] = str.split(':').map((n) => Number.parseInt(n, 10));
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return h * 60 + m;
  };
  const openMin = parseHHMM(openingTime);
  const closeMin = parseHHMM(closingTime);
  if (openMin === null || closeMin === null) return true;

  // Format current wall-clock time in Asia/Kolkata (IST)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hh = Number.parseInt(parts.find((p) => p.type === 'hour')?.value ?? '0', 10);
  const mm = Number.parseInt(parts.find((p) => p.type === 'minute')?.value ?? '0', 10);
  const curMin = (hh === 24 ? 0 : hh) * 60 + mm;

  if (openMin === closeMin) return true;
  if (openMin < closeMin) {
    return curMin >= openMin && curMin < closeMin;
  }
  // Overnight window (e.g. 20:00 -> 04:00)
  return curMin >= openMin || curMin < closeMin;
}

export function normalizeInstructionOptions(raw: unknown): DeliveryInstructionOptionDto[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_INSTRUCTION_OPTIONS;
  }
  const mapped: Array<DeliveryInstructionOptionDto | null> = raw.map((item, idx) => {
    const obj = (item ?? {}) as Record<string, unknown>;
    const label = String(obj.label ?? '').trim();
    if (!label) return null;
    const id =
      String(obj.id ?? '')
        .trim() ||
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') ||
      `instr-${idx}`;
    return {
      id,
      label,
      enabled: obj.enabled !== false,
      sortOrder: Number.isFinite(Number(obj.sortOrder)) ? Number(obj.sortOrder) : idx,
      conflictsWith: Array.isArray(obj.conflictsWith)
        ? obj.conflictsWith.map((c) => String(c).trim()).filter(Boolean)
        : [],
    };
  });
  return mapped
    .filter((v): v is DeliveryInstructionOptionDto => v !== null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function resolveInstructionConflicts(
  requested: string[],
  options: DeliveryInstructionOptionDto[],
): string[] {
  const byLabel = new Map<string, DeliveryInstructionOptionDto>();
  const byId = new Map<string, DeliveryInstructionOptionDto>();
  for (const opt of options) {
    if (!opt.enabled) continue;
    byLabel.set(opt.label.toLowerCase(), opt);
    byId.set(opt.id.toLowerCase(), opt);
  }

  const kept: DeliveryInstructionOptionDto[] = [];
  for (const raw of requested) {
    const clean = String(raw).trim();
    if (!clean) continue;
    const match = byLabel.get(clean.toLowerCase()) ?? byId.get(clean.toLowerCase());
    if (!match) continue;
    // Drop any earlier item that conflicts with this one (latest choice wins)
    const conflictIds = new Set((match.conflictsWith ?? []).map((c) => c.toLowerCase()));
    for (let i = kept.length - 1; i >= 0; i--) {
      const existing = kept[i];
      const existingConflicts = new Set(
        (existing.conflictsWith ?? []).map((c) => c.toLowerCase()),
      );
      if (
        existing.id === match.id ||
        conflictIds.has(existing.id.toLowerCase()) ||
        conflictIds.has(existing.label.toLowerCase()) ||
        existingConflicts.has(match.id.toLowerCase()) ||
        existingConflicts.has(match.label.toLowerCase())
      ) {
        kept.splice(i, 1);
      }
    }
    kept.push(match);
  }

  return kept.map((k) => k.label);
}

export function serializeDeliverySettings(row: DeliverySettings): DeliverySettingsDto {
  return {
    id: row.id,
    key: row.key,
    storeName: row.storeName,
    storeLat: row.storeLat,
    storeLng: row.storeLng,
    restrictByPincode: row.restrictByPincode,
    serviceablePincodes: row.serviceablePincodes ?? [],
    restrictByRadius: row.restrictByRadius,
    maxDeliveryRadiusKm: row.maxDeliveryRadiusKm,
    deliveryFeeEnabled: row.deliveryFeeEnabled,
    standardDeliveryFeePaise: row.standardDeliveryFeePaise,
    freeDeliveryThresholdPaise: row.freeDeliveryThresholdPaise,
    minOrderValuePaise: row.minOrderValuePaise,
    handlingFeeEnabled: row.handlingFeeEnabled,
    handlingFeePaise: row.handlingFeePaise,
    platformFeeEnabled: row.platformFeeEnabled,
    platformFeePaise: row.platformFeePaise,
    distanceFeeEnabled: row.distanceFeeEnabled,
    distanceFeeFreeKm: row.distanceFeeFreeKm,
    distanceFeePerKmPaise: row.distanceFeePerKmPaise,
    taxEnabled: row.taxEnabled,
    taxRatePercent: row.taxRatePercent,
    estimatedDurationMinutes: row.estimatedDurationMinutes,
    minDeliveryMinutes: row.minDeliveryMinutes,
    maxDeliveryMinutes: row.maxDeliveryMinutes,
    prepTimeMinutes: row.prepTimeMinutes,
    perKmMinutes: row.perKmMinutes,
    expressEnabled: row.expressEnabled,
    expressLabel: row.expressLabel,
    enforceOperatingHours: row.enforceOperatingHours,
    openingTime: row.openingTime,
    closingTime: row.closingTime,
    deliverySuspended: row.deliverySuspended,
    suspensionMessage: row.suspensionMessage ?? null,
    instructionOptions: normalizeInstructionOptions(row.instructionOptions),
    customNoteEnabled: row.customNoteEnabled,
    customNotePlaceholder: row.customNotePlaceholder,
    liveTrackingEnabled: row.liveTrackingEnabled,
    locationUpdateIntervalSec: row.locationUpdateIntervalSec,
    staleGpsThresholdSec: row.staleGpsThresholdSec,
    deliveryDelayThresholdMin: row.deliveryDelayThresholdMin,
    packingDurationMinutes: row.packingDurationMinutes,
    deliveryOtpEnabled: row.deliveryOtpEnabled,
    deliveryOtpExpiryMinutes: row.deliveryOtpExpiryMinutes,
    allowCancelConfirmed: row.allowCancelConfirmed,
    allowCancelPacking: row.allowCancelPacking,
    allowCancelPacked: row.allowCancelPacked,
    allowCustomerRatings: row.allowCustomerRatings,
    supportPhone: row.supportPhone ?? null,
    supportEmail: row.supportEmail ?? null,
    supportWhatsapp: row.supportWhatsapp ?? null,
    mapTileUrl: row.mapTileUrl ?? null,
  };
}

export function serializeDeliveryZone(zone: DeliveryZone): DeliveryZoneDto {
  return {
    id: zone.id,
    name: zone.name,
    storeName: zone.storeName ?? null,
    pincodes: zone.pincodes ?? [],
    centerLat: zone.centerLat ?? null,
    centerLng: zone.centerLng ?? null,
    radiusKm: zone.radiusKm ?? null,
    deliveryFeePaise: zone.deliveryFeePaise ?? null,
    minOrderPaise: zone.minOrderPaise ?? null,
    prepTimeMinutes: zone.prepTimeMinutes ?? null,
    estimatedMinutes: zone.estimatedMinutes ?? null,
    isActive: zone.isActive,
    sortOrder: zone.sortOrder,
    createdAt: zone.createdAt.toISOString(),
    updatedAt: zone.updatedAt.toISOString(),
  };
}

export function evaluateServiceability(
  settings: DeliverySettingsDto,
  zones: DeliveryZoneDto[],
  target: { pincode?: string | null; lat?: number | null; lng?: number | null },
  now: Date = new Date(),
): ServiceabilityResultDto {
  const pincode = target.pincode?.trim() || '';
  const hasCoords =
    typeof target.lat === 'number' &&
    Number.isFinite(target.lat) &&
    typeof target.lng === 'number' &&
    Number.isFinite(target.lng);

  const activeZones = zones.filter((z) => z.isActive);
  let matchedZone: DeliveryZoneDto | null = null;
  let zoneDistanceKm: number | null = null;

  for (const zone of activeZones) {
    const pinMatch = pincode.length > 0 && zone.pincodes.includes(pincode);
    let radMatch = false;
    let dKm: number | null = null;
    if (
      hasCoords &&
      zone.centerLat !== null &&
      zone.centerLat !== undefined &&
      zone.centerLng !== null &&
      zone.centerLng !== undefined
    ) {
      dKm = haversineDistanceKm(zone.centerLat, zone.centerLng, target.lat!, target.lng!);
      if (zone.radiusKm !== null && zone.radiusKm !== undefined && dKm <= zone.radiusKm) {
        radMatch = true;
      }
    }
    if (pinMatch || radMatch) {
      matchedZone = zone;
      zoneDistanceKm = dKm;
      break;
    }
  }

  const baseDistanceKm =
    zoneDistanceKm ??
    (hasCoords
      ? haversineDistanceKm(settings.storeLat, settings.storeLng, target.lat!, target.lng!)
      : null);

  const rawMinutes =
    matchedZone?.estimatedMinutes !== null && matchedZone?.estimatedMinutes !== undefined
      ? matchedZone.estimatedMinutes
      : baseDistanceKm !== null
        ? Math.round(
            (matchedZone?.prepTimeMinutes ?? settings.prepTimeMinutes) +
              baseDistanceKm * settings.perKmMinutes,
          )
        : settings.estimatedDurationMinutes;

  const estimatedMinutes = Math.max(
    settings.minDeliveryMinutes,
    Math.min(settings.maxDeliveryMinutes, rawMinutes),
  );
  const estimatedArrivalAt = new Date(now.getTime() + estimatedMinutes * 60_000).toISOString();
  const baseDeliveryFeePaise =
    matchedZone?.deliveryFeePaise !== null && matchedZone?.deliveryFeePaise !== undefined
      ? matchedZone.deliveryFeePaise
      : settings.standardDeliveryFeePaise;
  const minOrderValuePaise =
    matchedZone?.minOrderPaise !== null && matchedZone?.minOrderPaise !== undefined
      ? matchedZone.minOrderPaise
      : settings.minOrderValuePaise;

  const baseResult = {
    distanceKm: baseDistanceKm,
    zoneId: matchedZone?.id ?? null,
    zoneName: matchedZone?.name ?? null,
    storeName: matchedZone?.storeName || settings.storeName,
    estimatedMinutes,
    estimatedArrivalAt,
    expressAvailable: settings.expressEnabled,
    expressLabel: settings.expressLabel || 'EXPRESS',
    deliveryFeePaise: settings.deliveryFeeEnabled ? baseDeliveryFeePaise : 0,
    minOrderValuePaise,
  };

  if (settings.deliverySuspended) {
    return {
      ...baseResult,
      serviceable: false,
      reason:
        settings.suspensionMessage?.trim() ||
        'Delivery is temporarily paused. Please check back shortly.',
    };
  }

  if (settings.enforceOperatingHours && !isWithinOperatingHours(settings.openingTime, settings.closingTime, now)) {
    return {
      ...baseResult,
      serviceable: false,
      reason: `Store is currently closed. Delivery hours are ${settings.openingTime} – ${settings.closingTime} IST.`,
    };
  }

  if (settings.restrictByPincode) {
    const inGlobalPins = pincode.length > 0 && settings.serviceablePincodes.includes(pincode);
    const inZonePins =
      matchedZone !== null && pincode.length > 0 && matchedZone.pincodes.includes(pincode);
    if (!inGlobalPins && !inZonePins) {
      return {
        ...baseResult,
        serviceable: false,
        reason: UNSERVICEABLE_MESSAGE,
      };
    }
  }

  if (settings.restrictByRadius && hasCoords) {
    const withinZoneRadius =
      matchedZone !== null &&
      matchedZone.radiusKm !== null &&
      matchedZone.radiusKm !== undefined &&
      zoneDistanceKm !== null &&
      zoneDistanceKm <= matchedZone.radiusKm;
    const withinGlobalRadius =
      baseDistanceKm !== null && baseDistanceKm <= settings.maxDeliveryRadiusKm;
    if (!withinZoneRadius && !withinGlobalRadius) {
      return {
        ...baseResult,
        serviceable: false,
        reason: UNSERVICEABLE_MESSAGE,
      };
    }
  }

  return {
    ...baseResult,
    serviceable: true,
    reason: null,
  };
}

export function calculateDynamicCheckoutTotals(
  settings: DeliverySettingsDto,
  serviceability: ServiceabilityResultDto | null,
  itemTotalPaise: number,
  mrpTotalPaise: number,
  couponDiscountPaise: number,
) {
  const safeItemTotal = Math.max(0, Math.round(itemTotalPaise));
  const safeMrpTotal = Math.max(safeItemTotal, Math.round(mrpTotalPaise));
  const productDiscountPaise = Math.max(0, safeMrpTotal - safeItemTotal);
  const safeCouponDiscount = Math.min(safeItemTotal, Math.max(0, Math.round(couponDiscountPaise)));

  const baseFeePaise =
    serviceability?.deliveryFeePaise ??
    (settings.deliveryFeeEnabled ? settings.standardDeliveryFeePaise : 0);

  const deliveryFeeWaived =
    safeItemTotal > 0 &&
    settings.deliveryFeeEnabled &&
    settings.freeDeliveryThresholdPaise > 0 &&
    safeItemTotal >= settings.freeDeliveryThresholdPaise;

  const deliveryFeePaise =
    !settings.deliveryFeeEnabled || safeItemTotal === 0 || deliveryFeeWaived
      ? 0
      : baseFeePaise;

  const distanceKm = serviceability?.distanceKm ?? null;
  const extraKm =
    settings.distanceFeeEnabled &&
    distanceKm !== null &&
    distanceKm > settings.distanceFeeFreeKm
      ? Math.ceil(distanceKm - settings.distanceFeeFreeKm)
      : 0;
  const distanceFeePaise =
    safeItemTotal === 0 ? 0 : extraKm * settings.distanceFeePerKmPaise;

  const handlingFeePaise =
    settings.handlingFeeEnabled && safeItemTotal > 0 ? settings.handlingFeePaise : 0;
  const platformFeePaise =
    settings.platformFeeEnabled && safeItemTotal > 0 ? settings.platformFeePaise : 0;

  const taxablePaise = Math.max(0, safeItemTotal - safeCouponDiscount);
  const taxPaise =
    settings.taxEnabled && safeItemTotal > 0 && settings.taxRatePercent > 0
      ? Math.round((taxablePaise * settings.taxRatePercent) / 100)
      : 0;

  const grandTotalPaise = Math.max(
    0,
    safeItemTotal -
      safeCouponDiscount +
      deliveryFeePaise +
      distanceFeePaise +
      handlingFeePaise +
      platformFeePaise +
      taxPaise,
  );

  const waivedDeliverySavings = deliveryFeeWaived ? baseFeePaise : 0;
  const totalSavingsPaise = productDiscountPaise + safeCouponDiscount + waivedDeliverySavings;
  const minOrderValuePaise =
    serviceability?.minOrderValuePaise ?? settings.minOrderValuePaise;
  const meetsMinOrder = safeItemTotal >= minOrderValuePaise;

  return {
    itemTotalPaise: safeItemTotal,
    mrpTotalPaise: safeMrpTotal,
    productDiscountPaise,
    couponDiscountPaise: safeCouponDiscount,
    deliveryFeePaise,
    deliveryFeeWaived,
    distanceFeePaise,
    handlingFeePaise,
    platformFeePaise,
    taxPaise,
    taxRatePercent: settings.taxEnabled ? settings.taxRatePercent : 0,
    grandTotalPaise,
    totalSavingsPaise,
    minOrderValuePaise,
    meetsMinOrder,
  };
}

// Validation schemas
const instructionOptionSchema = z.object({
  id: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1).max(120),
  enabled: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
  conflictsWith: z.array(z.string().trim().max(60)).optional().default([]),
});

const updateDeliverySettingsSchema = z.object({
  storeName: z.string().trim().min(2).max(120).optional(),
  storeLat: z.number().finite().min(-90).max(90).optional(),
  storeLng: z.number().finite().min(-180).max(180).optional(),
  restrictByPincode: z.boolean().optional(),
  serviceablePincodes: z
    .array(z.string().trim().regex(/^\d{6}$/, 'Pincodes must be 6 digits'))
    .max(2000)
    .optional(),
  restrictByRadius: z.boolean().optional(),
  maxDeliveryRadiusKm: z.number().finite().min(0.5).max(100).optional(),
  deliveryFeeEnabled: z.boolean().optional(),
  standardDeliveryFeePaise: z.number().int().min(0).max(100000).optional(),
  freeDeliveryThresholdPaise: z.number().int().min(0).max(5000000).optional(),
  minOrderValuePaise: z.number().int().min(0).max(5000000).optional(),
  handlingFeeEnabled: z.boolean().optional(),
  handlingFeePaise: z.number().int().min(0).max(100000).optional(),
  platformFeeEnabled: z.boolean().optional(),
  platformFeePaise: z.number().int().min(0).max(100000).optional(),
  distanceFeeEnabled: z.boolean().optional(),
  distanceFeeFreeKm: z.number().finite().min(0).max(50).optional(),
  distanceFeePerKmPaise: z.number().int().min(0).max(100000).optional(),
  taxEnabled: z.boolean().optional(),
  taxRatePercent: z.number().finite().min(0).max(50).optional(),
  estimatedDurationMinutes: z.number().int().min(1).max(300).optional(),
  minDeliveryMinutes: z.number().int().min(1).max(300).optional(),
  maxDeliveryMinutes: z.number().int().min(1).max(360).optional(),
  prepTimeMinutes: z.number().int().min(0).max(180).optional(),
  perKmMinutes: z.number().finite().min(0).max(30).optional(),
  expressEnabled: z.boolean().optional(),
  expressLabel: z.string().trim().min(1).max(30).optional(),
  enforceOperatingHours: z.boolean().optional(),
  openingTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  closingTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  deliverySuspended: z.boolean().optional(),
  suspensionMessage: z.string().trim().max(300).optional().nullable(),
  instructionOptions: z.array(instructionOptionSchema).max(20).optional(),
  customNoteEnabled: z.boolean().optional(),
  customNotePlaceholder: z.string().trim().max(150).optional(),
  liveTrackingEnabled: z.boolean().optional(),
  locationUpdateIntervalSec: z.number().int().min(3).max(60).optional(),
  staleGpsThresholdSec: z.number().int().min(15).max(600).optional(),
  deliveryDelayThresholdMin: z.number().int().min(1).max(120).optional(),
  packingDurationMinutes: z.number().int().min(1).max(60).optional(),
  deliveryOtpEnabled: z.boolean().optional(),
  deliveryOtpExpiryMinutes: z.number().int().min(10).max(1440).optional(),
  allowCancelConfirmed: z.boolean().optional(),
  allowCancelPacking: z.boolean().optional(),
  allowCancelPacked: z.boolean().optional(),
  allowCustomerRatings: z.boolean().optional(),
  supportPhone: z.string().trim().max(30).optional().nullable(),
  supportEmail: z.string().trim().max(120).optional().nullable(),
  supportWhatsapp: z.string().trim().max(30).optional().nullable(),
  mapTileUrl: z.string().trim().max(400).optional().nullable(),
});

const deliveryZoneSchema = z.object({
  name: z.string().trim().min(2).max(100),
  storeName: z.string().trim().max(120).optional().nullable(),
  pincodes: z.array(z.string().trim().regex(/^\d{6}$/)).default([]),
  centerLat: z.number().finite().min(-90).max(90).optional().nullable(),
  centerLng: z.number().finite().min(-180).max(180).optional().nullable(),
  radiusKm: z.number().finite().min(0.5).max(100).optional().nullable(),
  deliveryFeePaise: z.number().int().min(0).max(100000).optional().nullable(),
  minOrderPaise: z.number().int().min(0).max(5000000).optional().nullable(),
  prepTimeMinutes: z.number().int().min(0).max(180).optional().nullable(),
  estimatedMinutes: z.number().int().min(1).max(300).optional().nullable(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
});

const serviceabilityCheckSchema = z.object({
  addressId: z.string().min(1).optional(),
  pincode: z.string().trim().regex(/^\d{5,6}$/).optional(),
  lat: z.number().finite().min(-90).max(90).optional().nullable(),
  lng: z.number().finite().min(-180).max(180).optional().nullable(),
});

const checkoutItemInputSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1).optional().nullable(),
  quantity: z.number().int().min(1).max(100),
});

const checkoutQuoteSchema = z.object({
  items: z.array(checkoutItemInputSchema).min(1),
  addressId: z.string().min(1).optional().nullable(),
  couponCode: z.string().trim().toUpperCase().optional().nullable(),
});

const saveSessionSchema = z.object({
  addressId: z.string().min(1).optional().nullable(),
  deliveryInstructions: z.array(z.string().trim().max(120)).max(20).optional(),
  deliveryNote: z.string().trim().max(300).optional().nullable(),
  couponCode: z.string().trim().toUpperCase().optional().nullable(),
});

const continueCheckoutSchema = z.object({
  items: z.array(checkoutItemInputSchema).min(1),
  addressId: z.string().min(1, 'Please select a delivery address'),
  deliveryInstructions: z.array(z.string().trim().max(120)).max(20).optional().default([]),
  deliveryNote: z.string().trim().max(300).optional().nullable(),
  couponCode: z.string().trim().toUpperCase().optional().nullable(),
});

@Injectable()
export class CheckoutService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly couponsService: CouponsService,
  ) {}

  async getOrCreateSettings(): Promise<DeliverySettingsDto> {
    let row = await this.prisma.deliverySettings.findUnique({
      where: { key: 'default' },
    });
    if (!row) {
      row = await this.prisma.deliverySettings.create({
        data: {
          key: 'default',
          instructionOptions: DEFAULT_INSTRUCTION_OPTIONS as unknown as Prisma.InputJsonValue,
        },
      });
    }
    return serializeDeliverySettings(row);
  }

  async getZones(includeInactive = true): Promise<DeliveryZoneDto[]> {
    const rows = await this.prisma.deliveryZone.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(serializeDeliveryZone);
  }

  async updateSettings(input: z.infer<typeof updateDeliverySettingsSchema>): Promise<DeliverySettingsDto> {
    const current = await this.getOrCreateSettings();
    const minM = input.minDeliveryMinutes ?? current.minDeliveryMinutes;
    const maxM = input.maxDeliveryMinutes ?? current.maxDeliveryMinutes;
    if (minM > maxM) {
      throw new BadRequestException('Minimum delivery time cannot exceed maximum delivery time');
    }

    const updated = await this.prisma.deliverySettings.update({
      where: { key: 'default' },
      data: {
        ...(input.storeName !== undefined ? { storeName: input.storeName } : {}),
        ...(input.storeLat !== undefined ? { storeLat: input.storeLat } : {}),
        ...(input.storeLng !== undefined ? { storeLng: input.storeLng } : {}),
        ...(input.restrictByPincode !== undefined ? { restrictByPincode: input.restrictByPincode } : {}),
        ...(input.serviceablePincodes !== undefined
          ? { serviceablePincodes: [...new Set(input.serviceablePincodes)] }
          : {}),
        ...(input.restrictByRadius !== undefined ? { restrictByRadius: input.restrictByRadius } : {}),
        ...(input.maxDeliveryRadiusKm !== undefined ? { maxDeliveryRadiusKm: input.maxDeliveryRadiusKm } : {}),
        ...(input.deliveryFeeEnabled !== undefined ? { deliveryFeeEnabled: input.deliveryFeeEnabled } : {}),
        ...(input.standardDeliveryFeePaise !== undefined
          ? { standardDeliveryFeePaise: input.standardDeliveryFeePaise }
          : {}),
        ...(input.freeDeliveryThresholdPaise !== undefined
          ? { freeDeliveryThresholdPaise: input.freeDeliveryThresholdPaise }
          : {}),
        ...(input.minOrderValuePaise !== undefined ? { minOrderValuePaise: input.minOrderValuePaise } : {}),
        ...(input.handlingFeeEnabled !== undefined ? { handlingFeeEnabled: input.handlingFeeEnabled } : {}),
        ...(input.handlingFeePaise !== undefined ? { handlingFeePaise: input.handlingFeePaise } : {}),
        ...(input.platformFeeEnabled !== undefined ? { platformFeeEnabled: input.platformFeeEnabled } : {}),
        ...(input.platformFeePaise !== undefined ? { platformFeePaise: input.platformFeePaise } : {}),
        ...(input.distanceFeeEnabled !== undefined ? { distanceFeeEnabled: input.distanceFeeEnabled } : {}),
        ...(input.distanceFeeFreeKm !== undefined ? { distanceFeeFreeKm: input.distanceFeeFreeKm } : {}),
        ...(input.distanceFeePerKmPaise !== undefined ? { distanceFeePerKmPaise: input.distanceFeePerKmPaise } : {}),
        ...(input.taxEnabled !== undefined ? { taxEnabled: input.taxEnabled } : {}),
        ...(input.taxRatePercent !== undefined ? { taxRatePercent: input.taxRatePercent } : {}),
        ...(input.estimatedDurationMinutes !== undefined
          ? { estimatedDurationMinutes: input.estimatedDurationMinutes }
          : {}),
        ...(input.minDeliveryMinutes !== undefined ? { minDeliveryMinutes: input.minDeliveryMinutes } : {}),
        ...(input.maxDeliveryMinutes !== undefined ? { maxDeliveryMinutes: input.maxDeliveryMinutes } : {}),
        ...(input.prepTimeMinutes !== undefined ? { prepTimeMinutes: input.prepTimeMinutes } : {}),
        ...(input.perKmMinutes !== undefined ? { perKmMinutes: input.perKmMinutes } : {}),
        ...(input.expressEnabled !== undefined ? { expressEnabled: input.expressEnabled } : {}),
        ...(input.expressLabel !== undefined ? { expressLabel: input.expressLabel } : {}),
        ...(input.enforceOperatingHours !== undefined
          ? { enforceOperatingHours: input.enforceOperatingHours }
          : {}),
        ...(input.openingTime !== undefined ? { openingTime: input.openingTime } : {}),
        ...(input.closingTime !== undefined ? { closingTime: input.closingTime } : {}),
        ...(input.deliverySuspended !== undefined ? { deliverySuspended: input.deliverySuspended } : {}),
        ...(input.suspensionMessage !== undefined ? { suspensionMessage: input.suspensionMessage } : {}),
        ...(input.instructionOptions !== undefined
          ? { instructionOptions: input.instructionOptions as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.customNoteEnabled !== undefined ? { customNoteEnabled: input.customNoteEnabled } : {}),
        ...(input.customNotePlaceholder !== undefined
          ? { customNotePlaceholder: input.customNotePlaceholder }
          : {}),
        ...(input.liveTrackingEnabled !== undefined ? { liveTrackingEnabled: input.liveTrackingEnabled } : {}),
        ...(input.locationUpdateIntervalSec !== undefined
          ? { locationUpdateIntervalSec: input.locationUpdateIntervalSec }
          : {}),
        ...(input.staleGpsThresholdSec !== undefined ? { staleGpsThresholdSec: input.staleGpsThresholdSec } : {}),
        ...(input.deliveryDelayThresholdMin !== undefined
          ? { deliveryDelayThresholdMin: input.deliveryDelayThresholdMin }
          : {}),
        ...(input.packingDurationMinutes !== undefined
          ? { packingDurationMinutes: input.packingDurationMinutes }
          : {}),
        ...(input.deliveryOtpEnabled !== undefined ? { deliveryOtpEnabled: input.deliveryOtpEnabled } : {}),
        ...(input.deliveryOtpExpiryMinutes !== undefined
          ? { deliveryOtpExpiryMinutes: input.deliveryOtpExpiryMinutes }
          : {}),
        ...(input.allowCancelConfirmed !== undefined ? { allowCancelConfirmed: input.allowCancelConfirmed } : {}),
        ...(input.allowCancelPacking !== undefined ? { allowCancelPacking: input.allowCancelPacking } : {}),
        ...(input.allowCancelPacked !== undefined ? { allowCancelPacked: input.allowCancelPacked } : {}),
        ...(input.allowCustomerRatings !== undefined ? { allowCustomerRatings: input.allowCustomerRatings } : {}),
        ...(input.supportPhone !== undefined ? { supportPhone: input.supportPhone } : {}),
        ...(input.supportEmail !== undefined ? { supportEmail: input.supportEmail } : {}),
        ...(input.supportWhatsapp !== undefined ? { supportWhatsapp: input.supportWhatsapp } : {}),
        ...(input.mapTileUrl !== undefined ? { mapTileUrl: input.mapTileUrl } : {}),
      },
    });
    return serializeDeliverySettings(updated);
  }

  async createZone(input: z.infer<typeof deliveryZoneSchema>): Promise<DeliveryZoneDto> {
    const created = await this.prisma.deliveryZone.create({
      data: {
        name: input.name,
        storeName: input.storeName ?? null,
        pincodes: [...new Set(input.pincodes)],
        centerLat: input.centerLat ?? null,
        centerLng: input.centerLng ?? null,
        radiusKm: input.radiusKm ?? null,
        deliveryFeePaise: input.deliveryFeePaise ?? null,
        minOrderPaise: input.minOrderPaise ?? null,
        prepTimeMinutes: input.prepTimeMinutes ?? null,
        estimatedMinutes: input.estimatedMinutes ?? null,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      },
    });
    return serializeDeliveryZone(created);
  }

  async updateZone(id: string, input: Partial<z.infer<typeof deliveryZoneSchema>>): Promise<DeliveryZoneDto> {
    const existing = await this.prisma.deliveryZone.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Delivery zone not found');
    const updated = await this.prisma.deliveryZone.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.storeName !== undefined ? { storeName: input.storeName } : {}),
        ...(input.pincodes !== undefined ? { pincodes: [...new Set(input.pincodes)] } : {}),
        ...(input.centerLat !== undefined ? { centerLat: input.centerLat } : {}),
        ...(input.centerLng !== undefined ? { centerLng: input.centerLng } : {}),
        ...(input.radiusKm !== undefined ? { radiusKm: input.radiusKm } : {}),
        ...(input.deliveryFeePaise !== undefined ? { deliveryFeePaise: input.deliveryFeePaise } : {}),
        ...(input.minOrderPaise !== undefined ? { minOrderPaise: input.minOrderPaise } : {}),
        ...(input.prepTimeMinutes !== undefined ? { prepTimeMinutes: input.prepTimeMinutes } : {}),
        ...(input.estimatedMinutes !== undefined ? { estimatedMinutes: input.estimatedMinutes } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });
    return serializeDeliveryZone(updated);
  }

  async deleteZone(id: string) {
    const existing = await this.prisma.deliveryZone.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Delivery zone not found');
    await this.prisma.deliveryZone.delete({ where: { id } });
    return { deleted: true };
  }

  async checkServiceability(
    userId: string | null,
    input: z.infer<typeof serviceabilityCheckSchema>,
  ): Promise<ServiceabilityResultDto> {
    const [settings, zones] = await Promise.all([
      this.getOrCreateSettings(),
      this.getZones(false),
    ]);

    let target: { pincode?: string | null; lat?: number | null; lng?: number | null } = {
      pincode: input.pincode,
      lat: input.lat,
      lng: input.lng,
    };

    if (input.addressId && userId) {
      const addr = await this.prisma.customerAddress.findFirst({
        where: { id: input.addressId, userId },
      });
      if (!addr) {
        throw new BadRequestException('Selected address not found');
      }
      target = { pincode: addr.pincode, lat: addr.lat, lng: addr.lng };
    }

    return evaluateServiceability(settings, zones, target);
  }

  async getSession(userId: string): Promise<CheckoutSessionDto> {
    const session = await this.prisma.checkoutSession.findUnique({
      where: { userId },
    });
    if (!session) {
      return {
        addressId: null,
        deliveryInstructions: [],
        deliveryNote: null,
        couponCode: null,
        validatedAt: null,
        quotedTotalPaise: null,
        estimatedDeliveryMinutes: null,
        estimatedArrivalAt: null,
      };
    }
    return {
      addressId: session.addressId,
      deliveryInstructions: session.deliveryInstructions ?? [],
      deliveryNote: session.deliveryNote ?? null,
      couponCode: session.couponCode ?? null,
      validatedAt: session.validatedAt?.toISOString() ?? null,
      quotedTotalPaise: session.quotedTotalPaise ?? null,
      estimatedDeliveryMinutes: session.estimatedDeliveryMinutes ?? null,
      estimatedArrivalAt: session.estimatedArrivalAt?.toISOString() ?? null,
    };
  }

  async saveSession(userId: string, input: z.infer<typeof saveSessionSchema>): Promise<CheckoutSessionDto> {
    const settings = await this.getOrCreateSettings();

    if (input.addressId) {
      const owns = await this.prisma.customerAddress.findFirst({
        where: { id: input.addressId, userId },
        select: { id: true },
      });
      if (!owns) {
        throw new BadRequestException('Selected address does not belong to your account');
      }
    }

    const sanitizedInstructions =
      input.deliveryInstructions !== undefined
        ? resolveInstructionConflicts(input.deliveryInstructions, settings.instructionOptions)
        : undefined;

    const note =
      input.deliveryNote !== undefined
        ? settings.customNoteEnabled
          ? input.deliveryNote?.trim() || null
          : null
        : undefined;

    const saved = await this.prisma.checkoutSession.upsert({
      where: { userId },
      create: {
        userId,
        addressId: input.addressId ?? null,
        deliveryInstructions: sanitizedInstructions ?? [],
        deliveryNote: note ?? null,
        couponCode: input.couponCode?.trim() || null,
      },
      update: {
        ...(input.addressId !== undefined ? { addressId: input.addressId } : {}),
        ...(sanitizedInstructions !== undefined ? { deliveryInstructions: sanitizedInstructions } : {}),
        ...(note !== undefined ? { deliveryNote: note } : {}),
        ...(input.couponCode !== undefined ? { couponCode: input.couponCode?.trim() || null } : {}),
      },
    });

    return {
      addressId: saved.addressId,
      deliveryInstructions: saved.deliveryInstructions ?? [],
      deliveryNote: saved.deliveryNote ?? null,
      couponCode: saved.couponCode ?? null,
      validatedAt: saved.validatedAt?.toISOString() ?? null,
      quotedTotalPaise: saved.quotedTotalPaise ?? null,
      estimatedDeliveryMinutes: saved.estimatedDeliveryMinutes ?? null,
      estimatedArrivalAt: saved.estimatedArrivalAt?.toISOString() ?? null,
    };
  }

  async calculateQuote(
    userId: string,
    input: z.infer<typeof checkoutQuoteSchema>,
  ): Promise<CheckoutQuoteDto> {
    const [settings, zones] = await Promise.all([
      this.getOrCreateSettings(),
      this.getZones(false),
    ]);

    let serviceability: ServiceabilityResultDto | null = null;
    const blockingReasons: string[] = [];

    if (input.addressId) {
      const addr = await this.prisma.customerAddress.findFirst({
        where: { id: input.addressId, userId },
      });
      if (!addr) {
        blockingReasons.push('Selected delivery address was not found.');
      } else {
        serviceability = evaluateServiceability(settings, zones, {
          pincode: addr.pincode,
          lat: addr.lat,
          lng: addr.lng,
        });
        if (!serviceability.serviceable && serviceability.reason) {
          blockingReasons.push(serviceability.reason);
        }
      }
    } else {
      blockingReasons.push('Please select a delivery address.');
    }

    // Consolidate duplicate (productId, variantId) lines
    const qtyByKey = new Map<string, { productId: string; variantId: string | null; quantity: number }>();
    for (const item of input.items) {
      const vId = item.variantId?.trim() || null;
      const key = `${item.productId}::${vId ?? 'default'}`;
      const existing = qtyByKey.get(key);
      if (existing) {
        existing.quantity += item.quantity;
      } else {
        qtyByKey.set(key, { productId: item.productId, variantId: vId, quantity: item.quantity });
      }
    }

    const productIds = [...new Set([...qtyByKey.values()].map((i) => i.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      include: {
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        variants: { orderBy: { sortOrder: 'asc' } },
      },
    });
    const productById = new Map(products.map((p) => [p.id, p]));

    const quoteItems: CheckoutQuoteItemDto[] = [];
    let itemTotalPaise = 0;
    let mrpTotalPaise = 0;
    let hasUnavailableItems = false;

    for (const line of qtyByKey.values()) {
      const product = productById.get(line.productId);
      if (!product || !product.isActive) {
        hasUnavailableItems = true;
        quoteItems.push({
          productId: line.productId,
          variantId: line.variantId,
          variantLabel: null,
          productName: product?.name ?? 'Unavailable Item',
          productImage: product?.images[0]?.url ?? null,
          quantity: line.quantity,
          unitPricePaise: 0,
          mrpPaise: 0,
          lineTotalPaise: 0,
          lineMrpTotalPaise: 0,
          availableStock: 0,
          isAvailable: false,
          issue: 'This product is no longer available.',
        });
        continue;
      }

      const variant = line.variantId
        ? product.variants.find((v) => v.id === line.variantId)
        : null;

      if (line.variantId && (!variant || !variant.isAvailable)) {
        hasUnavailableItems = true;
        quoteItems.push({
          productId: product.id,
          variantId: line.variantId,
          variantLabel: variant ? `${variant.packSize}${variant.unit ? ` ${variant.unit}` : ''}`.trim() : null,
          productName: product.name,
          productImage: variant?.image ?? product.images[0]?.url ?? null,
          quantity: line.quantity,
          unitPricePaise: variant?.pricePaise ?? product.pricePaise,
          mrpPaise: variant?.mrpPaise ?? product.mrpPaise,
          lineTotalPaise: 0,
          lineMrpTotalPaise: 0,
          availableStock: 0,
          isAvailable: false,
          issue: 'Selected pack size is currently unavailable.',
        });
        continue;
      }

      const stock = variant ? variant.stock : product.stock;
      const unitPricePaise = variant ? variant.pricePaise : product.pricePaise;
      const mrpPaise = Math.max(unitPricePaise, variant ? variant.mrpPaise : product.mrpPaise);
      const isAvailable = stock >= line.quantity;
      if (!isAvailable) {
        hasUnavailableItems = true;
      }
      const lineTotalPaise = unitPricePaise * line.quantity;
      const lineMrpTotalPaise = mrpPaise * line.quantity;
      if (isAvailable) {
        itemTotalPaise += lineTotalPaise;
        mrpTotalPaise += lineMrpTotalPaise;
      }

      quoteItems.push({
        productId: product.id,
        variantId: variant?.id ?? null,
        variantLabel: variant
          ? `${variant.packSize}${variant.unit ? ` ${variant.unit}` : ''}`.trim()
          : product.packSize || product.weight || null,
        productName: product.name,
        productImage: variant?.image ?? product.images[0]?.url ?? null,
        quantity: line.quantity,
        unitPricePaise,
        mrpPaise,
        lineTotalPaise,
        lineMrpTotalPaise,
        availableStock: stock,
        isAvailable,
        issue: isAvailable
          ? null
          : stock === 0
            ? 'Out of stock'
            : `Only ${stock} left in stock`,
      });
    }

    if (hasUnavailableItems) {
      blockingReasons.push('One or more items in your cart are unavailable or exceed stock.');
    }

    let couponCode: string | null = null;
    let couponError: string | null = null;
    let couponDiscountPaise = 0;

    if (input.couponCode?.trim() && itemTotalPaise > 0) {
      try {
        const result = await this.couponsService.computeDiscountPaise(
          input.couponCode.trim(),
          itemTotalPaise,
          productIds,
        );
        couponCode = result.code;
        couponDiscountPaise = result.discountPaise;
      } catch (err) {
        couponError = (err as Error).message || 'Coupon is no longer valid for this order.';
      }
    }

    const totals = calculateDynamicCheckoutTotals(
      settings,
      serviceability,
      itemTotalPaise,
      mrpTotalPaise,
      couponDiscountPaise,
    );

    if (!totals.meetsMinOrder && itemTotalPaise > 0) {
      blockingReasons.push(
        `Minimum order value is ₹${Math.round(totals.minOrderValuePaise / 100)}.`,
      );
    }

    return {
      serviceability,
      items: quoteItems,
      hasUnavailableItems,
      couponCode,
      couponError,
      ...totals,
      canProceed: blockingReasons.length === 0 && quoteItems.length > 0 && itemTotalPaise > 0,
      blockingReasons,
    };
  }

  async continueCheckout(userId: string, input: z.infer<typeof continueCheckoutSchema>) {
    const quote = await this.calculateQuote(userId, {
      items: input.items,
      addressId: input.addressId,
      couponCode: input.couponCode,
    });

    if (!quote.canProceed) {
      throw new BadRequestException(quote.blockingReasons[0] || 'Checkout validation failed');
    }

    const settings = await this.getOrCreateSettings();
    const deliveryInstructions = resolveInstructionConflicts(
      input.deliveryInstructions ?? [],
      settings.instructionOptions,
    );
    const deliveryNote = settings.customNoteEnabled ? input.deliveryNote?.trim() || null : null;

    const session = await this.prisma.checkoutSession.upsert({
      where: { userId },
      create: {
        userId,
        addressId: input.addressId,
        deliveryInstructions,
        deliveryNote,
        couponCode: quote.couponCode ?? null,
        validatedAt: new Date(),
        quotedTotalPaise: quote.grandTotalPaise,
        estimatedDeliveryMinutes: quote.serviceability?.estimatedMinutes ?? null,
        estimatedArrivalAt: quote.serviceability?.estimatedArrivalAt
          ? new Date(quote.serviceability.estimatedArrivalAt)
          : null,
      },
      update: {
        addressId: input.addressId,
        deliveryInstructions,
        deliveryNote,
        couponCode: quote.couponCode ?? null,
        validatedAt: new Date(),
        quotedTotalPaise: quote.grandTotalPaise,
        estimatedDeliveryMinutes: quote.serviceability?.estimatedMinutes ?? null,
        estimatedArrivalAt: quote.serviceability?.estimatedArrivalAt
          ? new Date(quote.serviceability.estimatedArrivalAt)
          : null,
      },
    });

    return {
      session: {
        addressId: session.addressId,
        deliveryInstructions: session.deliveryInstructions,
        deliveryNote: session.deliveryNote,
        couponCode: session.couponCode,
        validatedAt: session.validatedAt?.toISOString() ?? null,
        quotedTotalPaise: session.quotedTotalPaise,
        estimatedDeliveryMinutes: session.estimatedDeliveryMinutes,
        estimatedArrivalAt: session.estimatedArrivalAt?.toISOString() ?? null,
      } satisfies CheckoutSessionDto,
      quote,
    };
  }
}

@ApiTags('Checkout & Delivery')
@Controller()
export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  @Public()
  @Get('checkout/settings')
  @ApiOperation({ summary: 'Get active delivery & checkout settings for storefront' })
  async getPublicSettings() {
    const settings = await this.checkoutService.getOrCreateSettings();
    return { success: true, settings };
  }

  @Get('checkout/session')
  @Roles(USER_ROLES.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get saved checkout session for current customer' })
  async getSession(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, session: await this.checkoutService.getSession(user.id) };
  }

  @Put('checkout/session')
  @Roles(USER_ROLES.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Persist draft checkout selections (address, instructions, note)' })
  async saveSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(saveSessionSchema)) body: z.infer<typeof saveSessionSchema>,
  ) {
    return { success: true, session: await this.checkoutService.saveSession(user.id, body) };
  }

  @Public()
  @Post('checkout/serviceability-check')
  @ApiOperation({ summary: 'Public delivery serviceability check by pincode or coordinates' })
  async checkPublicServiceability(
    @Body(new ZodValidationPipe(serviceabilityCheckSchema))
    body: z.infer<typeof serviceabilityCheckSchema>,
  ) {
    const result = await this.checkoutService.checkServiceability(null, {
      pincode: body.pincode,
      lat: body.lat,
      lng: body.lng,
    });
    return { success: true, result };
  }

  @Post('checkout/serviceability')
  @Roles(USER_ROLES.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Validate delivery serviceability and ETA for an address or coordinates' })
  async checkServiceability(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(serviceabilityCheckSchema))
    body: z.infer<typeof serviceabilityCheckSchema>,
  ) {
    const result = await this.checkoutService.checkServiceability(user.id, body);
    return { success: true, result };
  }

  @Post('checkout/quote')
  @Roles(USER_ROLES.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Calculate authoritative server-side checkout quote' })
  async quote(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(checkoutQuoteSchema)) body: z.infer<typeof checkoutQuoteSchema>,
  ) {
    const quote = await this.checkoutService.calculateQuote(user.id, body);
    return { success: true, quote };
  }

  @Post('checkout/continue')
  @Roles(USER_ROLES.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Validate checkout and persist session before navigating to /payment' })
  async continueToPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(continueCheckoutSchema))
    body: z.infer<typeof continueCheckoutSchema>,
  ) {
    const res = await this.checkoutService.continueCheckout(user.id, body);
    return { success: true, ...res };
  }

  // ---- Admin endpoints ----

  @Get('admin/delivery-settings')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get admin delivery settings' })
  async adminGetSettings() {
    const [settings, zones] = await Promise.all([
      this.checkoutService.getOrCreateSettings(),
      this.checkoutService.getZones(true),
    ]);
    return { success: true, settings, zones };
  }

  @Patch('admin/delivery-settings')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update admin delivery settings' })
  async adminUpdateSettings(
    @Body(new ZodValidationPipe(updateDeliverySettingsSchema))
    body: z.infer<typeof updateDeliverySettingsSchema>,
  ) {
    const settings = await this.checkoutService.updateSettings(body);
    return { success: true, settings };
  }

  @Get('admin/delivery-zones')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all delivery zones' })
  async adminListZones() {
    return { success: true, zones: await this.checkoutService.getZones(true) };
  }

  @Post('admin/delivery-zones')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create delivery zone' })
  async adminCreateZone(
    @Body(new ZodValidationPipe(deliveryZoneSchema)) body: z.infer<typeof deliveryZoneSchema>,
  ) {
    return { success: true, zone: await this.checkoutService.createZone(body) };
  }

  @Patch('admin/delivery-zones/:id')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update delivery zone' })
  async adminUpdateZone(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(deliveryZoneSchema.partial()))
    body: Partial<z.infer<typeof deliveryZoneSchema>>,
  ) {
    return { success: true, zone: await this.checkoutService.updateZone(id, body) };
  }

  @Delete('admin/delivery-zones/:id')
  @Roles(USER_ROLES.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete delivery zone' })
  async adminDeleteZone(@Param('id') id: string) {
    return { success: true, ...(await this.checkoutService.deleteZone(id)) };
  }
}

@Module({
  imports: [CouponsModule],
  controllers: [CheckoutController],
  providers: [CheckoutService],
  exports: [CheckoutService],
})
export class CheckoutModule {}
