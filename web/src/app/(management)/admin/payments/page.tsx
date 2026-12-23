'use client';

import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import type { OrderDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminApi } from '@/lib/api';

interface PaymentStats {
  verifiedRevenue: number;
  pendingCount: number;
  failedCount: number;
}

export default function AdminPaymentsPage() {
  const [tab, setTab] = useState<'PENDING' | 'COMPLETED' | 'FAILED' | 'All'>('PENDING');
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [stats, setStats] = useState<PaymentStats>({
    verifiedRevenue: 0,
    pendingCount: 0,
    failedCount: 0,
  });

  const load = useCallback(async () => {
    try {
      const res = await adminApi.get<{
        success: true;
        orders: OrderDto[];
        paymentStats: PaymentStats;
      }>(`/admin/orders?paymentStatus=${tab}&limit=50`);
      setOrders(res.orders);
      setStats(res.paymentStats);
    } catch {
      toast.error('Failed to load payments');
    }
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleVerify = async (orderId: string) => {
    try {
      await adminApi.patch(`/admin/payments/${orderId}/verify`, {});
      toast.success('Payment verified');
      void load();
    } catch {
      toast.error('Verification failed');
    }
  };

  return (
    <AdminShell>
      <div className="mb-6">
        <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616] tracking-tight">
          Payment Verification
        </h2>
        <p className="text-xs sm:text-sm text-[#525252] mt-0.5">
          Audit Razorpay & COD collections and manually verify pending entries.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="admin-card p-5">
          <p className="text-xs font-semibold text-[#525252]">Verified Revenue</p>
          <p className="text-2xl font-extrabold text-[#008749] mt-1 tabular-nums">
            ₹{stats.verifiedRevenue.toLocaleString('en-IN')}
          </p>
        </div>
        <div className="admin-card p-5">
          <p className="text-xs font-semibold text-[#525252]">Pending Payments</p>
          <p className="text-2xl font-extrabold text-[#C75000] mt-1 tabular-nums">
            {stats.pendingCount}
          </p>
        </div>
        <div className="admin-card p-5">
          <p className="text-xs font-semibold text-[#525252]">Failed Payments</p>
          <p className="text-2xl font-extrabold text-[#DC2626] mt-1 tabular-nums">
            {stats.failedCount}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-5">
        {(['PENDING', 'COMPLETED', 'FAILED', 'All'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              tab === t
                ? 'bg-[#008749] text-white'
                : 'bg-[#EFFAF3] text-[#006B39] hover:bg-[#DDF3E6]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="admin-card overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead className="bg-[#F7F8FA] border-b border-[#E8E8E8] text-[11px] font-bold uppercase tracking-wider text-[#525252]">
            <tr>
              <th className="p-4">Order</th>
              <th className="p-4">Method</th>
              <th className="p-4">Amount</th>
              <th className="p-4">Gateway Ref</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E8E8]">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-10 text-center text-[#737373]">
                  No payments in this tab
                </td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr key={o.id} className="hover:bg-[#F7F8FA]/70">
                  <td className="p-4 font-bold text-[#161616]">{o.orderNumber}</td>
                  <td className="p-4 text-[#525252]">{o.payment?.method}</td>
                  <td className="p-4 font-extrabold text-[#161616] tabular-nums">
                    ₹{o.totalAmount}
                  </td>
                  <td className="p-4 text-xs text-[#737373] font-mono">
                    {o.payment?.gatewayPaymentId || '—'}
                  </td>
                  <td className="p-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase ${
                        o.payment?.status === 'COMPLETED'
                          ? 'bg-[#EFFAF3] text-[#006B39]'
                          : o.payment?.status === 'FAILED'
                            ? 'bg-[#FEF2F2] text-[#DC2626]'
                            : 'bg-[#FFFBE6] text-[#8A6D00]'
                      }`}
                    >
                      {o.payment?.status}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    {o.payment?.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => void handleVerify(o.id)}
                        className="px-3.5 py-1.5 bg-[#008749] hover:bg-[#006B39] text-white rounded-xl text-xs font-bold cursor-pointer"
                      >
                        Verify Payment
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
