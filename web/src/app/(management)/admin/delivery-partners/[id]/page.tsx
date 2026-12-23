'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import type { CommissionDto, UserDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminApi } from '@/lib/api';

export default function AdminPartnerDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [partner, setPartner] = useState<UserDto | null>(null);
  const [commissions, setCommissions] = useState<CommissionDto[]>([]);
  const [rate, setRate] = useState('0.15');
  const [maxOrders, setMaxOrders] = useState('1');

  const load = useCallback(async () => {
    try {
      const res = await adminApi.get<{
        success: true;
        partner: UserDto;
        commissions: CommissionDto[];
      }>(`/admin/delivery-partners/${id}`);
      setPartner(res.partner);
      setCommissions(res.commissions);
      setRate(String(res.partner.deliveryProfile?.commissionRate ?? 0.15));
      setMaxOrders(String(res.partner.deliveryProfile?.maxActiveOrders ?? 1));
    } catch {
      toast.error('Failed to load partner details');
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.patch(`/admin/delivery-partners/${id}`, {
        commissionRate: Number(rate),
        maxActiveOrders: Number(maxOrders),
      });
      toast.success('Partner settings updated');
      void load();
    } catch {
      toast.error('Update failed');
    }
  };

  const handleBulkCredit = async () => {
    try {
      await adminApi.patch(`/admin/commissions/bulk-credit/${id}`, {});
      toast.success('Pending commissions credited');
      void load();
    } catch {
      toast.error('Bulk credit failed');
    }
  };

  return (
    <AdminShell>
      <div className="flex items-center gap-3 mb-6">
        <Link
          href="/admin/delivery-partners"
          className="w-10 h-10 rounded-xl bg-white border border-[#E8E8E8] flex items-center justify-center text-[#161616] hover:bg-[#EFFAF3] hover:text-[#008749] transition-colors"
        >
          <ChevronLeft size={18} />
        </Link>
        <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616]">
          {partner?.name || 'Partner Details'}
        </h2>
      </div>

      {partner && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveSettings}
            className="admin-card p-6 grid grid-cols-1 md:grid-cols-3 gap-4 items-end"
          >
            <div>
              <label className="block text-xs font-semibold text-[#525252] mb-1.5">
                Commission Rate (0.15 = 15%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="1"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                className="admin-input tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525252] mb-1.5">
                Max Active Orders
              </label>
              <input
                type="number"
                min="1"
                max="10"
                value={maxOrders}
                onChange={(e) => setMaxOrders(e.target.value)}
                className="admin-input tabular-nums"
              />
            </div>
            <button type="submit" className="admin-btn-primary">
              Update Partner Config
            </button>
          </form>

          <div className="admin-card p-6 overflow-x-auto">
            <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
              <h3 className="text-base font-extrabold text-[#161616]">Commission Ledger</h3>
              <button
                type="button"
                onClick={() => void handleBulkCredit()}
                className="admin-btn-primary"
              >
                Credit All Pending
              </button>
            </div>
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-[#F7F8FA] border-b border-[#E8E8E8] text-[11px] font-bold uppercase tracking-wider text-[#525252]">
                <tr>
                  <th className="p-3.5">Order</th>
                  <th className="p-3.5">Order Value</th>
                  <th className="p-3.5">Rate</th>
                  <th className="p-3.5">Commission</th>
                  <th className="p-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E8E8]">
                {commissions.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F7F8FA]/70">
                    <td className="p-3.5 font-bold text-[#161616]">{c.orderNumber || c.orderId}</td>
                    <td className="p-3.5 tabular-nums">₹{c.orderValue}</td>
                    <td className="p-3.5 tabular-nums">{Math.round(c.commissionRate * 100)}%</td>
                    <td className="p-3.5 font-extrabold text-[#008749] tabular-nums">
                      ₹{c.commissionAmount}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                          c.status === 'CREDITED'
                            ? 'bg-[#EFFAF3] text-[#006B39]'
                            : 'bg-[#FFFBE6] text-[#8A6D00]'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
