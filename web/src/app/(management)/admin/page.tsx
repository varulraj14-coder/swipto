'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  IndianRupee,
  Package,
  ShoppingBag,
  Users,
  Zap,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type { AdminDashboardStatsDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminApi } from '@/lib/api';
import { useAdmin } from '@/providers/AdminProvider';

export default function AdminDashboardPage() {
  const { user, recentLiveOrders } = useAdmin();
  const [stats, setStats] = useState<AdminDashboardStatsDto | null>(null);
  const [restockValues, setRestockValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = async () => {
    setError(null);
    try {
      const res = await adminApi.getAdminDashboardStats();
      setStats(res.stats);
    } catch (err) {
      const msg = (err as Error).message || 'Failed to load dashboard stats';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    void fetchStats();
  }, [user]);

  const handleRestock = async (productId: string) => {
    const val = Number(restockValues[productId]);
    if (Number.isNaN(val) || val < 0) {
      toast.error('Enter a valid non-negative stock value');
      return;
    }
    try {
      await adminApi.patch(`/products/${productId}/stock`, { stock: val });
      toast.success('Stock updated!');
      setRestockValues((prev) => ({ ...prev, [productId]: '' }));
      void fetchStats();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to update stock');
    }
  };

  const maxWeeklyRev = Math.max(1, ...(stats?.weeklyRevenue.map((d) => d.revenue) ?? [1]));

  return (
    <AdminShell>
      {loading ? (
        <div className="p-12 text-center text-sm font-medium text-[#525252]">
          Loading dashboard metrics...
        </div>
      ) : error || !stats ? (
        <div className="admin-card p-8 text-center max-w-md mx-auto my-8">
          <p className="text-base font-bold text-[#161616]">Could not load dashboard metrics</p>
          <p className="text-sm text-[#525252] mt-1">{error || 'Please try again.'}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void fetchStats();
            }}
            className="admin-btn-primary mt-4"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Welcome Banner matching storefront hero style */}
          <section className="rounded-2xl bg-[#006B39] text-white p-6 md:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider bg-[#FFD600] text-[#161616] px-3 py-1 rounded-full">
                <Zap size={12} fill="currentColor" aria-hidden="true" />
                Live Operations
              </span>
              <h2 className="text-xl md:text-2xl font-extrabold mt-3 tracking-tight">
                Welcome back, {user?.name || 'Admin'}
              </h2>
              <p className="text-sm text-white/85 mt-1">
                Manage catalog, promotions, live orders, and customer requests from one place.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <Link
                href="/admin/orders"
                className="inline-flex items-center gap-2 bg-[#FFD600] hover:bg-[#F5CC00] text-[#161616] font-bold text-xs px-4 py-2.5 rounded-xl transition-colors"
              >
                <span>View Orders</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <Link
                href="/admin/products"
                className="inline-flex items-center gap-2 bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-4 py-2.5 rounded-xl border border-white/20 transition-colors"
              >
                Manage Products
              </Link>
            </div>
          </section>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="admin-card p-5">
              <div className="flex justify-between items-center mb-3">
                <span className="w-10 h-10 bg-[#EFFAF3] text-[#008749] rounded-xl flex items-center justify-center">
                  <IndianRupee size={20} />
                </span>
                <span className="admin-pill">Verified</span>
              </div>
              <p className="text-xs font-semibold text-[#525252]">Total Net Revenue</p>
              <h3 className="text-2xl font-extrabold text-[#161616] mt-1 tabular-nums">
                ₹{stats.totalRevenue.toLocaleString('en-IN')}
              </h3>
            </div>

            <div className="admin-card p-5">
              <div className="flex justify-between items-center mb-3">
                <span className="w-10 h-10 bg-[#EAF4FF] text-[#0369A1] rounded-xl flex items-center justify-center">
                  <ShoppingBag size={20} />
                </span>
                <span className="text-[11px] font-bold text-[#006B39] bg-[#EFFAF3] px-2.5 py-1 rounded-full tabular-nums">
                  {stats.activeOrders} Active
                </span>
              </div>
              <p className="text-xs font-semibold text-[#525252]">Gross Orders</p>
              <h3 className="text-2xl font-extrabold text-[#161616] mt-1 tabular-nums">
                {stats.totalOrders}
              </h3>
            </div>

            <div className="admin-card p-5">
              <div className="flex justify-between items-center mb-3">
                <span className="w-10 h-10 bg-[#FFF3E6] text-[#C75000] rounded-xl flex items-center justify-center">
                  <Package size={20} />
                </span>
                <Link
                  href="/admin/products"
                  className="text-xs font-bold text-[#008749] hover:underline"
                >
                  Manage →
                </Link>
              </div>
              <p className="text-xs font-semibold text-[#525252]">Low Stock (≤10)</p>
              <h3 className="text-2xl font-extrabold text-[#161616] mt-1 tabular-nums">
                {stats.lowStockProducts}
              </h3>
            </div>

            <div className="admin-card p-5">
              <div className="flex justify-between items-center mb-3">
                <span className="w-10 h-10 bg-[#FFFBE6] text-[#8A6D00] rounded-xl flex items-center justify-center">
                  <Users size={20} />
                </span>
                <span className="text-[11px] font-bold text-[#525252] bg-[#F7F8FA] border border-[#E8E8E8] px-2.5 py-1 rounded-full tabular-nums">
                  {stats.fulfillmentRate !== null ? `${stats.fulfillmentRate}%` : 'N/A'} rate
                </span>
              </div>
              <p className="text-xs font-semibold text-[#525252]">Partners Online</p>
              <h3 className="text-2xl font-extrabold text-[#161616] mt-1 tabular-nums">
                {stats.onlinePartners}
              </h3>
            </div>
          </div>

          {/* Chart & Logistics Health */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 admin-card p-6">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-base font-extrabold text-[#161616]">7-Day Revenue (IST)</h3>
                <span className="admin-pill">Weekly</span>
              </div>
              <div className="h-56 flex items-end gap-3 sm:gap-5 pt-4">
                {stats.weeklyRevenue.map((day) => {
                  const pct = Math.max(5, Math.round((day.revenue / maxWeeklyRev) * 100));
                  return (
                    <div key={day.name} className="flex-1 flex flex-col items-center gap-2 min-w-0">
                      <span className="text-[11px] font-bold text-[#525252] tabular-nums truncate">
                        ₹{day.revenue}
                      </span>
                      <div className="w-full bg-[#EFFAF3] rounded-t-xl h-40 flex items-end overflow-hidden border border-[#E2F3E9]">
                        <div
                          className="w-full bg-[#008749] rounded-t-xl transition-all"
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="text-xs font-bold text-[#737373]">{day.name}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-[#EFFAF3] border border-[#CFEBD9] p-6 flex flex-col justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#006B39] mb-5">Logistics Health</h3>
                <div className="space-y-5">
                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-2">
                      <span className="text-[#525252]">Fulfillment Rate</span>
                      <span className="font-extrabold text-[#006B39] tabular-nums">
                        {stats.fulfillmentRate !== null ? `${stats.fulfillmentRate}%` : 'No data'}
                      </span>
                    </div>
                    <div className="h-2.5 bg-white rounded-full overflow-hidden border border-[#CFEBD9]">
                      <div
                        className="h-full bg-[#008749] rounded-full"
                        style={{ width: `${stats.fulfillmentRate ?? 0}%` }}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="bg-white rounded-xl p-3.5 border border-[#DCEFE3]">
                      <p className="text-[11px] font-semibold text-[#525252]">Delivered</p>
                      <p className="text-lg font-extrabold text-[#006B39] mt-0.5 tabular-nums">
                        {stats.deliveredOrders}
                      </p>
                    </div>
                    <div className="bg-white rounded-xl p-3.5 border border-[#DCEFE3]">
                      <p className="text-[11px] font-semibold text-[#525252]">Cancelled</p>
                      <p className="text-lg font-extrabold text-[#DC2626] mt-0.5 tabular-nums">
                        {stats.cancelledOrders}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <Link href="/admin/products" className="admin-btn-primary mt-6 w-full">
                Restock View ({stats.lowStockProducts} alerts)
              </Link>
            </div>
          </div>

          {/* Live Feed & Stock Watchlist */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="admin-card p-6">
              <h3 className="text-base font-extrabold text-[#161616] mb-4 flex items-center gap-2">
                <Bell size={17} className="text-[#008749]" />
                <span>Live Orders Feed</span>
              </h3>
              {recentLiveOrders.length === 0 ? (
                <div className="rounded-xl bg-[#F7F8FA] border border-dashed border-[#E8E8E8] py-10 text-center">
                  <p className="text-sm font-semibold text-[#525252]">Waiting for new live orders...</p>
                  <p className="text-xs text-[#737373] mt-1">
                    Incoming orders appear here in real time.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {recentLiveOrders.map((o) => (
                    <div
                      key={o.id}
                      className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E8E8E8] border-l-4 border-l-[#008749] flex justify-between items-center gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#161616] truncate">{o.orderNumber}</p>
                        <p className="text-xs text-[#525252] tabular-nums">
                          {o.customer?.name ?? 'Customer'} • ₹{o.totalAmount}
                        </p>
                      </div>
                      <span className="admin-pill uppercase shrink-0">
                        {o.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="admin-card p-6">
              <h3 className="text-base font-extrabold text-[#161616] mb-4">Stock Watchlist</h3>
              {stats.lowStock.length === 0 ? (
                <div className="rounded-xl bg-[#EFFAF3] border border-[#CFEBD9] py-10 text-center">
                  <p className="text-sm font-bold text-[#006B39]">All stock levels are healthy</p>
                  <p className="text-xs text-[#525252] mt-1">No products at or below threshold.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {stats.lowStock.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-[#FFF3E6] border border-[#FFD8B3] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#161616] truncate">{item.name}</p>
                        <p className="text-xs font-bold text-[#C75000] tabular-nums">
                          Current stock: {item.stock}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <input
                          type="number"
                          min={0}
                          placeholder="Qty"
                          value={restockValues[item.id] ?? ''}
                          onChange={(e) =>
                            setRestockValues((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          className="w-20 bg-white border border-[#E8E8E8] rounded-xl px-2.5 py-2 text-xs font-semibold tabular-nums focus:outline-none focus:border-[#008749]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleRestock(item.id)}
                          className="px-3.5 py-2 bg-[#008749] hover:bg-[#006B39] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
                        >
                          Update
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
