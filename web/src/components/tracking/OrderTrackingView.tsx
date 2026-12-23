'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  Bike,
  Check,
  CheckCircle2,
  Home,
  LocateFixed,
  MessageCircle,
  Package,
  Phone,
  Shield,
  Star,
  XCircle,
} from 'lucide-react';
import {
  getCustomerTrackingStage,
  type OrderStatusType,
} from '@/shared/constants';
import {
  SOCKET_EVENTS,
  type DeliverySettingsDto,
  type LocationUpdatePayload,
  type OrderChatMessageDto,
  type OrderDto,
  type OrderRatingDto,
  type OrderStatusChangedPayload,
} from '@/shared/types';
import { customerApi } from '@/lib/api';
import { useStore } from '@/providers/StoreProvider';
import { RatingModal } from '@/components/tracking/RatingModal';
import { CancelOrderModal } from '@/components/tracking/CancelOrderModal';
import { OrderChatDrawer } from '@/components/tracking/OrderChatDrawer';

const LiveTrackingMap = dynamic(() => import('@/components/tracking/LiveTrackingMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[360px] lg:h-[420px] rounded-[12px] bg-[#EFFAF3] border border-[#E8E8E8] flex items-center justify-center text-xs font-semibold text-[#525252]">
      Loading interactive map…
    </div>
  ),
});

function formatTime(iso?: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  });
}

function getEtaMinutes(order: OrderDto): number | null {
  if (order.estimatedArrivalAt) {
    const diff = Math.ceil((new Date(order.estimatedArrivalAt).getTime() - Date.now()) / 60_000);
    return Math.max(1, diff);
  }
  return order.estimatedDeliveryMinutes ?? null;
}

