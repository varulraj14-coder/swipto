'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminApi } from '@/lib/api';
import type { NotificationCampaignDto } from '@/shared/types';

export default function AdminNotificationsPage() {
  const [campaigns, setCampaigns] = useState<NotificationCampaignDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    message: '',
    category: 'Offers' as 'Orders' | 'Offers' | 'Payments' | 'System',
    destinationType: 'offers' as 'offers' | 'orders' | 'category' | 'product' | 'support' | 'returns' | 'custom',
    destinationUrl: '',
    ctaLabel: 'View Offer',
    audienceType: 'MARKETING_OPT_IN' as 'ALL' | 'ACTIVE_CUSTOMERS' | 'MARKETING_OPT_IN',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.get<{ success: true; campaigns: NotificationCampaignDto[] }>(
        '/admin/notification-campaigns',
      );
      setCampaigns(res.campaigns ?? []);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load campaigns');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminApi.post('/admin/notification-campaigns', {
        ...form,
        destinationUrl: form.destinationUrl.trim() || null,
        ctaLabel: form.ctaLabel.trim() || null,
        status: 'DRAFT',
      });
      toast.success('Notification draft created');
      setForm({
        title: '',
        message: '',
        category: 'Offers',
        destinationType: 'offers',
        destinationUrl: '',
        ctaLabel: 'View Offer',
        audienceType: 'MARKETING_OPT_IN',
      });
      await load();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to create campaign');
    } finally {
      setSaving(false);
    }
  };

  const handleSend = async (id: string) => {
    setSendingId(id);
    try {
      const res = await adminApi.post<{ success: true; campaign: NotificationCampaignDto }>(
        `/admin/notification-campaigns/${id}/send`,
        {},
      );
      toast.success(`Sent to ${res.campaign.sentCount} eligible customer(s)`);
      await load();
    } catch (err) {
      toast.error((err as Error).message || 'Send failed');
    } finally {
      setSendingId(null);
    }
  };

  const handleArchive = async (id: string) => {
    try {
      await adminApi.patch(`/admin/notification-campaigns/${id}`, { status: 'ARCHIVED' });
      toast.success('Campaign archived');
      await load();
    } catch (err) {
      toast.error((err as Error).message || 'Archive failed');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleCreate}
        className="lg:col-span-5 bg-white border border-[#E8E8E8] rounded-2xl p-5 space-y-3"
      >
        <div className="flex items-center gap-2">
          <Bell size={18} className="text-[#008749]" />
          <h2 className="text-base font-extrabold text-[#161616]">Create Notification Campaign</h2>
        </div>
        <p className="text-xs text-[#737373]">
          Promotional offers automatically respect each customer&rsquo;s marketing opt-in preference.
        </p>

        <input
          type="text"
          required
          placeholder="Title (e.g., Weekend Fresh Grocery Sale)"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          className="w-full px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
        />
        <textarea
          rows={3}
          required
          placeholder="Notification message…"
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
          className="w-full px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
        />
        <div className="grid grid-cols-2 gap-3">
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value as typeof form.category })}
            className="px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
          >
            <option value="Offers">Offers</option>
            <option value="Orders">Orders</option>
            <option value="Payments">Payments</option>
            <option value="System">System</option>
          </select>
          <select
            value={form.audienceType}
            onChange={(e) =>
              setForm({ ...form, audienceType: e.target.value as typeof form.audienceType })
            }
            className="px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
          >
            <option value="MARKETING_OPT_IN">Marketing Opt-In</option>
            <option value="ALL">All Customers (respects opt-out)</option>
          </select>
          <select
            value={form.destinationType}
            onChange={(e) =>
              setForm({ ...form, destinationType: e.target.value as typeof form.destinationType })
            }
            className="px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
          >
            <option value="offers">Offers Page</option>
            <option value="orders">My Orders</option>
            <option value="support">Help &amp; Support</option>
            <option value="returns">Returns &amp; Refunds</option>
            <option value="custom">Custom URL</option>
          </select>
          <input
            type="text"
            placeholder="CTA label"
            value={form.ctaLabel}
            onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
            className="px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
          />
        </div>
        {form.destinationType === 'custom' && (
          <input
            type="text"
            placeholder="/category/rice-grains"
            value={form.destinationUrl}
            onChange={(e) => setForm({ ...form, destinationUrl: e.target.value })}
            className="w-full px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
          />
        )}
        <button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 bg-[#008749] hover:bg-[#006B39] text-white rounded-xl text-sm font-bold cursor-pointer disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save as Draft'}
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        {loading ? (
          <div className="bg-white border border-[#E8E8E8] rounded-2xl p-6 text-sm text-[#737373]">
            Loading campaigns…
          </div>
        ) : campaigns.length === 0 ? (
          <div className="bg-white border border-[#E8E8E8] rounded-2xl p-8 text-center text-sm text-[#737373]">
            No notification campaigns created yet.
          </div>
        ) : (
          campaigns.map((c) => (
            <div
              key={c.id}
              className="bg-white border border-[#E8E8E8] rounded-2xl p-5 flex flex-col gap-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase text-[#006B39] bg-[#EFFAF3] px-2 py-0.5 rounded">
                    {c.category}
                  </span>
                  <h3 className="text-sm font-extrabold text-[#161616] mt-1">{c.title}</h3>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#F7F8FA] text-xs font-bold text-[#525252]">
                  {c.status}
                </span>
              </div>
              <p className="text-xs text-[#525252]">{c.message}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E8E8E8] text-xs text-[#737373]">
                <span className="tabular-nums">
                  Sent: {c.sentCount} • Read: {c.readCount}
                </span>
                <div className="flex gap-2">
                  {c.status === 'DRAFT' && (
                    <button
                      type="button"
                      disabled={sendingId === c.id}
                      onClick={() => void handleSend(c.id)}
                      className="px-3 py-1.5 bg-[#008749] text-white rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      <Send size={12} /> {sendingId === c.id ? 'Sending…' : 'Send Now'}
                    </button>
                  )}
                  {c.status !== 'ARCHIVED' && (
                    <button
                      type="button"
                      onClick={() => void handleArchive(c.id)}
                      className="px-3 py-1.5 border border-[#E8E8E8] rounded-lg font-bold cursor-pointer"
                    >
                      Archive
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
