'use client';

import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import toast from 'react-hot-toast';
import type { AdminAnalyticsDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminApi } from '@/lib/api';

export default function AdminAnalyticsPage() {
  const [range, setRange] = useState<'7d' | '30d' | '90d'>('30d');
  const [data, setData] = useState<AdminAnalyticsDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    adminApi
      .getAdminAnalytics(range)
      .then((res) => setData(res))
      .catch(() => toast.error('Failed to load analytics'))
      .finally(() => setLoading(false));
  }, [range]);

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ['Date', 'Revenue (INR)', 'Orders'],
      ...data.revenueOverTime.map((r) => [r.date, String(r.revenue), String(r.orders)]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `swipto-analytics-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminShell>
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616] tracking-tight">
            Business Intelligence
          </h2>
          <p className="text-xs sm:text-sm text-[#525252] mt-0.5">
            Live sales, orders, and top-selling products.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as '7d' | '30d' | '90d')}
            className="admin-input !w-auto bg-white font-semibold text-xs"
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
          </select>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!data}
            className="admin-btn-primary"
          >
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>

      {loading || !data ? (
        <div className="p-12 text-center text-sm text-[#737373]">Generating reports...</div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="admin-card p-5">
              <p className="text-xs font-semibold text-[#525252]">Net Sales</p>
              <h3 className="text-2xl font-extrabold text-[#161616] mt-1 tabular-nums">
                ₹{data.netSales.toLocaleString('en-IN')}
              </h3>
            </div>
            <div className="admin-card p-5">
              <p className="text-xs font-semibold text-[#525252]">Total Orders</p>
              <h3 className="text-2xl font-extrabold text-[#161616] mt-1 tabular-nums">
                {data.totalOrders}
              </h3>
              <p className="text-xs text-[#008749] font-bold mt-1">
                {data.fulfillmentRate !== null
                  ? `${data.fulfillmentRate}% Fulfillment`
                  : 'No completed data'}
              </p>
            </div>
            <div className="admin-card p-5">
              <p className="text-xs font-semibold text-[#525252]">New Customers</p>
              <h3 className="text-2xl font-extrabold text-[#161616] mt-1 tabular-nums">
                {data.newCustomers}
              </h3>
            </div>
            <div className="admin-card p-5">
              <p className="text-xs font-semibold text-[#525252]">Avg Order Value</p>
              <h3 className="text-2xl font-extrabold text-[#161616] mt-1 tabular-nums">
                ₹{data.avgOrderValue}
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="admin-card p-6">
              <h3 className="text-base font-extrabold text-[#161616] mb-4">Orders by Status</h3>
              {data.ordersByStatus.length === 0 ? (
                <p className="text-sm text-[#737373] py-8 text-center">No order data available</p>
              ) : (
                <div className="space-y-3">
                  {data.ordersByStatus.map((s) => (
                    <div
                      key={s.name}
                      className="flex justify-between items-center text-sm bg-[#F7F8FA] px-4 py-3 rounded-xl border border-[#E8E8E8]"
                    >
                      <span className="font-bold text-[#161616]">{s.name.replace(/_/g, ' ')}</span>
                      <span className="admin-pill tabular-nums">{s.value}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="admin-card p-6">
              <h3 className="text-base font-extrabold text-[#161616] mb-4">Top Selling Products</h3>
              {data.topProducts.length === 0 ? (
                <p className="text-sm text-[#737373] py-8 text-center">No sales recorded yet</p>
              ) : (
                <div className="space-y-3">
                  {data.topProducts.map((p) => (
                    <div
                      key={p.id}
                      className="flex justify-between items-center text-sm bg-[#F7F8FA] px-4 py-3 rounded-xl border border-[#E8E8E8]"
                    >
                      <span className="font-bold text-[#161616]">{p.name}</span>
                      <span className="text-xs font-bold text-[#008749] tabular-nums">
                        {p.soldCount} sold • ₹{p.price}
                      </span>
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
