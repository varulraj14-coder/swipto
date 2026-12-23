import { BadRequestException, Body, Controller, HttpCode, HttpStatus, Injectable, Module, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { validateCartSchema } from '../shared/validation';
import { PrismaService } from '../prisma/prisma.module';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async validateItems(items: Array<{ productId: string; variantId?: string | null; quantity: number }>) {
    const productIds = [...new Set(items.map((i) => i.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, isActive: true },
      include: { variants: true },
    });
    const byId = new Map(products.map((p) => [p.id, p]));

    const errors: Array<{
      id: string;
      variantId?: string | null;
      name?: string;
      requested?: number;
      available?: number;
      message: string;
    }> = [];

    for (const item of items) {
      const product = byId.get(item.productId);
      if (!product) {
        errors.push({ id: item.productId, variantId: item.variantId, message: 'Product not found or inactive' });
        continue;
      }
      if (item.variantId) {
        const variant = product.variants.find((v) => v.id === item.variantId);
        if (!variant || !variant.isAvailable) {
          errors.push({
            id: item.productId,
            variantId: item.variantId,
            name: product.name,
            message: `Selected pack size for ${product.name} is unavailable`,
          });
          continue;
        }
        if (variant.stock < item.quantity) {
          errors.push({
            id: item.productId,
            variantId: item.variantId,
            name: `${product.name} (${variant.packSize})`,
            requested: item.quantity,
            available: variant.stock,
            message: `Only ${variant.stock} units of ${product.name} (${variant.packSize}) available`,
          });
        }
      } else if (product.stock < item.quantity) {
        errors.push({
          id: item.productId,
          name: product.name,
          requested: item.quantity,
          available: product.stock,
          message: `Only ${product.stock} units of ${product.name} available`,
        });
      }
    }

    if (errors.length > 0) {
      throw new BadRequestException({
        message: errors[0].message,
        errors,
      });
    }

    return { success: true, message: 'All items in stock' };
  }
}

@ApiTags('Cart')
@ApiBearerAuth()
@Controller('cart')
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @HttpCode(HttpStatus.OK)
  @Post('validate')
  @ApiOperation({ summary: 'Validate cart items and available stock' })
  async validate(
    @Body(new ZodValidationPipe(validateCartSchema))
    body: { items: Array<{ productId: string; variantId?: string | null; quantity: number }> },
  ) {
    return this.cartService.validateItems(body.items);
  }
}

@Module({
  controllers: [CartController],
  providers: [CartService],
  exports: [CartService],
})
export class CartModule {}
