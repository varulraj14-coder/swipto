import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { BUSINESS_POLICY, USER_ROLES } from '../shared/constants';
import {
  CommissionStatus,
  OrderStatus,
  PaymentMethod,
  SettlementStatus,
  getKolkataBusinessDate,
  getKolkataDayRangeUtc,
  paiseToRupees,
  rupeesToPaise,
} from '../shared/database';
import { SOCKET_EVENTS } from '../shared/types';
import { closeSettlementSchema } from '../shared/validation';
import { PrismaService } from '../prisma/prisma.module';
import { RealtimeEmitterService } from '../realtime/realtime-bus.module';
import { CurrentUser, Roles, type AuthenticatedUser } from '../common/decorators/auth.decorators';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { serializeOrder, serializeSettlement } from '../common/serializers';

@Injectable()
export class SettlementsService {
  private readonly logger = new Logger(SettlementsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeEmitterService,
  ) {}

  @Cron(BUSINESS_POLICY.SETTLEMENT_CRON_EXPRESSION, {
    timeZone: BUSINESS_POLICY.BUSINESS_TIMEZONE,
  })
  async runNightlyPreFiller(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    const bizDate = getKolkataBusinessDate();
    this.logger.log(`Running nightly settlement pre-filler for IST date ${bizDate}`);
    await this.generateOpenSettlementsForDate(bizDate);
  }

  async generateOpenSettlementsForDate(businessDate: string = getKolkataBusinessDate()) {
    const { startUtc, endUtc } = getKolkataDayRangeUtc(businessDate);
    const orders = await this.prisma.order.findMany({
      where: {
        status: OrderStatus.DELIVERED,
        deliveredAt: { gte: startUtc, lte: endUtc },
        deliveryPartnerId: { not: null },
      },
      include: {
        payment: true,
        deliveryPartner: { include: { deliveryProfile: true } },
      },
    });

    const grouped = new Map<
      string,
      {
        rate: number;
        totalOrders: number;
        totalValuePaise: number;
        codValuePaise: number;
      }
    >();

    for (const o of orders) {
      if (!o.deliveryPartnerId) continue;
      const rate =
        o.deliveryPartner?.deliveryProfile?.commissionRate ??
        BUSINESS_POLICY.DEFAULT_COMMISSION_RATE;
      const entry = grouped.get(o.deliveryPartnerId) ?? {
        rate,
        totalOrders: 0,
        totalValuePaise: 0,
        codValuePaise: 0,
      };
      entry.totalOrders += 1;
      entry.totalValuePaise += o.totalPaise;
      if (o.payment?.method === PaymentMethod.COD) {
        entry.codValuePaise += o.totalPaise;
      }
      grouped.set(o.deliveryPartnerId, entry);
    }

    let processed = 0;
    for (const [partnerId, stats] of grouped.entries()) {
      const existing = await this.prisma.dailySettlement.findUnique({
        where: { partnerId_businessDate: { partnerId, businessDate } },
      });
      // Never overwrite an already CLOSED settlement
      if (existing?.status === SettlementStatus.CLOSED) continue;

      const commissionEarnedPaise = Math.round(stats.totalValuePaise * stats.rate);
      const amountToSubmitPaise = stats.codValuePaise - commissionEarnedPaise;

      await this.prisma.dailySettlement.upsert({
        where: { partnerId_businessDate: { partnerId, businessDate } },
        update: {
          totalOrders: stats.totalOrders,
          totalOrderValuePaise: stats.totalValuePaise,
          commissionRate: stats.rate,
          commissionEarnedPaise,
          cashCollectedPaise: stats.codValuePaise,
          amountToSubmitPaise,
        },
        create: {
          partnerId,
          businessDate,
          settlementDate: new Date(),
          totalOrders: stats.totalOrders,
          totalOrderValuePaise: stats.totalValuePaise,
          commissionRate: stats.rate,
          commissionEarnedPaise,
          cashCollectedPaise: stats.codValuePaise,
          amountToSubmitPaise,
          status: SettlementStatus.OPEN,
        },
      });
      processed++;
    }
    return { businessDate, processed };
  }