export function OrderTrackingView({ orderId }: { orderId: string }) {
  const { user, socket } = useStore();
  const [order, setOrder] = useState<OrderDto | null>(null);
  const [settings, setSettings] = useState<DeliverySettingsDto | null>(null);
  const [liveRider, setLiveRider] = useState<{
    lat: number;
    lng: number;
    lastLocationAt: string;
    remainingDistanceKm?: number | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [ratingOpen, setRatingOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchOrder = useCallback(async () => {
    try {
      const res = await customerApi.getOrderById(orderId);
      setOrder(res.order);
      if (
        res.order.deliveryPartner?.currentLat != null &&
        res.order.deliveryPartner?.currentLng != null &&
        res.order.status !== 'DELIVERED' &&
        res.order.status !== 'CANCELLED'
      ) {
        setLiveRider((prev) => {
          const serverTime = res.order.deliveryPartner?.lastLocationAt ?? '';
          if (prev && serverTime && prev.lastLocationAt > serverTime) return prev;
          return {
            lat: res.order.deliveryPartner!.currentLat!,
            lng: res.order.deliveryPartner!.currentLng!,
            lastLocationAt: serverTime || new Date().toISOString(),
            remainingDistanceKm: res.order.remainingDistanceKm ?? null,
          };
        });
      } else if (res.order.status === 'DELIVERED' || res.order.status === 'CANCELLED') {
        setLiveRider(null);
      }
    } catch {
      setOrder(null);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void fetchOrder();
    customerApi
      .get<{ success: true; settings: DeliverySettingsDto }>('/checkout/settings')
      .then((res) => setSettings(res.settings))
      .catch(() => {});
  }, [fetchOrder]);

  // Socket.IO authenticated room subscription + reconnect refetch + polling fallback
  useEffect(() => {
    if (!orderId) return;

    const subscribe = () => {
      socket?.emit(SOCKET_EVENTS.ORDER_JOIN, { orderId });
      void fetchOrder();
    };

    if (socket) {
      subscribe();
      socket.on('connect', subscribe);

      const onStatus = (payload: OrderStatusChangedPayload) => {
        if (payload.orderId === orderId) void fetchOrder();
      };
      const onLocation = (payload: LocationUpdatePayload & { remainingDistanceKm?: number | null }) => {
        if (payload.orderId !== orderId) return;
        setLiveRider({
          lat: payload.lat,
          lng: payload.lng,
          lastLocationAt: payload.timestamp || new Date().toISOString(),
          remainingDistanceKm: payload.remainingDistanceKm ?? null,
        });
      };
      const onEta = (payload: {
        orderId: string;
        estimatedDeliveryMinutes: number;
        estimatedArrivalAt: string;
      }) => {
        if (payload.orderId !== orderId) return;
        setOrder((prev) =>
          prev
            ? {
                ...prev,
                estimatedDeliveryMinutes: payload.estimatedDeliveryMinutes,
                estimatedArrivalAt: payload.estimatedArrivalAt,
              }
            : prev,
        );
      };
      const onChat = (msg: OrderChatMessageDto) => {
        if (msg.orderId === orderId && msg.senderId !== user?.id && !chatOpen) {
          setUnreadCount((c) => c + 1);
        }
      };

      socket.on(SOCKET_EVENTS.ORDER_STATUS_CHANGED, onStatus);
      socket.on(SOCKET_EVENTS.LOCATION_UPDATE, onLocation);
      socket.on(SOCKET_EVENTS.ORDER_ETA_UPDATED, onEta);
      socket.on(SOCKET_EVENTS.ORDER_CHAT_MESSAGE, onChat);

      // Polling fallback if socket disconnects or for active deliveries
      const poll = setInterval(() => {
        if (!socket.connected) void fetchOrder();
      }, 15_000);

      return () => {
        clearInterval(poll);
        socket.emit(SOCKET_EVENTS.ORDER_LEAVE, { orderId });
        socket.off('connect', subscribe);
        socket.off(SOCKET_EVENTS.ORDER_STATUS_CHANGED, onStatus);
        socket.off(SOCKET_EVENTS.LOCATION_UPDATE, onLocation);
        socket.off(SOCKET_EVENTS.ORDER_ETA_UPDATED, onEta);
        socket.off(SOCKET_EVENTS.ORDER_CHAT_MESSAGE, onChat);
      };
    }

    const poll = setInterval(() => void fetchOrder(), 15_000);
    return () => clearInterval(poll);
  }, [socket, orderId, fetchOrder, user?.id, chatOpen]);

  const stage = order ? getCustomerTrackingStage(order.status as OrderStatusType) : 0;
  const isDelivered = order?.status === 'DELIVERED';
  const isCancelled = order?.status === 'CANCELLED';
  const isOutForDelivery = order?.status === 'PICKED_UP' || order?.status === 'ON_THE_WAY';

  const canCancel = useMemo(() => {
    if (!order || isDelivered || isCancelled) return false;
    if (order.status === 'PLACED' || order.status === 'PAYMENT_VERIFIED') {
      return settings?.allowCancelConfirmed !== false;
    }
    if (order.status === 'PACKING') {
      return settings?.allowCancelPacking !== false;
    }
    if (order.status === 'PACKED' || order.status === 'BROADCASTING') {
      return settings?.allowCancelPacked === true;
    }
    return false;
  }, [order, isDelivered, isCancelled, settings]);

  const stageTimestamps = useMemo(() => {
    const map = new Map<number, string>();
    if (!order) return map;
    map.set(1, order.createdAt);
    for (const h of order.statusHistory ?? []) {
      const s = getCustomerTrackingStage(h.status as OrderStatusType);
      if (s > 0 && !map.has(s)) map.set(s, h.createdAt);
    }
    if (order.pickedUpAt) map.set(4, order.pickedUpAt);
    if (order.deliveredAt) map.set(5, order.deliveredAt);
    return map;
  }, [order]);

  if (loading) {
    return (
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 lg:px-6 py-12">
        <div className="bg-white border border-[#E8E8E8] rounded-[16px] p-8 text-center text-sm text-[#737373]">
          Loading order status…
        </div>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 lg:px-6 py-12 text-center">
        <div className="bg-white border border-[#E8E8E8] rounded-[16px] p-10 max-w-md mx-auto space-y-4">
          <h1 className="text-lg font-bold text-[#161616]">Order not found</h1>
          <p className="text-sm text-[#525252]">
            This order may not exist or belongs to another account.
          </p>
          <Link
            href="/orders"
            className="inline-block px-6 py-2.5 bg-[#008749] text-white rounded-[10px] text-sm font-semibold"
          >
            Back to My Orders
          </Link>
        </div>
      </main>
    );
  }

  const etaMins = getEtaMinutes(order);
  const storeLoc = order.storeLocation ?? {
    name: settings?.storeName || 'Swipto Dark Store',
    lat: settings?.storeLat ?? 13.0067,
    lng: settings?.storeLng ?? 80.2572,
  };
  const customerCoords =
    order.addressSnapshot?.lat != null && order.addressSnapshot?.lng != null
      ? {
          lat: order.addressSnapshot.lat,
          lng: order.addressSnapshot.lng,
          label: `${order.addressSnapshot.label || 'Home'} • ${order.addressSnapshot.area || order.addressSnapshot.city}`,
        }
      : null;
  const distKm = liveRider?.remainingDistanceKm ?? order.remainingDistanceKm ?? null;

  const timelineSteps = [
    { num: 1, title: '1. Order Confirmed', sub: 'Order received by store' },
    { num: 2, title: '2. Packing Your Items', sub: 'Store staff preparing your order' },
    { num: 3, title: '3. Order Packed', sub: 'Ready for pickup & rider assignment' },
    {
      num: 4,
      title: `4. Out for Delivery${distKm != null && isOutForDelivery ? ` (${distKm.toFixed(1)} km away)` : ''}`,
      sub: 'Live tracking active',
    },
    {
      num: 5,
      title: '5. Delivered',
      sub: isDelivered && order.deliveredAt ? `Delivered at ${formatTime(order.deliveredAt)}` : 'Share OTP upon arrival',
    },
  ];

  return (
    <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 lg:px-6 py-6 flex flex-col gap-6">
      {/* Dynamic Success / Status Banner */}
      <section
        className={`rounded-[16px] p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          isCancelled
            ? 'bg-[#FEF2F2] border-[#DC2626]'
            : 'bg-[#EFFAF3] border-[#008749]'
        }`}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 text-white ${
              isCancelled ? 'bg-[#DC2626]' : 'bg-[#008749]'
            }`}
          >
            {isCancelled ? <XCircle size={26} /> : <CheckCircle2 size={28} />}
          </div>
          <div className="min-w-0">
            <h1 className="text-[20px] sm:text-[24px] leading-[28px] sm:leading-[32px] font-bold tracking-[-0.2px] text-[#161616]">
              {isDelivered
                ? 'Order Delivered Successfully!'
                : isCancelled
                  ? 'Your Order Has Been Cancelled'
                  : 'Order Placed Successfully!'}
            </h1>
            <p className="text-[14px] text-[#525252] mt-0.5">
              Order{' '}
              <span className="font-semibold text-[#161616] tabular-nums">
                #{order.orderNumber}
              </span>
              {!isDelivered && !isCancelled && etaMins ? (
                <>
                  {' '}• Arriving in{' '}
                  <span className="font-bold text-[#008749] tabular-nums">{etaMins} mins</span>
                </>
              ) : isDelivered && order.deliveredAt ? (
                <> • Delivered at {formatTime(order.deliveredAt)}</>
              ) : isCancelled && order.refundStatus && order.refundStatus !== 'NOT_APPLICABLE' ? (
                <> • Refund: {order.refundStatus.replace(/_/g, ' ')}</>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {isDelivered && settings?.allowCustomerRatings !== false && (
            order.rating ? (
              <span className="px-4 py-2 bg-white border border-[#008749] text-[#006B39] rounded-[10px] text-[14px] font-semibold inline-flex items-center gap-1.5">
                <Star size={15} className="fill-[#FFD600] text-[#FFD600]" />
                Rated {order.rating.stars}/5
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setRatingOpen(true)}
                className="px-4 py-2 bg-white border border-[#008749] text-[#008749] hover:bg-[#EFFAF3] rounded-[10px] text-[14px] font-semibold cursor-pointer"
              >
                Rate Experience
              </button>
            )
          )}
          <Link
            href={`/orders/${order.id}`}
            className="px-4 py-2 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] text-[14px] font-semibold"
          >
            View Details
          </Link>
        </div>
      </section>

      {/* Live Tracking Split: Left 5 cols / Right 7 cols */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column — 5 cols */}
        <section className="lg:col-span-5 flex flex-col gap-4">
          {/* 5-Stage Status Timeline */}
          <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] leading-[22px] font-semibold text-[#161616]">
                Live Order Status
              </h2>
              {isOutForDelivery && order.deliveryOtp && (
                <span
                  title="Share this OTP only after receiving your order"
                  className="px-2.5 py-0.5 rounded-full bg-[#EFFAF3] text-[#006B39] border border-[#CFEBD9] text-[12px] font-bold tracking-[0.2px] tabular-nums inline-flex items-center gap-1"
                >
                  <Shield size={12} />
                  OTP: {order.deliveryOtp}
                </span>
              )}
            </div>

            {isOutForDelivery && order.deliveryOtp && (
              <p className="text-[11px] text-[#006B39] bg-[#EFFAF3]/70 px-3 py-1.5 rounded-[8px] font-medium">
                Share this OTP only after receiving your order.
              </p>
            )}

            {order.status === 'ASSIGNMENT_FAILED' && (
              <div className="px-3 py-2 rounded-[10px] bg-[#FFFBE6] border border-[#F5E066] text-[#8A6D00] text-xs font-semibold">
                Finding a delivery partner is taking longer than usual. Our store team has been notified.
              </div>
            )}

            {isCancelled ? (
              <div className="p-3 rounded-[10px] bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#DC2626] space-y-1">
                <p className="font-bold">Order Cancelled</p>
                {order.cancellationReason && <p>Reason: {order.cancellationReason}</p>}
                {order.cancellationNote && <p className="italic">&ldquo;{order.cancellationNote}&rdquo;</p>}
                {order.refundStatus && order.refundStatus !== 'NOT_APPLICABLE' && (
                  <p className="font-semibold">
                    Refund Status: {order.refundStatus.replace(/_/g, ' ')}
                    {order.refundReference ? ` (Ref: ${order.refundReference})` : ''}
                  </p>
                )}
              </div>
            ) : (
              <ol className="flex flex-col gap-3">
                {timelineSteps.map((step, idx) => {
                  const done = stage > step.num || (isDelivered && step.num === 5);
                  const active = !isDelivered && stage === step.num;
                  const ts = stageTimestamps.get(step.num);
                  return (
                    <li
                      key={step.num}
                      className={`relative flex items-start gap-3 ${
                        !done && !active ? 'opacity-50' : ''
                      }`}
                    >
                      {idx < timelineSteps.length - 1 && (
                        <span
                          aria-hidden="true"
                          className={`absolute left-3 top-6 w-[2px] h-6 ${
                            done ? 'bg-[#008749]' : 'bg-[#E8E8E8]'
                          }`}
                        />
                      )}
                      <span
                        className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                          done
                            ? 'bg-[#008749] text-white'
                            : active
                              ? 'bg-[#FFD600] text-[#161616] animate-pulse'
                              : 'bg-[#E8E8E8] text-[#737373]'
                        }`}
                      >
                        {done ? (
                          <Check size={14} strokeWidth={3} />
                        ) : active && step.num === 4 ? (
                          <Bike size={14} />
                        ) : step.num === 5 ? (
                          <Home size={13} />
                        ) : (
                          <Package size={13} />
                        )}
                      </span>
                      <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                        <div>
                          <p
                            className={`text-[14px] leading-[20px] ${
                              active
                                ? 'text-[#008749] font-bold'
                                : done
                                  ? 'text-[#161616] font-semibold'
                                  : 'text-[#737373] font-normal'
                            }`}
                          >
                            {step.title}
                          </p>
                          {(active || (step.num === 5 && isDelivered)) && (
                            <p className="text-[11px] text-[#737373]">{step.sub}</p>
                          )}
                        </div>
                        {ts && (done || active) && (
                          <span className="text-[11px] text-[#737373] tabular-nums shrink-0">
                            {formatTime(ts)}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          {/* Delivery Partner Card */}
          <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex items-center justify-between gap-4">
            {order.deliveryPartner ? (
              <>
                <div className="flex items-center gap-3 min-w-0">
                  {order.deliveryPartner.avatar ? (
                    <img
                      src={order.deliveryPartner.avatar}
                      alt={order.deliveryPartner.name}
                      className="w-12 h-12 rounded-full object-cover border border-[#E8E8E8] shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-[#EFFAF3] border border-[#CFEBD9] text-[#006B39] font-extrabold text-base flex items-center justify-center shrink-0">
                      {order.deliveryPartner.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#161616] truncate">
                      {order.deliveryPartner.name}
                      {(order.deliveryPartner.ratingCount ?? 0) > 0
                        ? ` • ${order.deliveryPartner.ratingAvg?.toFixed(1)} ★`
                        : ''}
                    </p>
                    <p className="text-[12px] text-[#737373] truncate">
                      {[
                        order.deliveryPartner.vehicleNumber,
                        order.deliveryPartner.vehicleType || 'Swipto Express',
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={`tel:${order.deliveryPartner.phone}`}
                    aria-label="Call delivery partner"
                    className="w-9 h-9 rounded-full bg-[#EFFAF3] text-[#006B39] flex items-center justify-center hover:bg-[#DFF3E7]"
                  >
                    <Phone size={17} />
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setUnreadCount(0);
                      setChatOpen(true);
                    }}
                    aria-label="Chat with delivery partner"
                    className="relative w-9 h-9 rounded-full bg-[#F7F8FA] border border-[#E8E8E8] text-[#161616] flex items-center justify-center hover:border-[#008749] cursor-pointer"
                  >
                    <MessageCircle size={17} />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center">
                        {unreadCount}
                      </span>
                    )}
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-3 text-sm text-[#525252]">
                <div className="w-10 h-10 rounded-full bg-[#EFFAF3] text-[#006B39] flex items-center justify-center shrink-0">
                  <Bike size={19} />
                </div>
                <p className="font-medium">
                  {isCancelled
                    ? 'Order cancelled before delivery partner assignment.'
                    : 'Finding a delivery partner for your order.'}
                </p>
              </div>
            )}
          </div>

          {/* Support & Cancel Row */}
          <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-4 flex items-center justify-between gap-3">
            <Link
              href={`/account/support?orderId=${encodeURIComponent(order.id)}`}
              className="text-[14px] font-semibold text-[#008749] hover:underline"
            >
              Need Help with this order?
            </Link>
            {canCancel && (
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="text-[14px] font-semibold text-[#DC2626] hover:underline cursor-pointer"
              >
                Cancel Order
              </button>
            )}
          </div>
        </section>

        {/* Right Column — 7 cols Interactive Map */}
        <section className="lg:col-span-7 bg-white border border-[#E8E8E8] rounded-[12px] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[16px] leading-[22px] font-semibold text-[#161616] truncate">
              Live Route — {storeLoc.name} to {order.addressSnapshot?.label || 'Home'}
            </h2>
            <button
              type="button"
              onClick={() => setRecenterSignal((s) => s + 1)}
              className="px-3 py-1.5 rounded-[10px] border border-[#E8E8E8] text-[12px] font-medium text-[#161616] hover:border-[#008749] flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <LocateFixed size={14} />
              Recenter
            </button>
          </div>

          <LiveTrackingMap
            store={storeLoc}
            customer={customerCoords}
            rider={
              liveRider && order.deliveryPartner
                ? {
                    lat: liveRider.lat,
                    lng: liveRider.lng,
                    name: order.deliveryPartner.name,
                    lastLocationAt: liveRider.lastLocationAt,
                  }
                : null
            }
            showRider={!isDelivered && !isCancelled && settings?.liveTrackingEnabled !== false}
            staleGpsThresholdSec={settings?.staleGpsThresholdSec ?? 60}
            tileUrl={settings?.mapTileUrl}
            recenterSignal={recenterSignal}
            heightClass="h-[360px] lg:h-[420px]"
          />
        </section>
      </div>

      {/* Modals & Chat Drawer */}
      <RatingModal
        open={ratingOpen}
        onClose={() => setRatingOpen(false)}
        orderId={order.id}
        onSubmitted={(rating: OrderRatingDto) =>
          setOrder((prev) => (prev ? { ...prev, rating } : prev))
        }
      />
      <CancelOrderModal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        orderId={order.id}
        onCancelled={(updated) => setOrder(updated)}
      />
      {order.deliveryPartner && user && (
        <OrderChatDrawer
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          orderId={order.id}
          partnerName={order.deliveryPartner.name}
          currentUserId={user.id}
          socket={socket}
          fetcher={customerApi}
          closed={isDelivered || isCancelled}
        />
      )}
    </main>
  );
}
