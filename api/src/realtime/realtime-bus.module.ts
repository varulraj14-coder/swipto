import { Global, Injectable, Module } from '@nestjs/common';
import type { Server } from 'socket.io';

@Injectable()
export class RealtimeEmitterService {
  private server: Server | null = null;
  private readonly activePartnerSockets = new Map<string, Set<string>>();

  setServer(server: Server): void {
    this.server = server;
  }

  getServer(): Server | null {
    return this.server;
  }

  registerPartnerSocket(partnerId: string, socketId: string): void {
    const existing = this.activePartnerSockets.get(partnerId) ?? new Set<string>();
    existing.add(socketId);
    this.activePartnerSockets.set(partnerId, existing);
  }

  unregisterPartnerSocket(partnerId: string, socketId: string): boolean {
    const existing = this.activePartnerSockets.get(partnerId);
    if (!existing) return false;
    existing.delete(socketId);
    if (existing.size === 0) {
      this.activePartnerSockets.delete(partnerId);
      return true;
    }
    return false;
  }

  removePartnerCompletely(partnerId: string): void {
    this.activePartnerSockets.delete(partnerId);
  }

  getPartnerSocketIds(partnerId: string): string[] {
    return [...(this.activePartnerSockets.get(partnerId) ?? [])];
  }

  getOnlinePartnerIds(): string[] {
    return [...this.activePartnerSockets.keys()];
  }

  emitToUser(userId: string, event: string, payload: unknown): void {
    this.server?.to(`user_${userId}`).emit(event, payload);
  }

  emitToAdmin(event: string, payload: unknown): void {
    this.server?.to('admin_room').emit(event, payload);
  }

  emitToOrder(orderId: string, event: string, payload: unknown): void {
    this.server?.to(`order_${orderId}`).emit(event, payload);
  }

  emitToPartner(partnerId: string, event: string, payload: unknown): void {
    const socketIds = this.getPartnerSocketIds(partnerId);
    for (const sid of socketIds) {
      this.server?.to(sid).emit(event, payload);
    }
    this.server?.to(`user_${partnerId}`).emit(event, payload);
  }

  emitToAllActivePartnersExcept(excludedPartnerId: string, event: string, payload: unknown): void {
    for (const [partnerId, socketIds] of this.activePartnerSockets.entries()) {
      if (partnerId === excludedPartnerId) continue;
      for (const sid of socketIds) {
        this.server?.to(sid).emit(event, payload);
      }
    }
  }
}

@Global()
@Module({
  providers: [RealtimeEmitterService],
  exports: [RealtimeEmitterService],
})
export class RealtimeBusModule {}
