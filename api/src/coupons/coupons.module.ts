import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CouponDiscountType, paiseToRupees, rupeesToPaise } from '../shared/database';
import { USER_ROLES } from '../shared/constants';
import { createCouponSchema, validateCouponSchema } from '../shared/validation';
import { PrismaService } from '../prisma/prisma.module';
import { Roles } from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { serializeCoupon } from '../common/serializers';

@Injectable()
export class CouponsService {
  constructor(private readonly prisma: PrismaService) {}

  async computeDiscountPaise(
    code: string,
    orderSubtotalPaise: number,
    productIds?: string[],
  ): Promise<{
    couponId: string;
    code: string;
    discountPaise: number;
  }> {
    const normalized = code.trim().toUpperCase();
    const coupon = await this.prisma.coupon.findUnique({
      where: { code: normalized },
      include: { productOffers: true },
    });

    const now = new Date();
    if (!coupon || !coupon.isActive || coupon.expiresAt < now) {
      throw new NotFoundException('Invalid or expired coupon');
    }

    if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
      throw new BadRequestException('Coupon usage limit reached');
    }

    // If this coupon is scoped to specific products via ProductOffer records, enforce eligibility
    const scopedOffers = coupon.productOffers.filter((o) => Boolean(o.productId));
    if (scopedOffers.length > 0 && productIds && productIds.length > 0) {
      const validOffers = scopedOffers.filter(
        (o) =>
          o.isActive &&
          (!o.startsAt || o.startsAt <= now) &&
          (!o.endsAt || o.endsAt >= now),
      );
      if (validOffers.length === 0) {
        throw new BadRequestException('This offer is not currently active');
      }
      const eligibleIds = new Set(validOffers.map((o) => o.productId as string));
      const hasEligible = productIds.some((id) => eligibleIds.has(id));
      if (!hasEligible) {
        throw new BadRequestException('This coupon is not applicable to the items in your cart');
      }
    }

    if (orderSubtotalPaise < coupon.minOrderPaise) {
      throw new BadRequestException(
        `Minimum order amount for this coupon is ₹${paiseToRupees(coupon.minOrderPaise)}`,
      );
    }

    let discountPaise = 0;
    if (coupon.discountType === CouponDiscountType.PERCENTAGE) {
      discountPaise = Math.round((orderSubtotalPaise * coupon.discountValue) / 100);
      if (coupon.maxDiscountPaise !== null) {
        discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
      }
    } else {
      discountPaise = rupeesToPaise(coupon.discountValue);
    }

    discountPaise = Math.min(orderSubtotalPaise, Math.max(0, discountPaise));

    return {
      couponId: coupon.id,
      code: coupon.code,
      discountPaise,
    };
  }

  async validateCoupon(code: string, orderAmountRupees: number, productIds?: string[]) {
    const subtotalPaise = rupeesToPaise(orderAmountRupees);
    const result = await this.computeDiscountPaise(code, subtotalPaise, productIds);
    return {
      code: result.code,
      discount: paiseToRupees(result.discountPaise),
      discountPaise: result.discountPaise,
      message: 'Coupon applied successfully',
    };
  }

  async listAdmin() {
    const coupons = await this.prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } });
    return coupons.map(serializeCoupon);
  }

  async createAdmin(input: {
    code: string;
    discountType: 'PERCENTAGE' | 'FIXED';
    discountValue: number;
    minOrderValue: number;
    maxDiscountAmount?: number;
    maxUses?: number;
    expiresAt: string;
    isActive: boolean;
  }) {
    const existing = await this.prisma.coupon.findUnique({ where: { code: input.code } });
    if (existing) throw new ConflictException('Coupon code already exists');

    const created = await this.prisma.coupon.create({
      data: {
        code: input.code,
        discountType:
          input.discountType === 'PERCENTAGE'
            ? CouponDiscountType.PERCENTAGE
            : CouponDiscountType.FIXED,
        discountValue: input.discountValue,
        minOrderPaise: rupeesToPaise(input.minOrderValue),
        maxDiscountPaise:
          input.maxDiscountAmount !== undefined ? rupeesToPaise(input.maxDiscountAmount) : null,
        maxUses: input.maxUses ?? null,
        expiresAt: new Date(input.expiresAt),
        isActive: input.isActive,
      },
    });
    return serializeCoupon(created);
  }

  async deleteAdmin(id: string) {
    await this.prisma.coupon.delete({ where: { id } });
  }
}

@ApiTags('Coupons')
@ApiBearerAuth()
@Controller('coupons')
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Post('validate')
  @ApiOperation({ summary: 'Validate a coupon code against order subtotal' })
  async validate(
    @Body(new ZodValidationPipe(validateCouponSchema))
    body: { code: string; orderAmount: number; productIds?: string[] },
  ) {
    const result = await this.couponsService.validateCoupon(body.code, body.orderAmount, body.productIds);
    return { success: true, ...result };
  }

  @Get('admin')
  @Roles(USER_ROLES.ADMIN)
  @ApiOperation({ summary: 'List all coupons (admin)' })
  async listAdmin() {
    return { success: true, coupons: await this.couponsService.listAdmin() };
  }

  @Post('admin')
  @Roles(USER_ROLES.ADMIN)
  @ApiOperation({ summary: 'Create coupon (admin)' })
  async createAdmin(
    @Body(new ZodValidationPipe(createCouponSchema))
    body: {
      code: string;
      discountType: 'PERCENTAGE' | 'FIXED';
      discountValue: number;
      minOrderValue: number;
      maxDiscountAmount?: number;
      maxUses?: number;
      expiresAt: string;
      isActive: boolean;
    },
  ) {
    return { success: true, coupon: await this.couponsService.createAdmin(body) };
  }

  @Delete('admin/:id')
  @Roles(USER_ROLES.ADMIN)
  @ApiOperation({ summary: 'Delete coupon (admin)' })
  async remove(@Param('id') id: string) {
    await this.couponsService.deleteAdmin(id);
    return { success: true, message: 'Coupon deleted' };
  }
}

@Module({
  controllers: [CouponsController],
  providers: [CouponsService],
  exports: [CouponsService],
})
export class CouponsModule {}
