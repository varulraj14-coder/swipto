'use client';

import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import type { DailySettlementDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminApi } from '@/lib/api';

export default function AdminSettlementHistoryPage() {
  const [date, setDate] = useState('');
  const [settlements, setSettlements] = useState<DailySettlementDto[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async (targetDate?: string) => {
    setLoading(true);
    try {
      const qs = targetDate ? `?date=${encodeURIComponent(targetDate)}` : '';
      const rows = await adminApi.get<DailySettlementDto[]>(`/admin/daily-closing/history${qs}`);
      setSettlements(rows);
    } catch {
      toast.error('Failed to load settlement history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(date || undefined);
  }, [date]);

  const handleDispute = async (id: string) => {
    try {
      await adminApi.patch(`/admin/daily-closing/${id}/dispute`, {});
      toast.success('Marked as dispute');
      void load(date || undefined);
    } catch {
      toast.error('Failed to mark dispute');
    }
  };

  return (
    <AdminShell>
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616] tracking-tight">
            Settlement History
          </h2>
          <p className="text-xs sm:text-sm text-[#525252] mt-0.5">
            Review past daily closings and flag any discrepancies.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="admin-input !w-auto bg-white text-xs font-semibold tabular-nums"
          />
          {date && (
            <button
              type="button"
              onClick={() => setDate('')}
              className="text-xs font-bold text-[#008749] hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="admin-card overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead className="bg-[#F7F8FA] border-b border-[#E8E8E8] text-[11px] font-bold uppercase tracking-wider text-[#525252]">
            <tr>
              <th className="p-4">Business Date</th>
              <th className="p-4">Partner</th>
              <th className="p-4">Orders</th>
              <th className="p-4">Expected</th>
              <th className="p-4">Submitted</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E8E8]">
            {loading ? (
              <tr>
                <td colSpan={7} className="p-10 text-center text-[#737373]">
                  Loading...
                </td>
              </tr>
            ) : settlements.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-10 text-center text-[#737373]">
                  No settlements found
                </td>
              </tr>
            ) : (
              settlements.map((s) => (
                <tr key={s.id} className="hover:bg-[#F7F8FA]/70">
                  <td className="p-4 font-bold text-[#161616] tabular-nums">{s.businessDate}</td>
                  <td className="p-4">{s.partner?.name ?? s.partnerId}</td>
                  <td className="p-4 tabular-nums">{s.totalOrders}</td>
                  <td className="p-4 tabular-nums">₹{s.amountToSubmit}</td>
                  <td className="p-4 font-extrabold tabular-nums">₹{s.amountSubmitted}</td>
                  <td className="p-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase ${
                        s.status === 'CLOSED'
                          ? 'bg-[#EFFAF3] text-[#006B39]'
                          : s.status === 'DISPUTE'
                            ? 'bg-[#FEF2F2] text-[#DC2626]'
                            : 'bg-[#FFFBE6] text-[#8A6D00]'
                      }`}
                    >
                      {s.status}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    {s.status !== 'DISPUTE' && (
                      <button
                        type="button"
                        onClick={() => void handleDispute(s.id)}
                        className="text-xs font-bold text-[#DC2626] hover:underline cursor-pointer"
                      >
                        Flag Dispute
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
