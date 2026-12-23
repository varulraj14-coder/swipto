'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import type { DailySettlementDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminApi } from '@/lib/api';

interface TodaySummary {
  businessDate: string;
  totalOrders: number;
  totalRevenue: number;
  cashToCollect: number;
  onlinePayments: number;
  activePartners: number;
  pendingSettlements: number;
}

interface TodayPartnerRow {
  partner: { id: string; name: string; phone: string };
  totalOrders: number;
  totalValue: number;
  codValue: number;
  commissionRate: number;
  commissionEarned: number;
  amountToSubmit: number;
  settlement: DailySettlementDto | null;
}

export default function AdminDailyClosingPage() {
  const [summary, setSummary] = useState<TodaySummary | null>(null);
  const [rows, setRows] = useState<TodayPartnerRow[]>([]);
  const [inputs, setInputs] = useState<Record<string, { amount: string; notes: string }>>({});

  const load = async () => {
    try {
      const [s, p] = await Promise.all([
        adminApi.get<TodaySummary>('/admin/daily-closing/today-summary'),
        adminApi.get<TodayPartnerRow[]>('/admin/daily-closing/today-partners'),
      ]);
      setSummary(s);
      setRows(p);
      const init: Record<string, { amount: string; notes: string }> = {};
      p.forEach((row) => {
        init[row.partner.id] = {
          amount: String(row.settlement?.amountSubmitted ?? Math.max(0, row.amountToSubmit)),
          notes: row.settlement?.adminNotes ?? '',
        };
      });
      setInputs(init);
    } catch {
      toast.error('Failed to load daily closing data');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleClose = async (partnerId: string) => {
    const val = inputs[partnerId];
    if (!val) return;
    try {
      await adminApi.post(`/admin/daily-closing/close/${partnerId}`, {
        amountSubmitted: Number(val.amount),
        adminNotes: val.notes,
      });
      toast.success('Partner settlement closed!');
      void load();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to close settlement');
    }
  };

  return (
    <AdminShell>
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616] tracking-tight">
            Daily Closing ({summary?.businessDate || 'Today IST'})
          </h2>
          <p className="text-xs sm:text-sm text-[#525252] mt-0.5">
            Reconcile COD collections & partner commissions.
          </p>
        </div>
        <Link href="/admin/daily-closing/history" className="admin-btn-secondary">
          View History
        </Link>
      </div>

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="admin-card p-5">
            <p className="text-xs font-semibold text-[#525252]">Delivered Orders</p>
            <p className="text-2xl font-extrabold text-[#161616] mt-1 tabular-nums">
              {summary.totalOrders}
            </p>
          </div>
          <div className="admin-card p-5">
            <p className="text-xs font-semibold text-[#525252]">Total Revenue</p>
            <p className="text-2xl font-extrabold text-[#161616] mt-1 tabular-nums">
              ₹{summary.totalRevenue}
            </p>
          </div>
          <div className="admin-card p-5">
            <p className="text-xs font-semibold text-[#525252]">Cash to Collect (COD)</p>
            <p className="text-2xl font-extrabold text-[#C75000] mt-1 tabular-nums">
              ₹{summary.cashToCollect}
            </p>
          </div>
          <div className="admin-card p-5">
            <p className="text-xs font-semibold text-[#525252]">Online Payments</p>
            <p className="text-2xl font-extrabold text-[#008749] mt-1 tabular-nums">
              ₹{summary.onlinePayments}
            </p>
          </div>
        </div>
      )}

      <div className="admin-card overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead className="bg-[#F7F8FA] border-b border-[#E8E8E8] text-[11px] font-bold uppercase tracking-wider text-[#525252]">
            <tr>
              <th className="p-4">Partner</th>
              <th className="p-4">Orders</th>
              <th className="p-4">COD Collected</th>
              <th className="p-4">Commission</th>
              <th className="p-4">Net To Submit</th>
              <th className="p-4">Amount Received</th>
              <th className="p-4">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E8E8]">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-10 text-center text-[#737373]">
                  No delivered partner orders recorded today yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const isClosed = row.settlement?.status === 'CLOSED';
                return (
                  <tr key={row.partner.id} className="hover:bg-[#F7F8FA]/70">
                    <td className="p-4 font-bold text-[#161616]">{row.partner.name}</td>
                    <td className="p-4 tabular-nums">{row.totalOrders}</td>
                    <td className="p-4 tabular-nums">₹{row.codValue}</td>
                    <td className="p-4 text-[#008749] font-bold tabular-nums">
                      ₹{row.commissionEarned}
                    </td>
                    <td className="p-4 font-extrabold tabular-nums">
                      {row.amountToSubmit < 0
                        ? `Pay Partner ₹${Math.abs(row.amountToSubmit)}`
                        : `₹${row.amountToSubmit}`}
                    </td>
                    <td className="p-4">
                      <input
                        type="number"
                        disabled={isClosed}
                        value={inputs[row.partner.id]?.amount ?? ''}
                        onChange={(e) =>
                          setInputs((prev) => ({
                            ...prev,
                            [row.partner.id]: {
                              ...prev[row.partner.id],
                              amount: e.target.value,
                            },
                          }))
                        }
                        className="w-28 border border-[#E8E8E8] bg-[#F7F8FA] rounded-xl px-3 py-2 text-xs tabular-nums focus:outline-none focus:border-[#008749] disabled:opacity-60"
                      />
                    </td>
                    <td className="p-4">
                      {isClosed ? (
                        <span className="admin-pill uppercase">Closed</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleClose(row.partner.id)}
                          className="px-3.5 py-2 bg-[#008749] hover:bg-[#006B39] text-white rounded-xl text-xs font-bold cursor-pointer"
                        >
                          Close Account
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
