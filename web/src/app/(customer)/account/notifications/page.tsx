'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCircle2, RotateCcw, Tag, Truck } from 'lucide-react';
import toast from 'react-hot-toast';
import { customerApi } from '@/lib/api';
import { useStore } from '@/providers/StoreProvider';
import { SOCKET_EVENTS, type AppNotificationDto } from '@/shared/types';

type NotifCategory = 'All' | 'Orders' | 'Offers' | 'Payments';
const CATEGORIES: NotifCategory[] = ['All', 'Orders', 'Offers', 'Payments'];

function getGroup(iso: string): 'Today' | 'Yesterday' | 'Earlier' {
  const d = new Date(iso);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86400000;
  const t = d.getTime();
  if (t >= startToday) return 'Today';
  if (t >= startYesterday) return 'Yesterday';
  return 'Earlier';
}

function getIcon(n: AppNotificationDto) {
  if (n.category === 'Offers' || n.type === 'OFFER') return Tag;
  if (n.type === 'REFUND') return RotateCcw;
  if (n.category === 'Payments' || n.type === 'PAYMENT') return CheckCircle2;
  return Truck;
}

export default function NotificationsPage() {
  const { socket } = useStore();
  const [items, setItems] = useState<AppNotificationDto[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [category, setCategory] = useState<NotifCategory>('All');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (cat: NotifCategory) => {
    setLoading(true);
    try {
      const q = cat === 'All' ? '' : `?category=${encodeURIComponent(cat)}`;
      const res = await customerApi.get<{
        success: true;
        notifications: AppNotificationDto[];
        unreadCount?: number;
      }>(`/notifications${q}`);
      setItems(res.notifications ?? []);
      setUnreadCount(
        res.unreadCount ?? (res.notifications ?? []).filter((x) => !x.isRead).length,
      );
    } catch (err) {
      toast.error((err as Error).message || 'Could not load notifications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(category);
  }, [category, load]);

  useEffect(() => {
    if (!socket) return;
    const onNew = (n: AppNotificationDto) => {
      setUnreadCount((c) => c + 1);
      if (category === 'All' || n.category === category) {
        setItems((prev) => (prev.some((x) => x.id === n.id) ? prev : [n, ...prev]));
      }
    };
    socket.on(SOCKET_EVENTS.ORDER_NOTIFICATION, onNew);
    return () => {
      socket.off(SOCKET_EVENTS.ORDER_NOTIFICATION, onNew);
    };
  }, [socket, category]);

  const markAllRead = async () => {
    try {
      await customerApi.patch('/notifications/read-all', {});
      setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
      setUnreadCount(0);
      toast.success('All notifications marked as read');
    } catch (err) {
      toast.error((err as Error).message || 'Action failed');
    }
  };

  const markOneRead = async (id: string) => {
    try {
      await customerApi.patch(`/notifications/${id}/read`, {});
      setItems((prev) =>
        prev.map((x) => (x.id === id ? { ...x, isRead: true } : x)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore non-critical error on link click
    }
  };

  const groups: Array<'Today' | 'Yesterday' | 'Earlier'> = ['Today', 'Yesterday', 'Earlier'];

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
            Notifications
          </h1>
          <p className="text-[12px] text-[#737373] mt-0.5 tabular-nums">
            {unreadCount} unread {unreadCount === 1 ? 'notification' : 'notifications'}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="text-[14px] font-semibold text-[#008749] hover:underline cursor-pointer shrink-0"
          >
            Mark All as Read
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            className={`px-4 py-2 rounded-full text-[14px] font-semibold shrink-0 cursor-pointer transition-colors ${
              category === c
                ? 'bg-[#008749] text-white'
                : 'bg-white border border-[#E8E8E8] text-[#525252] hover:border-[#008749]'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-8 h-48 animate-pulse" />
      ) : items.length === 0 ? (
        <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-10 text-center flex flex-col items-center gap-2">
          <Bell size={32} className="text-[#008749]/50" />
          <p className="text-[16px] font-semibold text-[#161616]">No notifications yet</p>
          <p className="text-[13px] text-[#737373]">
            Order updates, offers, and refund notifications will appear here in real time.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((g) => {
            const list = items.filter((n) => getGroup(n.createdAt) === g);
            if (!list.length) return null;
            return (
              <div key={g} className="flex flex-col gap-2">
                <h2 className="text-[12px] text-[#737373] uppercase tracking-wider px-1 font-semibold">
                  {g}
                </h2>
                <div className="bg-white border border-[#E8E8E8] rounded-[12px] divide-y divide-[#E8E8E8] overflow-hidden">
                  {list.map((n) => {
                    const Icon = getIcon(n);
                    const href =
                      n.destinationUrl ||
                      (n.orderId ? `/orders/${n.orderId}` : n.category === 'Offers' ? '/offers' : null);
                    const cta =
                      n.ctaLabel ||
                      (n.type === 'REFUND'
                        ? 'Track Refund'
                        : n.orderId
                          ? 'View Order'
                          : n.category === 'Offers'
                            ? 'View Offer'
                            : 'Open');
                    return (
                      <div
                        key={n.id}
                        className={`p-4 flex items-start justify-between gap-4 ${
                          !n.isRead ? 'bg-[#EFFAF3]/50' : ''
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="w-10 h-10 rounded-full bg-[#EFFAF3] text-[#006B39] flex items-center justify-center shrink-0">
                            <Icon size={19} />
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-[14px] font-semibold text-[#161616]">{n.title}</p>
                              {!n.isRead && (
                                <span
                                  className="w-2 h-2 rounded-full bg-[#008749] shrink-0"
                                  aria-label="Unread"
                                />
                              )}
                            </div>
                            <p className="text-[14px] text-[#525252] mt-0.5">{n.message}</p>
                            <p className="text-[12px] text-[#737373] mt-1">
                              {new Date(n.createdAt).toLocaleString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                hour: 'numeric',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                        </div>
                        {href ? (
                          <Link
                            href={href}
                            onClick={() => {
                              if (!n.isRead) void markOneRead(n.id);
                            }}
                            className="shrink-0 px-3 py-1.5 border border-[#008749] text-[#006B39] rounded-[10px] text-[12px] font-semibold hover:bg-[#EFFAF3]"
                          >
                            {cta}
                          </Link>
                        ) : !n.isRead ? (
                          <button
                            type="button"
                            onClick={() => void markOneRead(n.id)}
                            className="shrink-0 px-3 py-1.5 border border-[#E8E8E8] text-[#525252] rounded-[10px] text-[12px] font-semibold hover:border-[#008749] cursor-pointer"
                          >
                            Mark Read
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
