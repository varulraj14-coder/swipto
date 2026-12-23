import { Injectable, Logger, Module } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import * as crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { BUSINESS_POLICY, USER_ROLES } from '../shared/constants';
import { OrderStatus } from '../shared/database';
import { SOCKET_EVENTS } from '../shared/types';
import { AuthModule } from '../auth/auth.module';
import { EnvService } from '../config/env.module';
import { DispatchModule, DispatchService } from '../dispatch/dispatch.module';
import { haversineDistanceKm } from '../checkout/checkout.module';
import { PrismaService } from '../prisma/prisma.module';
import { serializeOrder } from '../common/serializers';
import { RealtimeEmitterService } from './realtime-bus.module';

interface SocketUserData {
  id: string;
  email: string;
  role: string;
  name: string;
}

@WebSocketGateway({
  cors: {
    origin: true,
    credentials: true,
  },
})
@Injectable()
export class RealtimeGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly envService: EnvService,
    private readonly prisma: PrismaService,
    private readonly emitter: RealtimeEmitterService,
    private readonly dispatchService: DispatchService,
  ) {}

  afterInit(server: Server): void {
    this.emitter.setServer(server);
  }

  private extractToken(client: Socket): string | null {
    const authToken = client.handshake.auth?.token as string | undefined;
    if (authToken) return authToken;

    const authHeader = client.handshake.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      return authHeader.slice(7);
    }

    const cookieHeader = client.handshake.headers.cookie;
    if (cookieHeader) {
      const match = cookieHeader
        .split(';')
        .map((c) => c.trim())
        .find((c) => c.startsWith('swiftoo_access_token='));
      if (match) {
        return decodeURIComponent(match.split('=')[1] ?? '');
      }
    }
    return null;
  }

  async handleConnection(client: Socket): Promise<void> {
    try {
      const token = this.extractToken(client);
      if (!token) {
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync<{ sub: string }>(token, {
        secret: this.envService.get('JWT_SECRET'),
      });

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: { deliveryProfile: true },
      });

      if (!user || !user.isActive) {
        client.disconnect(true);
        return;
      }

      const userData: SocketUserData = {
        id: user.id,
        email: user.email ?? '',
        role: user.role,
        name: user.name,
      };
      client.data.user = userData;

      // Server-controlled room membership
      await client.join(`user_${user.id}`);

      if (user.role === USER_ROLES.ADMIN) {
        await client.join('admin_room');
      }

      if (user.role === USER_ROLES.DELIVERY_PARTNER && user.deliveryProfile?.isOnline) {
        this.emitter.registerPartnerSocket(user.id, client.id);
      }

      this.logger.log(`Socket connected: ${client.id} (${user.role}:${user.id})`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    const user = client.data.user as SocketUserData | undefined;
    if (user?.role === USER_ROLES.DELIVERY_PARTNER) {
      this.emitter.unregisterPartnerSocket(user.id, client.id);
    }
  }

  private getAuthenticatedUser(client: Socket): SocketUserData | null {
    return (client.data.user as SocketUserData | undefined) ?? null;
  }

  @SubscribeMessage(SOCKET_EVENTS.ORDER_JOIN)
  async handleOrderSubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { orderId?: string },
  ) {
    const user = this.getAuthenticatedUser(client);
    if (!user || !payload?.orderId) return { ok: false };

    const order = await this.prisma.order.findUnique({
      where: { id: payload.orderId },
      select: { id: true, customerId: true, deliveryPartnerId: true },
    });
    if (!order) return { ok: false };

    const allowed =
      user.role === USER_ROLES.ADMIN ||
      order.customerId === user.id ||
      order.deliveryPartnerId === user.id;

    if (!allowed) {
      return { ok: false, message: 'Unauthorized room subscription' };
    }

    await client.join(`order_${order.id}`);
    return { ok: true };
  }

  @SubscribeMessage(SOCKET_EVENTS.ORDER_LEAVE)
  async handleOrderUnsubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { orderId?: string },
  ) {
    if (payload?.orderId) {
      await client.leave(`order_${payload.orderId}`);
    }
    return { ok: true };
  }

  @SubscribeMessage(SOCKET_EVENTS.PARTNER_GO_ONLINE)
  async handlePartnerOnline(@ConnectedSocket() client: Socket) {
    const user = this.getAuthenticatedUser(client);
    if (!user || user.role !== USER_ROLES.DELIVERY_PARTNER) return { ok: false };

    this.emitter.registerPartnerSocket(user.id, client.id);
    await this.prisma.deliveryPartnerProfile.updateMany({
      where: { userId: user.id },
      data: { isOnline: true, isAvailable: true },
    });

    this.emitter.emitToAdmin(SOCKET_EVENTS.PARTNER_STATUS_CHANGED, {
      partnerId: user.id,
      isOnline: true,
    });

    const stuckOrders = await this.prisma.order.findMany({
      where: {
        status: {
          in: [OrderStatus.PACKED, OrderStatus.BROADCASTING, OrderStatus.ASSIGNMENT_FAILED],
        },
        deliveryPartnerId: null,
      },
      select: { id: true },
      take: 5,
    });

    for (const o of stuckOrders) {
      void this.dispatchService.assignDeliveryPartner(o.id);
    }

    return { ok: true };
  }

  @SubscribeMessage(SOCKET_EVENTS.PARTNER_GO_OFFLINE)
  async handlePartnerOffline(@ConnectedSocket() client: Socket) {
    const user = this.getAuthenticatedUser(client);
    if (!user || user.role !== USER_ROLES.DELIVERY_PARTNER) return { ok: false };

    this.emitter.removePartnerCompletely(user.id);
    await this.prisma.deliveryPartnerProfile.updateMany({
      where: { userId: user.id },
      data: { isOnline: false, isAvailable: false },
    });

    this.emitter.emitToAdmin(SOCKET_EVENTS.PARTNER_STATUS_CHANGED, {
      partnerId: user.id,
      isOnline: false,
    });

    return { ok: true };
  }

  @SubscribeMessage(SOCKET_EVENTS.ORDER_DECLINE)
  async handleOrderDecline(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { orderId?: string },
  ) {
    const user = this.getAuthenticatedUser(client);
    if (!user || user.role !== USER_ROLES.DELIVERY_PARTNER || !payload?.orderId) {
      return { ok: false };
    }

    await this.prisma.orderIgnoredPartner.upsert({
      where: {
        orderId_partnerId: {
          orderId: payload.orderId,
          partnerId: user.id,
        },
      },
      update: {},
      create: {
        orderId: payload.orderId,
        partnerId: user.id,
      },
    });

    await this.dispatchService.assignDeliveryPartner(payload.orderId);
    return { ok: true };
  }

  @SubscribeMessage(SOCKET_EVENTS.PARTNER_LOCATION)
  async handlePartnerLocation(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { orderId?: string; lat?: number; lng?: number; accuracy?: number },
  ) {
    const user = this.getAuthenticatedUser(client);
    if (!user || user.role !== USER_ROLES.DELIVERY_PARTNER) return { ok: false };
    if (typeof payload?.lat !== 'number' || typeof payload?.lng !== 'number') return { ok: false };

    const now = new Date();
    await this.prisma.deliveryPartnerProfile.updateMany({
      where: { userId: user.id, isOnline: true },
      data: { currentLat: payload.lat, currentLng: payload.lng, lastLocationAt: now },
    });

    if (payload.orderId) {
      const order = await this.prisma.order.findFirst({
        where: {
          id: payload.orderId,
          deliveryPartnerId: user.id,
          status: { in: [OrderStatus.ASSIGNED, OrderStatus.PICKED_UP, OrderStatus.ON_THE_WAY] },
        },
        include: { addressSnapshot: true },
      });
      if (order) {
        let remainingDistanceKm: number | null = null;
        if (order.addressSnapshot?.lat != null && order.addressSnapshot?.lng != null) {
          remainingDistanceKm = haversineDistanceKm(
            payload.lat,
            payload.lng,
            order.addressSnapshot.lat,
            order.addressSnapshot.lng,
          );
          await this.prisma.order.update({
            where: { id: order.id },
            data: { remainingDistanceKm },
          });
        }
        const locPayload = {
          orderId: order.id,
          partnerId: user.id,
          lat: payload.lat,
          lng: payload.lng,
          accuracy: payload.accuracy,
          remainingDistanceKm,
          timestamp: now.toISOString(),
        };
        this.emitter.emitToOrder(order.id, SOCKET_EVENTS.LOCATION_UPDATE, locPayload);
        this.emitter.emitToAdmin(SOCKET_EVENTS.LOCATION_UPDATE, locPayload);
      }
    }

    return { ok: true };
  }

  @SubscribeMessage(SOCKET_EVENTS.ORDER_ACCEPT)
  async handleOrderAccept(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { orderId?: string },
  ) {
    const user = this.getAuthenticatedUser(client);
    if (!user || user.role !== USER_ROLES.DELIVERY_PARTNER || !payload?.orderId) {
      client.emit(SOCKET_EVENTS.ORDER_ALREADY_TAKEN, {
        message: 'Unauthorized or invalid order ID.',
      });
      return { ok: false };
    }

    const partnerId = user.id;
    const orderId = payload.orderId;

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const profile = await tx.deliveryPartnerProfile.findUnique({ where: { userId: partnerId } });
        if (!profile || !profile.isOnline) {
          return { error: 'You must be online to accept orders.' };
        }

        const activeCount = await tx.order.count({
          where: {
            deliveryPartnerId: partnerId,
            status: { in: [OrderStatus.ASSIGNED, OrderStatus.PICKED_UP, OrderStatus.ON_THE_WAY] },
          },
        });

        if (activeCount >= profile.maxActiveOrders) {
          return { error: 'Maximum active order limit reached.' };
        }

        const pickupOtp = crypto.randomInt(1000, 10000).toString();
        const pickupOtpExpiry = new Date(
          Date.now() + BUSINESS_POLICY.PICKUP_OTP_TTL_MINUTES * 60 * 1000,
        );

        // Atomic conditional update: only one partner can claim an unassigned broadcasting/packed order
        const claim = await tx.order.updateMany({
          where: {
            id: orderId,
            deliveryPartnerId: null,
            status: {
              in: [OrderStatus.BROADCASTING, OrderStatus.PACKED, OrderStatus.ASSIGNMENT_FAILED],
            },
          },
          data: {
            status: OrderStatus.ASSIGNED,
            deliveryPartnerId: partnerId,
            pickupOtp,
            pickupOtpExpiry,
            pickupOtpAttempts: 0,
          },
        });

        if (claim.count === 0) {
          return { error: 'Order already taken or unavailable.' };
        }

        await tx.orderStatusHistory.create({
          data: { orderId, status: OrderStatus.ASSIGNED },
        });

        const nextActiveCount = activeCount + 1;
        await tx.deliveryPartnerProfile.update({
          where: { userId: partnerId },
          data: { isAvailable: nextActiveCount < profile.maxActiveOrders },
        });

        const updatedOrder = await tx.order.findUniqueOrThrow({
          where: { id: orderId },
          include: {
            customer: { select: { id: true, name: true, phone: true, email: true } },
            deliveryPartner: {
              select: {
                id: true,
                name: true,
                phone: true,
                avatar: true,
                deliveryProfile: { select: { currentLat: true, currentLng: true } },
              },
            },
            items: true,
            addressSnapshot: true,
            payment: true,
            statusHistory: { orderBy: { createdAt: 'asc' } },
          },
        });

        return { order: updatedOrder, pickupOtp, pickupOtpExpiry };
      });

      if ('error' in result) {
        client.emit(SOCKET_EVENTS.ORDER_ALREADY_TAKEN, { message: result.error });
        return { ok: false };
      }

      this.dispatchService.clearRetry(orderId);

      const partnerDto = serializeOrder(result.order, {
        includeDeliveryOtp: false,
        includePickupOtp: true,
      });

      client.emit(SOCKET_EVENTS.ORDER_ACCEPT_CONFIRMED, {
        order: partnerDto,
        pickupOtp: result.pickupOtp,
      });

      this.emitter.emitToAllActivePartnersExcept(partnerId, SOCKET_EVENTS.ORDER_REQUEST_EXPIRED, {
        orderId,
      });

      this.emitter.emitToUser(result.order.customerId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
        orderId: result.order.id,
        orderNumber: result.order.orderNumber,
        status: OrderStatus.ASSIGNED,
        partnerId,
        partnerName: result.order.deliveryPartner?.name ?? 'Delivery Partner',
        message: `Delivery partner assigned! ${result.order.deliveryPartner?.name ?? 'A partner'} is on the way to the store.`,
      });

      this.emitter.emitToOrder(result.order.id, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
        orderId: result.order.id,
        orderNumber: result.order.orderNumber,
        status: OrderStatus.ASSIGNED,
        partnerId,
        partnerName: result.order.deliveryPartner?.name ?? 'Delivery Partner',
        message: 'Delivery partner assigned!',
      });

      this.emitter.emitToAdmin(SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
        orderId: result.order.id,
        orderNumber: result.order.orderNumber,
        status: OrderStatus.ASSIGNED,
        partnerId,
        partnerName: result.order.deliveryPartner?.name ?? 'Delivery Partner',
        pickupOtp: result.pickupOtp,
        pickupOtpExpiry: result.pickupOtpExpiry.toISOString(),
        message: 'Order accepted by delivery partner',
      });

      return { ok: true };
    } catch (err) {
      this.logger.error('Accept order error', err);
      client.emit(SOCKET_EVENTS.ORDER_ALREADY_TAKEN, {
        message: 'Server error during order acceptance.',
      });
      return { ok: false };
    }
  }
}

@Module({
  imports: [AuthModule, DispatchModule],
  providers: [RealtimeGateway],
  exports: [RealtimeGateway],
})
export class RealtimeModule {}
