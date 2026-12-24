import {
  Body,
  Controller,
  Delete,
  Get,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Injectable,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { addressSchema, updateProfileSchema } from '../shared/validation';
import { PrismaService } from '../prisma/prisma.module';
import { CurrentUser, type AuthenticatedUser } from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { serializeProduct, serializeUser } from '../common/serializers';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] },
        wishlistItems: true,
        deliveryProfile: true,
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return serializeUser(user);
  }

  async updateProfile(userId: string, data: { name?: string; phone?: string; avatar?: string }) {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.avatar !== undefined ? { avatar: data.avatar } : {}),
      },
    });
    return this.getProfile(userId);
  }

  async addAddress(
    userId: string,
    input: {
      label: string;
      recipientName?: string | null;
      houseNo?: string | null;
      floor?: string | null;
      buildingName?: string | null;
      street: string;
      area?: string | null;
      landmark?: string | null;
      city: string;
      state?: string | null;
      pincode: string;
      phone?: string | null;
      formattedAddress?: string | null;
      lat?: number | null;
      lng?: number | null;
      locationAccuracy?: number | null;
      locationSource?: string | null;
      confirmedAt?: string | null;
      isDefault: boolean;
    },
  ) {
    await this.prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.customerAddress.updateMany({ where: { userId }, data: { isDefault: false } });
      }
      await tx.customerAddress.create({
        data: {
          userId,
          label: input.label,
          recipientName: input.recipientName || null,
          houseNo: input.houseNo || null,
          floor: input.floor || null,
          buildingName: input.buildingName || null,
          street: input.street,
          area: input.area || null,
          landmark: input.landmark || null,
          city: input.city,
          state: input.state || null,
          pincode: input.pincode,
          phone: input.phone || null,
          formattedAddress: input.formattedAddress || null,
          lat: input.lat ?? null,
          lng: input.lng ?? null,
          locationAccuracy: input.locationAccuracy ?? null,
          locationSource: input.locationSource || null,
          confirmedAt: input.confirmedAt ? new Date(input.confirmedAt) : input.lat != null && input.lng != null ? new Date() : null,
          isDefault: input.isDefault,
        } as never,
      });
    });
    return this.getProfile(userId);
  }

  async editAddress(
    userId: string,
    id: string,
    data: {
      label: string;
      recipientName?: string | null;
      houseNo?: string | null;
      floor?: string | null;
      buildingName?: string | null;
      street: string;
      area?: string | null;
      landmark?: string | null;
      city: string;
      state?: string | null;
      pincode: string;
      phone?: string | null;
      formattedAddress?: string | null;
      lat?: number | null;
      lng?: number | null;
      locationAccuracy?: number | null;
      locationSource?: string | null;
      confirmedAt?: string | null;
      isDefault?: boolean;
    },
  ) {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.customerAddress.findFirst({ where: { id, userId } });
      if (!existing) throw new NotFoundException('Address not found');
      if (data.isDefault) {
        await tx.customerAddress.updateMany({ where: { userId }, data: { isDefault: false } });
      }
      await tx.customerAddress.update({
        where: { id },
        data: {
          label: data.label,
          recipientName: data.recipientName !== undefined ? data.recipientName || null : existing.recipientName,
          houseNo: data.houseNo !== undefined ? data.houseNo || null : existing.houseNo,
          ...(data.floor !== undefined ? { floor: data.floor || null } : {}),
          buildingName: data.buildingName !== undefined ? data.buildingName || null : existing.buildingName,
          street: data.street,
          area: data.area !== undefined ? data.area || null : existing.area,
          landmark: data.landmark !== undefined ? data.landmark || null : existing.landmark,
          city: data.city,
          state: data.state !== undefined ? data.state || null : existing.state,
          pincode: data.pincode,
          phone: data.phone !== undefined ? data.phone || null : existing.phone,
          ...(data.formattedAddress !== undefined ? { formattedAddress: data.formattedAddress || null } : {}),
          ...(data.lat !== undefined ? { lat: data.lat } : {}),
          ...(data.lng !== undefined ? { lng: data.lng } : {}),
          ...(data.locationAccuracy !== undefined ? { locationAccuracy: data.locationAccuracy } : {}),
          ...(data.locationSource !== undefined ? { locationSource: data.locationSource || null } : {}),
          ...(data.confirmedAt !== undefined ? { confirmedAt: data.confirmedAt ? new Date(data.confirmedAt) : null } : {}),
          ...(data.isDefault !== undefined ? { isDefault: data.isDefault } : {}),
        } as never,
      });
    });
    return this.getProfile(userId);
  }

  async deleteAddress(userId: string, addressId: string) {
    const existing = await this.prisma.customerAddress.findFirst({
      where: { id: addressId, userId },
    });
    if (!existing) throw new NotFoundException('Address not found');
    await this.prisma.customerAddress.delete({ where: { id: addressId } });
    return this.getProfile(userId);
  }

  async setDefaultAddress(userId: string, addressId: string) {
    const existing = await this.prisma.customerAddress.findFirst({
      where: { id: addressId, userId },
    });
    if (!existing) throw new NotFoundException('Address not found');

    await this.prisma.$transaction([
      this.prisma.customerAddress.updateMany({ where: { userId }, data: { isDefault: false } }),
      this.prisma.customerAddress.update({ where: { id: addressId }, data: { isDefault: true } }),
    ]);
    return this.getProfile(userId);
  }

  async getWishlist(userId: string) {
    const items = await this.prisma.wishlistItem.findMany({
      where: { userId },
      include: {
        product: {
          include: { category: true, images: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return items.map((item) => serializeProduct(item.product));
  }

  async toggleWishlist(userId: string, productId: string) {
    const product = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw new NotFoundException('Product not found');

    const existing = await this.prisma.wishlistItem.findUnique({
      where: { userId_productId: { userId, productId } },
    });

    let added = false;
    if (existing) {
      await this.prisma.wishlistItem.delete({ where: { id: existing.id } });
    } else {
      await this.prisma.wishlistItem.create({ data: { userId, productId } });
      added = true;
    }

    const updated = await this.prisma.wishlistItem.findMany({
      where: { userId },
      select: { productId: true },
    });
    return { wishlist: updated.map((w) => w.productId), added };
  }
}

@ApiTags('Users')
@ApiBearerAuth()
@Controller()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('auth/profile')
  @ApiOperation({ summary: 'Get current user profile' })
  async getProfile(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, user: await this.usersService.getProfile(user.id) };
  }

  @Put('auth/profile')
  @ApiOperation({ summary: 'Update current user profile' })
  async updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateProfileSchema))
    body: { name?: string; phone?: string; avatar?: string },
  ) {
    return { success: true, user: await this.usersService.updateProfile(user.id, body) };
  }

  @Post('auth/address')
  @ApiOperation({ summary: 'Add a delivery address' })
  async addAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(addressSchema))
    body: {
      label: string;
      recipientName?: string | null;
      houseNo?: string | null;
      buildingName?: string | null;
      street: string;
      area?: string | null;
      landmark?: string | null;
      city: string;
      state?: string | null;
      pincode: string;
      phone?: string | null;
      lat?: number | null;
      lng?: number | null;
      isDefault: boolean;
    },
  ) {
    return { success: true, user: await this.usersService.addAddress(user.id, body) };
  }

  @Patch('auth/address/:id')
  @ApiOperation({ summary: 'Update a saved delivery address' })
  async editAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(addressSchema))
    input: {
      label: string;
      recipientName?: string | null;
      houseNo?: string | null;
      buildingName?: string | null;
      street: string;
      area?: string | null;
      landmark?: string | null;
      city: string;
      state?: string | null;
      pincode: string;
      phone?: string | null;
      lat?: number | null;
      lng?: number | null;
      isDefault?: boolean;
    },
  ) {
    return { success: true, user: await this.usersService.editAddress(user.id, id, input) };
  }

  @Delete('auth/address/:id')
  @ApiOperation({ summary: 'Delete a saved delivery address' })
  async deleteAddress(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { success: true, user: await this.usersService.deleteAddress(user.id, id) };
  }

  @Patch('auth/address/:id/default')
  @ApiOperation({ summary: 'Set default delivery address' })
  async setDefaultAddress(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return { success: true, user: await this.usersService.setDefaultAddress(user.id, id) };
  }

  @Get('wishlist')
  @ApiOperation({ summary: 'Get wishlisted products' })
  async getWishlist(@CurrentUser() user: AuthenticatedUser) {
    return { success: true, wishlist: await this.usersService.getWishlist(user.id) };
  }

  @Post('wishlist/:productId')
  @ApiOperation({ summary: 'Toggle product in wishlist' })
  async toggleWishlist(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId') productId: string,
  ) {
    const result = await this.usersService.toggleWishlist(user.id, productId);
    return { success: true, ...result };
  }
}

@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