  async getTodaySummary() {
    const bizDate = getKolkataBusinessDate();
    const { startUtc, endUtc } = getKolkataDayRangeUtc(bizDate);

    const [orders, onlinePartners, pendingSettlements] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          status: OrderStatus.DELIVERED,
          deliveredAt: { gte: startUtc, lte: endUtc },
        },
        include: { payment: true },
      }),
      this.prisma.deliveryPartnerProfile.count({ where: { isOnline: true } }),
      this.prisma.dailySettlement.count({
        where: {
          status: { in: [SettlementStatus.OPEN, SettlementStatus.SUBMITTED, SettlementStatus.DISPUTE] },
        },
      }),
    ]);

    const totalRevenuePaise = orders.reduce((s, o) => s + o.totalPaise, 0);
    const cashToCollectPaise = orders
      .filter((o) => o.payment?.method === PaymentMethod.COD)
      .reduce((s, o) => s + o.totalPaise, 0);
    const onlinePaymentsPaise = orders
      .filter((o) => o.payment?.method !== PaymentMethod.COD)
      .reduce((s, o) => s + o.totalPaise, 0);

    return {
      businessDate: bizDate,
      totalOrders: orders.length,
      totalRevenue: paiseToRupees(totalRevenuePaise),
      cashToCollect: paiseToRupees(cashToCollectPaise),
      onlinePayments: paiseToRupees(onlinePaymentsPaise),
      activePartners: onlinePartners,
      pendingSettlements,
    };
  }

  async getTodayPartners() {
    const bizDate = getKolkataBusinessDate();
    const { startUtc, endUtc } = getKolkataDayRangeUtc(bizDate);

    const [orders, settlements] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          status: OrderStatus.DELIVERED,
          deliveredAt: { gte: startUtc, lte: endUtc },
          deliveryPartnerId: { not: null },
        },
        include: {
          payment: true,
          deliveryPartner: {
            select: {
              id: true,
              name: true,
              avatar: true,
              phone: true,
              deliveryProfile: { select: { commissionRate: true } },
            },
          },
        },
      }),
      this.prisma.dailySettlement.findMany({ where: { businessDate: bizDate } }),
    ]);

    const settlementByPartner = new Map(settlements.map((s) => [s.partnerId, s]));
    const map = new Map<
      string,
      {
        partner: { id: string; name: string; avatar: string | null; phone: string | null };
        commissionRate: number;
        totalOrders: number;
        totalValuePaise: number;
        codOrders: number;
        codValuePaise: number;
        onlineOrders: number;
        onlineValuePaise: number;
      }
    >();

    for (const order of orders) {
      if (!order.deliveryPartner) continue;
      const pid = order.deliveryPartner.id;
      const rate =
        order.deliveryPartner.deliveryProfile?.commissionRate ??
        BUSINESS_POLICY.DEFAULT_COMMISSION_RATE;
      const entry = map.get(pid) ?? {
        partner: {
          id: order.deliveryPartner.id,
          name: order.deliveryPartner.name,
          avatar: order.deliveryPartner.avatar,
          phone: order.deliveryPartner.phone,
        },
        commissionRate: rate,
        totalOrders: 0,
        totalValuePaise: 0,
        codOrders: 0,
        codValuePaise: 0,
        onlineOrders: 0,
        onlineValuePaise: 0,
      };
      entry.totalOrders += 1;
      entry.totalValuePaise += order.totalPaise;
      if (order.payment?.method === PaymentMethod.COD) {
        entry.codOrders += 1;
        entry.codValuePaise += order.totalPaise;
      } else {
        entry.onlineOrders += 1;
        entry.onlineValuePaise += order.totalPaise;
      }
      map.set(pid, entry);
    }

    return [...map.values()].map((entry) => {
      const commissionEarnedPaise = Math.round(entry.totalValuePaise * entry.commissionRate);
      const amountToSubmitPaise = entry.codValuePaise - commissionEarnedPaise;
      const existing = settlementByPartner.get(entry.partner.id);
      return {
        partner: entry.partner,
        totalOrders: entry.totalOrders,
        totalValue: paiseToRupees(entry.totalValuePaise),
        codOrders: entry.codOrders,
        codValue: paiseToRupees(entry.codValuePaise),
        onlineOrders: entry.onlineOrders,
        onlineValue: paiseToRupees(entry.onlineValuePaise),
        commissionRate: entry.commissionRate,
        commissionEarned: paiseToRupees(commissionEarnedPaise),
        amountToSubmit: paiseToRupees(amountToSubmitPaise),
        settlement: existing ? serializeSettlement(existing) : null,
      };
    });
  }

  async closePartnerAccount(
    adminId: string,
    partnerId: string,
    input: { amountSubmitted: number; adminNotes?: string },
  ) {
    const bizDate = getKolkataBusinessDate();
    const { startUtc, endUtc } = getKolkataDayRangeUtc(bizDate);

    const existing = await this.prisma.dailySettlement.findUnique({
      where: { partnerId_businessDate: { partnerId, businessDate: bizDate } },
    });
    if (existing?.status === SettlementStatus.CLOSED) {
      throw new BadRequestException('Settlement for today is already closed for this partner');
    }

    const partner = await this.prisma.user.findUnique({
      where: { id: partnerId },
      include: { deliveryProfile: true },
    });
    if (!partner) throw new NotFoundException('Delivery partner not found');

    const orders = await this.prisma.order.findMany({
      where: {
        deliveryPartnerId: partnerId,
        status: OrderStatus.DELIVERED,
        deliveredAt: { gte: startUtc, lte: endUtc },
      },
      include: { payment: true },
    });

    const rate = partner.deliveryProfile?.commissionRate ?? BUSINESS_POLICY.DEFAULT_COMMISSION_RATE;
    const totalOrders = orders.length;
    const totalValuePaise = orders.reduce((s, o) => s + o.totalPaise, 0);
    const codValuePaise = orders
      .filter((o) => o.payment?.method === PaymentMethod.COD)
      .reduce((s, o) => s + o.totalPaise, 0);
    const commissionEarnedPaise = Math.round(totalValuePaise * rate);
    const amountToSubmitPaise = codValuePaise - commissionEarnedPaise;
    const amountSubmittedPaise = rupeesToPaise(input.amountSubmitted);
    const differencePaise = amountToSubmitPaise - amountSubmittedPaise;

    const settlement = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.dailySettlement.upsert({
        where: { partnerId_businessDate: { partnerId, businessDate: bizDate } },
        update: {
          totalOrders,
          totalOrderValuePaise: totalValuePaise,
          commissionRate: rate,
          commissionEarnedPaise,
          cashCollectedPaise: codValuePaise,
          amountToSubmitPaise,
          amountSubmittedPaise,
          differencePaise,
          status: SettlementStatus.CLOSED,
          closedAt: new Date(),
          closedById: adminId,
          adminNotes: input.adminNotes ?? null,
        },
        create: {
          partnerId,
          businessDate: bizDate,
          settlementDate: new Date(),
          totalOrders,
          totalOrderValuePaise: totalValuePaise,
          commissionRate: rate,
          commissionEarnedPaise,
          cashCollectedPaise: codValuePaise,
          amountToSubmitPaise,
          amountSubmittedPaise,
          differencePaise,
          status: SettlementStatus.CLOSED,
          closedAt: new Date(),
          closedById: adminId,
          adminNotes: input.adminNotes ?? null,
        },
        include: {
          partner: { select: { id: true, name: true, phone: true, avatar: true } },
          closedBy: { select: { name: true } },
        },
      });

      await tx.commission.updateMany({
        where: {
          deliveryPartnerId: partnerId,
          createdAt: { gte: startUtc, lte: endUtc },
          status: CommissionStatus.PENDING,
        },
        data: { status: CommissionStatus.CREDITED, creditedAt: new Date() },
      });

      return saved;
    });

    const serialized = serializeSettlement(settlement);
    this.realtime.emitToUser(partnerId, SOCKET_EVENTS.SETTLEMENT_CLOSED, {
      settlementId: settlement.id,
      businessDate: bizDate,
      amountEarned: serialized.commissionEarned,
      status: SettlementStatus.CLOSED,
      message: 'Your settlement for today has been closed and verified!',
    });

    return serialized;
  }

  async getHistory(date?: string) {
    const rows = await this.prisma.dailySettlement.findMany({
      where: date ? { businessDate: date } : undefined,
      include: {
        partner: { select: { id: true, name: true, phone: true, avatar: true } },
        closedBy: { select: { name: true } },
      },
      orderBy: [{ businessDate: 'desc' }, { updatedAt: 'desc' }],
    });
    return rows.map(serializeSettlement);
  }

  async getDetails(settlementId: string) {
    const settlement = await this.prisma.dailySettlement.findUnique({
      where: { id: settlementId },
      include: {
        partner: { select: { id: true, name: true, phone: true, avatar: true } },
        closedBy: { select: { name: true } },
      },
    });
    if (!settlement) throw new NotFoundException('Settlement not found');

    const { startUtc, endUtc } = getKolkataDayRangeUtc(settlement.businessDate);
    const orders = await this.prisma.order.findMany({
      where: {
        deliveryPartnerId: settlement.partnerId,
        status: OrderStatus.DELIVERED,
        deliveredAt: { gte: startUtc, lte: endUtc },
      },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true } },
        items: true,
        addressSnapshot: true,
        payment: true,
      },
      orderBy: { deliveredAt: 'desc' },
    });

    return {
      settlement: serializeSettlement(settlement),
      orders: orders.map((o) =>
        serializeOrder(o, { includeDeliveryOtp: false, includePickupOtp: false }),
      ),
    };
  }

  async markDispute(settlementId: string, adminNotes?: string) {
    const existing = await this.prisma.dailySettlement.findUnique({
      where: { id: settlementId },
    });
    if (!existing) throw new NotFoundException('Settlement not found');

    const updated = await this.prisma.dailySettlement.update({
      where: { id: settlementId },
      data: {
        status: SettlementStatus.DISPUTE,
        ...(adminNotes ? { adminNotes } : {}),
      },
      include: {
        partner: { select: { id: true, name: true, phone: true, avatar: true } },
        closedBy: { select: { name: true } },
      },
    });

    const serialized = serializeSettlement(updated);
    this.realtime.emitToUser(updated.partnerId, SOCKET_EVENTS.SETTLEMENT_DISPUTE, {
      settlementId: updated.id,
      businessDate: updated.businessDate,
      amountEarned: serialized.commissionEarned,
      status: SettlementStatus.DISPUTE,
      message: "There is a discrepancy in today's settlement. Please contact admin.",
    });

    return serialized;
  }
}

