import { Injectable, Module } from '@nestjs/common';
import { BUSINESS_POLICY } from '../shared/constants';
import { CommissionStatus, Prisma } from '../shared/database';
import { PrismaService } from '../prisma/prisma.module';
import { serializeCommission } from '../common/serializers';

@Injectable()
export class CommissionsService {
  constructor(private readonly prisma: PrismaService) {}

  async recordDeliveryCommissionTx(
    tx: Prisma.TransactionClient,
    params: {
      partnerId: string;
      orderId: string;
      orderTotalPaise: number;
      commissionRate?: number;
    },
  ): Promise<{ commissionAmountPaise: number; newlyCreated: boolean }> {
    const existing = await tx.commission.findUnique({
      where: { orderId: params.orderId },
    });
    if (existing) {
      return {
        commissionAmountPaise: existing.commissionAmountPaise,
        newlyCreated: false,
      };
    }

    const rate = params.commissionRate ?? BUSINESS_POLICY.DEFAULT_COMMISSION_RATE;
    const commissionAmountPaise = Math.round(params.orderTotalPaise * rate);

    await tx.commission.create({
      data: {
        deliveryPartnerId: params.partnerId,
        orderId: params.orderId,
        orderValuePaise: params.orderTotalPaise,
        commissionRate: rate,
        commissionAmountPaise,
        status: CommissionStatus.CREDITED,
        creditedAt: new Date(),
      },
    });

    await tx.deliveryPartnerProfile.updateMany({
      where: { userId: params.partnerId },
      data: {
        walletBalancePaise: { increment: commissionAmountPaise },
        totalEarningsPaise: { increment: commissionAmountPaise },
        totalOrders: { increment: 1 },
      },
    });

    return { commissionAmountPaise, newlyCreated: true };
  }

  async listPartnerCommissions(partnerId: string) {
    const rows = await this.prisma.commission.findMany({
      where: { deliveryPartnerId: partnerId },
      include: { order: { select: { orderNumber: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(serializeCommission);
  }
}

@Module({
  providers: [CommissionsService],
  exports: [CommissionsService],
})
export class CommissionsModule {}
