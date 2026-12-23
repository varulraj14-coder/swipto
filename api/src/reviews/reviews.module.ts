import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OrderStatus } from '../shared/database';
import { USER_ROLES } from '../shared/constants';
import { createReviewSchema, moderateReviewSchema } from '../shared/validation';
import { PrismaService } from '../prisma/prisma.module';
import { CurrentUser, Public, Roles, type AuthenticatedUser } from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { serializeReview } from '../common/serializers';

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  private async recalcProductRating(
    tx: Pick<PrismaService, 'review' | 'product'>,
    productId: string,
  ) {
    const agg = await tx.review.aggregate({
      where: { productId, isApproved: true },
      _avg: { rating: true },
      _count: { rating: true },
    });
    const ratingAvg = Number((agg._avg.rating ?? 0).toFixed(1));
    const ratingCount = agg._count.rating;
    await tx.product.update({
      where: { id: productId },
      data: { ratingAvg, ratingCount },
    });
    return { avg: ratingAvg, count: ratingCount };
  }

  async listByProduct(productId: string) {
    const reviews = await this.prisma.review.findMany({
      where: { productId, isApproved: true },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return reviews.map(serializeReview);
  }

  async canReview(userId: string, productId: string) {
    const [existing, deliveredOrder] = await Promise.all([
      this.prisma.review.findUnique({
        where: { userId_productId: { userId, productId } },
      }),
      this.prisma.order.findFirst({
        where: {
          customerId: userId,
          status: OrderStatus.DELIVERED,
          items: { some: { productId } },
        },
        select: { id: true },
      }),
    ]);
    return {
      hasReviewed: Boolean(existing),
      isVerifiedPurchase: Boolean(deliveredOrder),
      canReview: Boolean(deliveredOrder) && !existing,
    };
  }

  async addReview(
    userId: string,
    productId: string,
    input: { rating: number; comment: string },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: productId } });
      if (!product) throw new NotFoundException('Product not found');

      const existing = await tx.review.findUnique({
        where: { userId_productId: { userId, productId } },
      });
      if (existing) {
        throw new ConflictException('You have already reviewed this product');
      }

      const deliveredOrder = await tx.order.findFirst({
        where: {
          customerId: userId,
          status: OrderStatus.DELIVERED,
          items: { some: { productId } },
        },
        select: { id: true },
      });
      if (!deliveredOrder) {
        throw new ForbiddenException('Only verified purchasers can submit a review for this product');
      }

      if (input.rating < 1 || input.rating > 5) {
        throw new BadRequestException('Rating must be between 1 and 5');
      }

      const review = await tx.review.create({
        data: {
          userId,
          productId,
          rating: input.rating,
          comment: input.comment,
          isVerifiedPurchase: true,
          isApproved: true,
        },
        include: { user: { select: { name: true } } },
      });

      const rating = await this.recalcProductRating(tx, productId);

      return {
        review: serializeReview(review),
        rating,
      };
    });
  }

  async listAdmin(status?: string) {
    const where =
      status === 'pending' || status === 'hidden'
        ? { isApproved: false }
        : status === 'approved'
          ? { isApproved: true }
          : {};
    const reviews = await this.prisma.review.findMany({
      where,
      include: {
        user: { select: { name: true } },
        product: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return reviews.map(serializeReview);
  }

  async moderate(reviewId: string, isApproved: boolean) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.review.findUnique({ where: { id: reviewId } });
      if (!existing) throw new NotFoundException('Review not found');

      const updated = await tx.review.update({
        where: { id: reviewId },
        data: { isApproved, moderatedAt: new Date() },
        include: {
          user: { select: { name: true } },
          product: { select: { name: true } },
        },
      });
      await this.recalcProductRating(tx, existing.productId);
      return serializeReview(updated);
    });
  }

  async deleteAdmin(reviewId: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.review.findUnique({ where: { id: reviewId } });
      if (!existing) throw new NotFoundException('Review not found');
      await tx.review.delete({ where: { id: reviewId } });
      await this.recalcProductRating(tx, existing.productId);
    });
  }
}

@ApiTags('Reviews')
@Controller('products/:id')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get('reviews')
  @ApiOperation({ summary: 'Get approved reviews for a product' })
  async list(@Param('id') productId: string) {
    return { success: true, reviews: await this.reviewsService.listByProduct(productId) };
  }

  @Get('can-review')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Check whether the authenticated user can review this product' })
  async canReview(@CurrentUser() user: AuthenticatedUser, @Param('id') productId: string) {
    return { success: true, ...(await this.reviewsService.canReview(user.id, productId)) };
  }

  @Post('review')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add a verified-purchase product review' })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') productId: string,
    @Body(new ZodValidationPipe(createReviewSchema)) body: { rating: number; comment: string },
  ) {
    const result = await this.reviewsService.addReview(user.id, productId, body);
    return { success: true, ...result };
  }
}

@ApiTags('Admin Reviews')
@ApiBearerAuth()
@Roles(USER_ROLES.ADMIN)
@Controller('admin/reviews')
export class AdminReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get()
  @ApiOperation({ summary: 'List all reviews for admin moderation' })
  async list(@Query('status') status?: string) {
    return { success: true, reviews: await this.reviewsService.listAdmin(status) };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Approve or hide a review (admin)' })
  async moderate(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(moderateReviewSchema)) body: { isApproved: boolean },
  ) {
    return { success: true, review: await this.reviewsService.moderate(id, body.isApproved) };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a review (admin)' })
  async remove(@Param('id') id: string) {
    await this.reviewsService.deleteAdmin(id);
    return { success: true, message: 'Review deleted' };
  }
}

@Module({
  controllers: [ReviewsController, AdminReviewsController],
  providers: [ReviewsService],
  exports: [ReviewsService],
})
export class ReviewsModule {}