@ApiTags('Admin Settlements')
@ApiBearerAuth()
@Roles(USER_ROLES.ADMIN)
@Controller('admin/daily-closing')
export class SettlementsController {
  constructor(private readonly settlementsService: SettlementsService) {}

  @Get('today-summary')
  @ApiOperation({ summary: 'Get today IST daily closing summary' })
  getTodaySummary() {
    return this.settlementsService.getTodaySummary();
  }

  @Get('today-partners')
  @ApiOperation({ summary: 'Get partner breakdown for today IST settlement' })
  getTodayPartners() {
    return this.settlementsService.getTodayPartners();
  }

  @HttpCode(HttpStatus.OK)
  @Post('close/:partnerId')
  @ApiOperation({ summary: 'Close daily settlement for a delivery partner' })
  async closePartnerAccount(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('partnerId') partnerId: string,
    @Body(new ZodValidationPipe(closeSettlementSchema))
    body: { amountSubmitted: number; adminNotes?: string },
  ) {
    return {
      success: true,
      settlement: await this.settlementsService.closePartnerAccount(admin.id, partnerId, body),
    };
  }

  @Get('history')
  @ApiOperation({ summary: 'Get daily settlement history' })
  getHistory(@Query('date') date?: string) {
    return this.settlementsService.getHistory(date);
  }

  @Get(':settlementId')
  @ApiOperation({ summary: 'Get settlement details and orders' })
  getDetails(@Param('settlementId') settlementId: string) {
    return this.settlementsService.getDetails(settlementId);
  }

  @Patch(':settlementId/dispute')
  @ApiOperation({ summary: 'Mark a settlement as disputed' })
  async markDispute(
    @Param('settlementId') settlementId: string,
    @Body('adminNotes') adminNotes?: string,
  ) {
    return {
      success: true,
      settlement: await this.settlementsService.markDispute(settlementId, adminNotes),
    };
  }
}

@Module({
  controllers: [SettlementsController],
  providers: [SettlementsService],
  exports: [SettlementsService],
})
export class SettlementsModule {}
