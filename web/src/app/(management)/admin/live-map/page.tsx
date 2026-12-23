'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { AlertTriangle, Clock, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminApi } from '@/lib/api';
import type { OrderDto, UserDto } from '@/shared/types';
import { formatInrFromPaise } from '@/shared/constants';

const LiveTrackingMap = dynamic(() => import('@/components/tracking/LiveTrackingMap'), {
  ssr: false,
  loading: () => (
    <div className="h-[460px] rounded-[12px] bg-[#EFFAF3] border border-[#E8E8E8] flex items-center justify-center text-xs text-[#525252]">
      Loading live delivery map…
    </div>
  ),
});

type LiveMapOrder = OrderDto & { isDelayed?: boolean; isGpsStale?: boolean };
type LiveMapPartner = UserDto & { isGpsStale?: boolean };

interface LiveMapResponse {
  success: true;
  storeLocation: { name: string; lat: number; lng: number };
  settings: {
    liveTrackingEnabled: boolean;
    staleGpsThresholdSec: number;
    deliveryDelayThresholdMin: number;
    mapTileUrl: string | null;
  };
  orders: LiveMapOrder[];
  partners: LiveMapPartner[];
}

export default function AdminLiveMapPage() {
  const [data, setData] = useState<LiveMapResponse | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [recenterSignal, setRecenterSignal] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await adminApi.get<LiveMapResponse>('/admin/live-map');
      setData(res);
      if (!selectedOrderId && res.orders.length > 0) {
        setSelectedOrderId(res.orders[0].id);
      }
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load live delivery map');
    } finally {
      setLoading(false);
    }
  }, [selectedOrderId]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 10_000);
    return () => clearInterval(t);
  }, [load]);

  const selectedOrder = data?.orders.find((o) => o.id === selectedOrderId) ?? null;
  const waitingCount = data?.orders.filter((o) => !o.deliveryPartnerId).length ?? 0;
  const delayedCount = data?.orders.filter((o) => o.isDelayed).length ?? 0;
  const stalePartners = data?.partners.filter((p) => p.deliveryProfile?.isOnline && p.isGpsStale).length ?? 0;

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616] tracking-tight">
            Live Delivery Map
          </h2>
          <p className="text-xs sm:text-sm text-[#525252] mt-0.5">
            Monitor store dispatches, active partners, delayed deliveries, and stale GPS signals.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void load();
            setRecenterSignal((s) => s + 1);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#E8E8E8] text-xs font-bold hover:border-[#008749] cursor-pointer"
        >
          <RefreshCw size={14} />
          Refresh Now
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div className="admin-card p-4">
          <p className="text-[11px] font-bold uppercase text-[#737373]">Active Orders</p>
          <p className="text-2xl font-extrabold text-[#161616] tabular-nums mt-1">
            {data?.orders.length ?? 0}
          </p>
        </div>
        <div className="admin-card p-4">
          <p className="text-[11px] font-bold uppercase text-[#737373]">Awaiting Partner</p>
          <p className="text-2xl font-extrabold text-[#006B39] tabular-nums mt-1">{waitingCount}</p>
        </div>
        <div className="admin-card p-4">
          <p className="text-[11px] font-bold uppercase text-[#737373]">Delayed Orders</p>
          <p className="text-2xl font-extrabold text-[#DC2626] tabular-nums mt-1">{delayedCount}</p>
        </div>
        <div className="admin-card p-4">
          <p className="text-[11px] font-bold uppercase text-[#737373]">Stale GPS Partners</p>
          <p className="text-2xl font-extrabold text-[#8A6D00] tabular-nums mt-1">{stalePartners}</p>
        </div>
      </div>

      {loading || !data ? (
        <div className="admin-card p-12 text-center text-sm text-[#737373]">
          Loading live monitoring data…
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Active orders sidebar */}
          <div className="lg:col-span-4 admin-card divide-y divide-[#E8E8E8] max-h-[520px] overflow-y-auto">
            {data.orders.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#737373]">
                No active orders right now.
              </div>
            ) : (
              data.orders.map((order) => {
                const active = order.id === selectedOrderId;
                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => {
                      setSelectedOrderId(order.id);
                      setRecenterSignal((s) => s + 1);
                    }}
                    className={`w-full text-left p-3.5 cursor-pointer transition-colors ${
                      active ? 'bg-[#EFFAF3]' : 'hover:bg-[#F7F8FA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#161616]">
                        #{order.orderNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-white border border-[#E8E8E8] text-[#006B39]">
                        {order.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-[#525252] mt-1 truncate">
                      {order.customer?.name} · {formatInrFromPaise(order.totalPaise)}
                    </p>
                    <div className="flex flex-wrap gap-1.5 mt-1.5 text-[10px] font-bold">
                      {order.deliveryPartner ? (
                        <span className="text-[#006B39]">Rider: {order.deliveryPartner.name}</span>
                      ) : (
                        <span className="text-[#8A6D00]">Unassigned</span>
                      )}
                      {order.isDelayed && (
                        <span className="inline-flex items-center gap-0.5 text-[#DC2626]">
                          <Clock size={10} /> Delayed
                        </span>
                      )}
                      {order.isGpsStale && (
                        <span className="inline-flex items-center gap-0.5 text-[#8A6D00]">
                          <AlertTriangle size={10} /> Stale GPS
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Interactive Map */}
          <div className="lg:col-span-8 admin-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#161616]">
                {selectedOrder
                  ? `Order #${selectedOrder.orderNumber} — ${selectedOrder.deliveryPartner?.name || 'Awaiting Partner'}`
                  : data.storeLocation.name}
              </h3>
              {selectedOrder?.remainingDistanceKm != null && (
                <span className="text-xs font-bold text-[#006B39] tabular-nums">
                  {selectedOrder.remainingDistanceKm.toFixed(1)} km remaining
                </span>
              )}
            </div>
            <LiveTrackingMap
              store={data.storeLocation}
              customer={
                selectedOrder?.addressSnapshot?.lat != null &&
                selectedOrder?.addressSnapshot?.lng != null
                  ? {
                      lat: selectedOrder.addressSnapshot.lat,
                      lng: selectedOrder.addressSnapshot.lng,
                      label: selectedOrder.customer?.name || 'Customer',
                    }
                  : null
              }
              rider={
                selectedOrder?.deliveryPartner?.currentLat != null &&
                selectedOrder?.deliveryPartner?.currentLng != null
                  ? {
                      lat: selectedOrder.deliveryPartner.currentLat,
                      lng: selectedOrder.deliveryPartner.currentLng,
                      name: selectedOrder.deliveryPartner.name,
                      lastLocationAt: selectedOrder.deliveryPartner.lastLocationAt,
                    }
                  : null
              }
              showRider={Boolean(selectedOrder?.deliveryPartner)}
              staleGpsThresholdSec={data.settings.staleGpsThresholdSec}
              tileUrl={data.settings.mapTileUrl}
              recenterSignal={recenterSignal}
              heightClass="h-[440px]"
            />
          </div>
        </div>
      )}
    </AdminShell>
  );
}
