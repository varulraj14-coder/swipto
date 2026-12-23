'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Search, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminApi } from '@/lib/api';
import type { AccountDeletionRequestDto } from '@/shared/types';

interface CustomerRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  emailVerifiedAt?: string | null;
  phoneVerifiedAt?: string | null;
  hasPassword?: boolean;
  lastLoginAt?: string | null;
  isActive: boolean;
  createdAt: string;
  ordersCount: number;
  ticketsCount: number;
  returnsCount: number;
  hasPendingDeletion: boolean;
}

interface CustomerDetail {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  emailVerifiedAt?: string | null;
  phoneVerifiedAt?: string | null;
  hasPassword?: boolean;
  lastLoginAt?: string | null;
  isActive: boolean;
  createdAt: string;
  totalSpent: number;
  preferences?: {
    orderUpdates: boolean;
    promoOffers: boolean;
    smsEnabled: boolean;
    whatsappEnabled: boolean;
    emailEnabled: boolean;
  } | null;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    totalAmount: number;
    paymentMethod: string;
    createdAt: string;
  }>;
  supportTickets: Array<{ id: string; ticketNumber: string; subject: string; status: string }>;
  returnRequests: Array<{ id: string; requestNumber: string; status: string; refundAmount: number }>;
}

export default function AdminCustomersPage() {
  const [tab, setTab] = useState<'customers' | 'deletions'>('customers');
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [deletions, setDeletions] = useState<AccountDeletionRequestDto[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});

  const load = useCallback(async (search: string) => {
    setLoading(true);
    try {
      const params = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
      const [custRes, delRes] = await Promise.all([
        adminApi.get<{ success: true; customers: CustomerRow[] }>(`/admin/customers${params}`),
        adminApi.get<{ success: true; requests: AccountDeletionRequestDto[] }>(
          '/admin/deletion-requests',
        ),
      ]);
      setCustomers(custRes.customers ?? []);
      setDeletions(delRes.requests ?? []);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load customers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(q), 200);
    return () => clearTimeout(t);
  }, [q, load]);

  const openCustomer = async (id: string) => {
    try {
      const res = await adminApi.get<{ success: true; customer: CustomerDetail }>(
        `/admin/customers/${id}`,
      );
      setDetail(res.customer);
    } catch (err) {
      toast.error((err as Error).message || 'Could not load customer detail');
    }
  };

  const toggleStatus = async (c: { id: string; isActive: boolean }) => {
    try {
      await adminApi.patch(`/admin/customers/${c.id}/status`, { isActive: !c.isActive });
      toast.success(!c.isActive ? 'Customer reactivated' : 'Customer suspended');
      await load(q);
      if (detail?.id === c.id) setDetail({ ...detail, isActive: !c.isActive });
    } catch (err) {
      toast.error((err as Error).message || 'Status update failed');
    }
  };

  const processDeletion = async (id: string, status: 'APPROVED' | 'REJECTED' | 'COMPLETED') => {
    try {
      await adminApi.patch(`/admin/deletion-requests/${id}`, {
        status,
        adminNote: noteMap[id]?.trim() || undefined,
      });
      toast.success(`Request marked ${status}`);
      await load(q);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to process request');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('customers')}
            className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
              tab === 'customers'
                ? 'bg-[#008749] text-white'
                : 'bg-white border border-[#E8E8E8] text-[#525252]'
            }`}
          >
            Customers ({customers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('deletions')}
            className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
              tab === 'deletions'
                ? 'bg-[#008749] text-white'
                : 'bg-white border border-[#E8E8E8] text-[#525252]'
            }`}
          >
            Deletion Requests ({deletions.filter((d) => d.status === 'PENDING').length})
          </button>
        </div>

        {tab === 'customers' && (
          <div className="relative w-full sm:w-72">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#737373]" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, email or phone…"
              className="w-full pl-9 pr-3 py-2 bg-white border border-[#E8E8E8] rounded-xl text-sm"
            />
          </div>
        )}
      </div>

      {tab === 'customers' ? (
        <div className="bg-white border border-[#E8E8E8] rounded-2xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E8E8E8] text-left text-xs uppercase text-[#737373]">
                <th className="p-3.5">Customer</th>
                <th className="p-3.5">Phone</th>
                <th className="p-3.5">Registered</th>
                <th className="p-3.5">Orders</th>
                <th className="p-3.5">Tickets / Returns</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E8E8]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-[#737373]">
                    Loading customers…
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-[#737373]">
                    No customers found.
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F7F8FA]/60">
                    <td className="p-3.5">
                      <p className="font-bold text-[#161616]">{c.name}</p>
                      <p className="text-xs text-[#737373]">
                        {c.email || '—'}{' '}
                        {c.email && (
                          <span
                            className={`ml-1 text-[10px] font-bold ${
                              c.emailVerifiedAt ? 'text-[#006B39]' : 'text-[#FF6B00]'
                            }`}
                          >
                            {c.emailVerifiedAt ? '✓' : 'unverified'}
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-[#737373]">
                        Password: {c.hasPassword ? 'Set' : 'OTP-only'}
                        {c.lastLoginAt
                          ? ` • Last login ${new Date(c.lastLoginAt).toLocaleDateString('en-IN')}`
                          : ''}
                      </p>
                      {c.hasPendingDeletion && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-[#FEF2F2] text-[#DC2626] text-[10px] font-bold">
                          Deletion Pending
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 tabular-nums">
                      {c.phone || '—'}
                      {c.phone && (
                        <span
                          className={`block text-[10px] font-bold ${
                            c.phoneVerifiedAt ? 'text-[#006B39]' : 'text-[#FF6B00]'
                          }`}
                        >
                          {c.phoneVerifiedAt ? 'Verified' : 'Unverified'}
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-xs text-[#525252]">
                      {new Date(c.createdAt).toLocaleDateString('en-IN')}
                    </td>
                    <td className="p-3.5 font-semibold tabular-nums">{c.ordersCount}</td>
                    <td className="p-3.5 text-xs tabular-nums">
                      {c.ticketsCount} / {c.returnsCount}
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          c.isActive
                            ? 'bg-[#EFFAF3] text-[#006B39]'
                            : 'bg-[#FEF2F2] text-[#DC2626]'
                        }`}
                      >
                        {c.isActive ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="p-3.5 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void openCustomer(c.id)}
                        className="px-3 py-1.5 border border-[#E8E8E8] rounded-lg text-xs font-bold hover:border-[#008749] cursor-pointer"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleStatus(c)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          c.isActive
                            ? 'border border-[#DC2626] text-[#DC2626]'
                            : 'bg-[#008749] text-white'
                        }`}
                      >
                        {c.isActive ? 'Suspend' : 'Reactivate'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-3">
          {deletions.length === 0 ? (
            <div className="bg-white border border-[#E8E8E8] rounded-2xl p-8 text-center text-sm text-[#737373]">
              No account deletion requests yet.
            </div>
          ) : (
            deletions.map((d) => (
              <div
                key={d.id}
                className="bg-white border border-[#E8E8E8] rounded-2xl p-5 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#161616]">
                      {d.user?.name || d.userId} • {d.user?.email}
                    </p>
                    <p className="text-xs text-[#737373]">
                      Requested {new Date(d.createdAt).toLocaleString('en-IN')}
                      {d.reason ? ` • Reason: ${d.reason}` : ''}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-[#EFFAF3] text-[#006B39] text-xs font-bold">
                    {d.status}
                  </span>
                </div>
                {d.status === 'PENDING' && (
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      placeholder="Admin note (optional)"
                      value={noteMap[d.id] || ''}
                      onChange={(e) => setNoteMap((p) => ({ ...p, [d.id]: e.target.value }))}
                      className="flex-1 min-w-[200px] px-3 py-2 border border-[#E8E8E8] rounded-lg text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void processDeletion(d.id, 'REJECTED')}
                      className="px-3 py-2 border border-[#E8E8E8] rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => void processDeletion(d.id, 'COMPLETED')}
                      className="px-3 py-2 bg-[#DC2626] text-white rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Approve &amp; Deactivate
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Detail Drawer */}
      {detail && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex justify-end"
          onClick={() => setDetail(null)}
        >
          <div
            className="w-full max-w-lg bg-white h-full overflow-y-auto p-6 space-y-5 border-l border-[#E8E8E8]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-[#161616]">{detail.name}</h2>
                <p className="text-xs text-[#737373]">
                  {detail.email} • {detail.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="p-1 text-[#737373] hover:text-[#161616] cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl bg-[#F7F8FA]">
                <p className="text-xs text-[#737373]">Orders</p>
                <p className="text-lg font-extrabold">{detail.recentOrders.length}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#EFFAF3]">
                <p className="text-xs text-[#006B39]">Total Spent</p>
                <p className="text-lg font-extrabold text-[#006B39]">₹{detail.totalSpent.toFixed(0)}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8FA]">
                <p className="text-xs text-[#737373]">Status</p>
                <p className="text-sm font-bold inline-flex items-center gap-1 mt-1">
                  {detail.isActive ? (
                    <ShieldCheck size={14} className="text-[#008749]" />
                  ) : (
                    <ShieldAlert size={14} className="text-[#DC2626]" />
                  )}
                  {detail.isActive ? 'Active' : 'Suspended'}
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase text-[#737373] mb-2">
                Communication Preferences
              </h3>
              <div className="flex flex-wrap gap-2 text-xs">
                {detail.preferences ? (
                  <>
                    <span className="px-2.5 py-1 rounded bg-[#F7F8FA]">
                      Order Updates: {detail.preferences.orderUpdates ? 'ON' : 'OFF'}
                    </span>
                    <span className="px-2.5 py-1 rounded bg-[#F7F8FA]">
                      Promo Offers: {detail.preferences.promoOffers ? 'ON' : 'OFF'}
                    </span>
                    <span className="px-2.5 py-1 rounded bg-[#F7F8FA]">
                      SMS: {detail.preferences.smsEnabled ? 'ON' : 'OFF'}
                    </span>
                    <span className="px-2.5 py-1 rounded bg-[#F7F8FA]">
                      WhatsApp: {detail.preferences.whatsappEnabled ? 'ON' : 'OFF'}
                    </span>
                  </>
                ) : (
                  <span className="text-[#737373]">Default preferences active</span>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase text-[#737373] mb-2">Recent Orders</h3>
              <div className="space-y-2">
                {detail.recentOrders.map((o) => (
                  <div
                    key={o.id}
                    className="p-3 rounded-xl border border-[#E8E8E8] flex justify-between text-xs"
                  >
                    <div>
                      <p className="font-bold">#{o.orderNumber}</p>
                      <p className="text-[#737373]">{o.status}</p>
                    </div>
                    <p className="font-bold tabular-nums">₹{o.totalAmount.toFixed(0)}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
