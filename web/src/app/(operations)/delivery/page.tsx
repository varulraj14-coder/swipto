'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  MapPin,
  MessageCircle,
  Navigation,
  PackageCheck,
  Power,
  RefreshCw,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { deliveryApi } from '@/lib/api';
import { useAuth } from '@/providers/AuthProvider';
import { formatInr } from '@/shared/constants';
import {
  SOCKET_EVENTS,
  type DeliveryOfferPayload,
  type DeliveryStatsDto,
  type OrderDto,
} from '@/shared/types';
import { OrderChatDrawer } from '@/components/tracking/OrderChatDrawer';

export default function DeliveryDashboardPage() {
  const { user, socket } = useAuth();
  const [isOnline, setIsOnline] = useState(false);
  const [stats, setStats] = useState<DeliveryStatsDto | null>(null);
  const [activeOrder, setActiveOrder] = useState<OrderDto | null>(null);
  const [availableOrders, setAvailableOrders] = useState<OrderDto[]>([]);
  const [liveOffers, setLiveOffers] = useState<DeliveryOfferPayload[]>([]);
  const [pickupOtp, setPickupOtp] = useState('');
  const [deliveryOtp, setDeliveryOtp] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [gpsSharing, setGpsSharing] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const lastGpsSentRef = useRef(0);

  const loadDashboard = useCallback(async () => {
    try {
      const [statusRes, statsRes, activeRes, availRes] = await Promise.all([
        deliveryApi.get<{ success?: true; isOnline: boolean }>('/delivery/status'),
        deliveryApi.get<{ success: true; stats: DeliveryStatsDto }>('/delivery/stats'),
        deliveryApi.get<{ success: true; orders?: OrderDto[]; order?: OrderDto | null }>(
          '/delivery/active-order',
        ),
        deliveryApi.get<{ success: true; orders: OrderDto[] }>('/delivery/available-orders'),
      ]);
      setIsOnline(statusRes.isOnline);
      setStats(statsRes.stats);
      setActiveOrder(activeRes.orders?.[0] ?? activeRes.order ?? null);
      setAvailableOrders(availRes.orders);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load delivery operations');
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-share GPS every 6s ONLY during authorized active delivery
  useEffect(() => {
    if (!activeOrder || !isOnline || !navigator.geolocation) {
      setGpsSharing(false);
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastGpsSentRef.current < 6000) return;
        lastGpsSentRef.current = now;
        setGpsSharing(true);
        const coords = {
          orderId: activeOrder.id,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        if (socket?.connected) {
          socket.emit(SOCKET_EVENTS.PARTNER_LOCATION, coords);
        } else {
          void deliveryApi.patch('/delivery/location', coords).catch(() => {});
        }
      },
      () => setGpsSharing(false),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 },
    );
    return () => {
      navigator.geolocation.clearWatch(watchId);
      setGpsSharing(false);
    };
  }, [activeOrder, isOnline, socket]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!socket) return;

    const onNewRequest = (offer: DeliveryOfferPayload) => {
      toast.success(`New delivery offer #${offer.orderNumber}`);
      setLiveOffers((prev) =>
        prev.some((o) => o.orderId === offer.orderId) ? prev : [offer, ...prev],
      );
    };

    const onExpired = (data: { orderId: string }) => {
      setLiveOffers((prev) => prev.filter((o) => o.orderId !== data.orderId));
    };

    const onAccepted = () => {
      toast.success('Order assigned to you!');
      setLiveOffers([]);
      void loadDashboard();
    };

    const onAlreadyTaken = () => {
      toast.error('Order was already accepted by another partner');
      void loadDashboard();
    };

    socket.on(SOCKET_EVENTS.ORDER_NEW_REQUEST, onNewRequest);
    socket.on(SOCKET_EVENTS.ORDER_REQUEST_EXPIRED, onExpired);
    socket.on(SOCKET_EVENTS.ORDER_ACCEPT_CONFIRMED, onAccepted);
    socket.on(SOCKET_EVENTS.ORDER_ALREADY_TAKEN, onAlreadyTaken);

    return () => {
      socket.off(SOCKET_EVENTS.ORDER_NEW_REQUEST, onNewRequest);
      socket.off(SOCKET_EVENTS.ORDER_REQUEST_EXPIRED, onExpired);
      socket.off(SOCKET_EVENTS.ORDER_ACCEPT_CONFIRMED, onAccepted);
      socket.off(SOCKET_EVENTS.ORDER_ALREADY_TAKEN, onAlreadyTaken);
    };
  }, [socket, loadDashboard]);

  const handleToggleOnline = async () => {
    setBusy(true);
    try {
      const res = await deliveryApi.patch<{ isOnline: boolean }>(
        '/delivery/toggle-status',
        { isOnline: !isOnline },
      );
      setIsOnline(res.isOnline);
      socket?.emit(
        res.isOnline ? SOCKET_EVENTS.PARTNER_GO_ONLINE : SOCKET_EVENTS.PARTNER_GO_OFFLINE,
      );
      toast.success(res.isOnline ? 'You are now ONLINE' : 'You are now OFFLINE');
    } catch (err) {
      toast.error((err as Error).message || 'Could not update status');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await deliveryApi.patch('/delivery/location', {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            orderId: activeOrder?.id,
          });
          toast.success('GPS location updated');
        } catch (err) {
          toast.error((err as Error).message || 'Failed to update location');
        }
      },
      () => toast.error('Unable to read GPS coordinates'),
    );
  };

  const handleVerifyPickupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;
    setBusy(true);
    try {
      await deliveryApi.post('/delivery/verify-pickup-otp', {
        orderId: activeOrder.id,
        otp: pickupOtp,
      });
      toast.success('Pickup verified! Order is now on the way.');
      setPickupOtp('');
      await loadDashboard();
    } catch (err) {
      toast.error((err as Error).message || 'Invalid pickup OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyDeliveryOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;
    setBusy(true);
    try {
      await deliveryApi.post(`/delivery/order/${activeOrder.id}/verify-delivery`, {
        otp: deliveryOtp,
      });
      toast.success('Delivery completed!');
      setDeliveryOtp('');
      await loadDashboard();
    } catch (err) {
      toast.error((err as Error).message || 'Invalid delivery OTP');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-9 h-9 border-4 border-brand-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Delivery Operations
          </h1>
          <p className="text-sm text-[#A1ACB8] mt-1">
            Manage availability, active dispatches, and OTP handoffs.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleUpdateLocation}
            className="min-h-[48px] px-4 rounded-xl bg-[#242A32] border border-[#303843] text-sm font-semibold text-white hover:bg-[#303843] inline-flex items-center gap-2 cursor-pointer"
          >
            <MapPin className="w-4 h-4 text-brand-primary" />
            Sync GPS
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleToggleOnline()}
            className={`min-h-[48px] px-5 rounded-xl text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              isOnline
                ? 'bg-[#0F7D45] text-white hover:opacity-95'
                : 'bg-[#242A32] border border-[#303843] text-[#A1ACB8] hover:text-white'
            }`}
          >
            <Power className="w-4 h-4" />
            {isOnline ? 'ONLINE' : 'OFFLINE'}
          </button>

          <button
            type="button"
            onClick={() => void loadDashboard()}
            aria-label="Refresh dashboard"
            className="min-h-[48px] w-12 rounded-xl bg-[#1B2026] border border-[#303843] flex items-center justify-center text-[#A1ACB8] hover:text-white cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#1B2026] border border-[#303843] rounded-2xl p-4">
            <p className="text-xs font-semibold text-[#A1ACB8]">Today&apos;s Orders</p>
            <p className="text-2xl font-extrabold text-white tabular-nums mt-1">
              {stats.todayOrders}
            </p>
          </div>
          <div className="bg-[#1B2026] border border-[#303843] rounded-2xl p-4">
            <p className="text-xs font-semibold text-[#A1ACB8]">Today&apos;s Earnings</p>
            <p className="text-2xl font-extrabold text-[#0F7D45] tabular-nums mt-1">
              {formatInr(stats.todayEarnings)}
            </p>
          </div>
          <div className="bg-[#1B2026] border border-[#303843] rounded-2xl p-4">
            <p className="text-xs font-semibold text-[#A1ACB8]">COD Collected Today</p>
            <p className="text-2xl font-extrabold text-white tabular-nums mt-1">
              {formatInr(stats.todayCodCollected)}
            </p>
          </div>
          <div className="bg-[#1B2026] border border-[#303843] rounded-2xl p-4">
            <p className="text-xs font-semibold text-[#A1ACB8]">Settlement Status</p>
            <p className="text-lg font-extrabold text-white mt-1.5">{stats.settlementStatus}</p>
          </div>
        </div>
      )}

      {/* Active Order */}
      <section className="bg-[#1B2026] border border-[#303843] rounded-2xl p-5 sm:p-6">
        <h2 className="font-display text-lg font-bold text-white mb-4">Active Delivery</h2>
        {activeOrder ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#303843]">
              <div>
                <p className="text-sm font-bold text-white">Order #{activeOrder.orderNumber}</p>
                <p className="text-xs text-[#A1ACB8] mt-0.5">
                  Customer: {activeOrder.customer?.name} ({activeOrder.customer?.phone})
                </p>
                <p className="text-xs text-[#A1ACB8] mt-0.5">
                  Drop:{' '}
                  {[
                    activeOrder.addressSnapshot.houseNo,
                    activeOrder.addressSnapshot.buildingName,
                    activeOrder.addressSnapshot.street,
                    activeOrder.addressSnapshot.area,
                    activeOrder.addressSnapshot.landmark
                      ? `Near ${activeOrder.addressSnapshot.landmark}`
                      : null,
                    activeOrder.addressSnapshot.city,
                  ]
                    .filter(Boolean)
                    .join(', ')}{' '}
                  - {activeOrder.addressSnapshot.pincode}
                </p>
                {((activeOrder.deliveryInstructions?.length ?? 0) > 0 ||
                  activeOrder.deliveryNote) && (
                  <div className="mt-2 p-2.5 rounded-xl bg-[#242A32] border border-[#0F7D45]/40 text-xs text-[#D4EFE0]">
                    <span className="font-bold text-[#FFD600]">Instructions: </span>
                    {[...(activeOrder.deliveryInstructions ?? []), activeOrder.deliveryNote ?? '']
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                )}
              </div>
              <div className="text-right">
                <span className="inline-flex px-3 py-1 rounded-full text-xs font-bold bg-brand-primary/20 text-[#FBEAE6]">
                  {activeOrder.status}
                </span>
                <p className="text-sm font-extrabold text-white tabular-nums mt-1">
                  {formatInr(activeOrder.totalAmount)} ({activeOrder.payment?.method ?? 'COD'})
                </p>
              </div>
            </div>

            {activeOrder.status === 'ASSIGNED' && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy || Boolean(activeOrder.arrivedAtStoreAt)}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await deliveryApi.post(`/delivery/order/${activeOrder.id}/arrive-store`, {});
                        toast.success('Marked arrived at store');
                        await loadDashboard();
                      } catch (err) {
                        toast.error((err as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-[#242A32] border border-[#303843] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Store className="w-4 h-4 text-[#FFD600]" />
                    {activeOrder.arrivedAtStoreAt ? 'Arrived at Store ✓' : 'Arrived at Store'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatOpen(true)}
                    className="min-h-[42px] px-4 rounded-xl bg-[#242A32] border border-[#303843] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 text-[#0F7D45]" />
                    Chat Customer
                  </button>
                </div>
                <form onSubmit={handleVerifyPickupOtp} className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    maxLength={4}
                    required
                    value={pickupOtp}
                    onChange={(e) => setPickupOtp(e.target.value)}
                    placeholder="Enter 4-digit Pickup OTP"
                    className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#111417] border border-[#303843] text-white placeholder:text-[#A1ACB8] text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[48px] px-5 rounded-xl bg-brand-primary text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Verify Pickup OTP
                  </button>
                </form>
              </div>
            )}

            {(activeOrder.status === 'PICKED_UP' || activeOrder.status === 'ON_THE_WAY') && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2 items-center">
                  {gpsSharing && (
                    <span className="px-3 py-1.5 rounded-full bg-[#0F7D45]/20 text-[#86EFAC] text-xs font-bold inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#22C55E] animate-pulse" />
                      Sharing Live GPS
                    </span>
                  )}
                  {activeOrder.status === 'PICKED_UP' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await deliveryApi.post(`/delivery/order/${activeOrder.id}/start-delivery`, {});
                          toast.success('Trip started — live tracking active!');
                          await loadDashboard();
                        } catch (err) {
                          toast.error((err as Error).message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-[#FFD600] text-[#161616] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Navigation className="w-4 h-4" />
                      Start Delivery
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy || Boolean(activeOrder.arrivedAtCustomerAt)}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await deliveryApi.post(`/delivery/order/${activeOrder.id}/arrive-customer`, {});
                        toast.success('Customer notified of your arrival');
                        await loadDashboard();
                      } catch (err) {
                        toast.error((err as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-[#242A32] border border-[#303843] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {activeOrder.arrivedAtCustomerAt ? 'Arrived at Customer ✓' : 'Arrived at Customer'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatOpen(true)}
                    className="min-h-[40px] px-4 rounded-xl bg-[#242A32] border border-[#303843] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 text-[#0F7D45]" />
                    Chat Customer
                  </button>
                </div>
                <form onSubmit={handleVerifyDeliveryOtp} className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    maxLength={4}
                    required
                    value={deliveryOtp}
                    onChange={(e) => setDeliveryOtp(e.target.value)}
                    placeholder="Enter 4-digit Customer Delivery OTP"
                    className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#111417] border border-[#303843] text-white placeholder:text-[#A1ACB8] text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[48px] px-5 rounded-xl bg-[#0F7D45] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <PackageCheck className="w-4 h-4" />
                    Complete Delivery
                  </button>
                </form>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-[#A1ACB8]">
            No active delivery right now. Toggle ONLINE to receive dispatch offers.
          </p>
        )}
      </section>

      {/* Live Socket Offers & Available Orders */}
      {(liveOffers.length > 0 || availableOrders.length > 0) && (
        <section className="bg-[#1B2026] border border-[#303843] rounded-2xl p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-white">Available Dispatch Requests</h2>

          {liveOffers.map((offer) => (
            <div
              key={offer.orderId}
              className="p-4 rounded-xl bg-[#242A32] border border-brand-primary/50 flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <p className="text-sm font-bold text-white">
                  Offer #{offer.orderNumber} ({offer.itemCount} items)
                </p>
                <p className="text-xs text-[#A1ACB8] mt-0.5">{offer.deliveryLocality}</p>
                <p className="text-xs font-semibold text-[#0F7D45] mt-1 tabular-nums">
                  Est. Commission: {formatInr(offer.commission)}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => socket?.emit(SOCKET_EVENTS.ORDER_ACCEPT, { orderId: offer.orderId })}
                  className="min-h-[48px] px-5 rounded-xl bg-[#0F7D45] text-white font-bold text-sm cursor-pointer"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => {
                    socket?.emit(SOCKET_EVENTS.ORDER_DECLINE, { orderId: offer.orderId });
                    setLiveOffers((prev) => prev.filter((o) => o.orderId !== offer.orderId));
                  }}
                  className="min-h-[48px] px-4 rounded-xl bg-[#1B2026] border border-[#303843] text-[#A1ACB8] font-semibold text-sm cursor-pointer"
                >
                  Decline
                </button>
              </div>
            </div>
          ))}

          {availableOrders.map((order) => (
            <div
              key={order.id}
              className="p-4 rounded-xl bg-[#242A32] border border-[#303843] flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <p className="text-sm font-bold text-white">Order #{order.orderNumber}</p>
                <p className="text-xs text-[#A1ACB8] mt-0.5">
                  {order.addressSnapshot.street}, {order.addressSnapshot.city}
                </p>
                <p className="text-xs text-white tabular-nums mt-1">
                  Total: {formatInr(order.totalAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => socket?.emit(SOCKET_EVENTS.ORDER_ACCEPT, { orderId: order.id })}
                className="min-h-[48px] px-5 rounded-xl bg-brand-primary text-white font-bold text-sm cursor-pointer"
              >
                Accept Order
              </button>
            </div>
          ))}
        </section>
      )}
      {activeOrder && user && (
        <OrderChatDrawer
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          orderId={activeOrder.id}
          partnerName={activeOrder.customer?.name || 'Customer'}
          currentUserId={user.id}
          socket={socket}
          fetcher={deliveryApi}
          quickReplies={['Reached the store', 'On my way to you', 'Arrived at your gate', 'Please share OTP after receiving']}
        />
      )}
    </div>
  );
}
