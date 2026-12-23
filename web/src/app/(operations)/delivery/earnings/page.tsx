'use client';

import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { deliveryApi } from '@/lib/api';
import { formatInr } from '@/shared/constants';
import type { DailySettlementDto, DeliveryStatsDto } from '@/shared/types';

export default function DeliveryEarningsPage() {
  const [stats, setStats] = useState<DeliveryStatsDto | null>(null);
  const [settlements, setSettlements] = useState<DailySettlementDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [statsRes, setRes] = await Promise.all([
          deliveryApi.get<{ success: true; stats: DeliveryStatsDto }>('/delivery/stats'),
          deliveryApi.get<{ success: true; settlements: DailySettlementDto[] }>(
            '/delivery/settlements',
          ),
        ]);
        setStats(statsRes.stats);
        setSettlements(setRes.settlements);
      } catch (err) {
        toast.error((err as Error).message || 'Failed to load earnings');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <div className="w-8 h-8 border-4 border-brand-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
          Earnings &amp; Daily Settlements
        </h1>
        <p className="text-sm text-[#A1ACB8] mt-1">
          Track commissions, COD collections, and daily closing records.
        </p>
      </div>

      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[#1B2026] border border-[#303843] rounded-2xl p-5">
            <p className="text-xs font-semibold text-[#A1ACB8]">Month Earnings</p>
            <p className="text-2xl font-extrabold text-[#0F7D45] tabular-nums mt-1">
              {formatInr(stats.monthEarnings)}
            </p>
          </div>
          <div className="bg-[#1B2026] border border-[#303843] rounded-2xl p-5">
            <p className="text-xs font-semibold text-[#A1ACB8]">Total Earned</p>
            <p className="text-2xl font-extrabold text-white tabular-nums mt-1">
              {formatInr(stats.totalEarned)}
            </p>
          </div>
          <div className="bg-[#1B2026] border border-[#303843] rounded-2xl p-5">
            <p className="text-xs font-semibold text-[#A1ACB8]">Pending Payout</p>
            <p className="text-2xl font-extrabold text-white tabular-nums mt-1">
              {formatInr(stats.pendingPayout)}
            </p>
          </div>
        </div>
      )}

      <div className="bg-[#1B2026] border border-[#303843] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#303843]">
          <h2 className="font-display text-lg font-bold text-white">Settlement History</h2>
        </div>
        {settlements.length === 0 ? (
          <p className="p-6 text-sm text-[#A1ACB8]">No settlement records yet.</p>
        ) : (
          <div className="divide-y divide-[#303843]">
            {settlements.map((s) => (
              <div key={s.id} className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-white">{s.businessDate}</p>
                  <p className="text-xs text-[#A1ACB8] mt-0.5">
                    {s.totalOrders} orders • Cash collected: {formatInr(s.cashCollected)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-extrabold text-[#0F7D45] tabular-nums">
                    Commission: {formatInr(s.commissionEarned)}
                  </p>
                  <span className="inline-flex mt-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#242A32] text-white">
                    {s.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
