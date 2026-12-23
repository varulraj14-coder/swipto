'use client';

import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminApi } from '@/lib/api';
import type { BusinessSettingsDto } from '@/shared/types';

export default function AdminBusinessSettingsPage() {
  const [settings, setSettings] = useState<BusinessSettingsDto | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminApi
      .get<{ success: true; settings: BusinessSettingsDto }>('/admin/business-settings')
      .then((res) => setSettings(res.settings))
      .catch((err) => toast.error((err as Error).message || 'Failed to load settings'));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await adminApi.patch<{ success: true; settings: BusinessSettingsDto }>(
        '/admin/business-settings',
        settings,
      );
      setSettings(res.settings);
      toast.success('Business settings saved');
    } catch (err) {
      toast.error((err as Error).message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return (
      <div className="bg-white border border-[#E8E8E8] rounded-2xl p-8 text-sm text-[#737373]">
        Loading business settings…
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Return & Refund Policy */}
      <section className="bg-white border border-[#E8E8E8] rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-extrabold text-[#161616]">Return &amp; Refund Policy</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#161616]">Return Window (Hours)</span>
            <input
              type="number"
              min={1}
              max={720}
              value={settings.returnWindowHours}
              onChange={(e) =>
                setSettings({ ...settings, returnWindowHours: Number(e.target.value) })
              }
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold mt-6 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.allowReplacement}
              onChange={(e) => setSettings({ ...settings, allowReplacement: e.target.checked })}
              className="rounded border-[#E8E8E8] text-[#008749]"
            />
            Allow Replacement Option
          </label>
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="font-semibold text-[#161616]">COD Refund Method Description</span>
            <input
              type="text"
              value={settings.codRefundMethod}
              onChange={(e) => setSettings({ ...settings, codRefundMethod: e.target.value })}
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="font-semibold text-[#161616]">Refund Processing Text (Customer-facing)</span>
            <textarea
              rows={2}
              value={settings.refundProcessingText}
              onChange={(e) => setSettings({ ...settings, refundProcessingText: e.target.value })}
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
        </div>
      </section>

      {/* Support Settings */}
      <section className="bg-white border border-[#E8E8E8] rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-extrabold text-[#161616]">Help &amp; Support Settings</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#161616]">Support Email</span>
            <input
              type="email"
              value={settings.supportEmail || ''}
              onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value || null })}
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#161616]">Support Phone</span>
            <input
              type="text"
              value={settings.supportPhone || ''}
              onChange={(e) => setSettings({ ...settings, supportPhone: e.target.value || null })}
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#161616]">Support Hours</span>
            <input
              type="text"
              value={settings.supportHours}
              onChange={(e) => setSettings({ ...settings, supportHours: e.target.value })}
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#161616]">Response Time Notice</span>
            <input
              type="text"
              value={settings.supportResponseTime}
              onChange={(e) => setSettings({ ...settings, supportResponseTime: e.target.value })}
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
        </div>
      </section>

      {/* Invoice Settings */}
      <section className="bg-white border border-[#E8E8E8] rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-extrabold text-[#161616]">Invoice Settings (PDF Download)</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#161616]">Registered Business Name</span>
            <input
              type="text"
              value={settings.invoiceBusinessName}
              onChange={(e) => setSettings({ ...settings, invoiceBusinessName: e.target.value })}
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#161616]">Invoice Prefix</span>
            <input
              type="text"
              value={settings.invoicePrefix}
              onChange={(e) => setSettings({ ...settings, invoicePrefix: e.target.value })}
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="font-semibold text-[#161616]">Registered Address</span>
            <input
              type="text"
              value={settings.invoiceRegisteredAddress || ''}
              onChange={(e) =>
                setSettings({ ...settings, invoiceRegisteredAddress: e.target.value || null })
              }
              placeholder="Leave blank if not yet configured"
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#161616]">GSTIN (Optional)</span>
            <input
              type="text"
              value={settings.invoiceGstin || ''}
              onChange={(e) => setSettings({ ...settings, invoiceGstin: e.target.value || null })}
              placeholder="Do not invent a placeholder GSTIN"
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-semibold text-[#161616]">Customer Care Line</span>
            <input
              type="text"
              value={settings.invoiceCustomerCare || ''}
              onChange={(e) =>
                setSettings({ ...settings, invoiceCustomerCare: e.target.value || null })
              }
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="font-semibold text-[#161616]">Invoice Footer</span>
            <input
              type="text"
              value={settings.invoiceFooter}
              onChange={(e) => setSettings({ ...settings, invoiceFooter: e.target.value })}
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold sm:col-span-2 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.invoiceShowTaxBreakdown}
              onChange={(e) =>
                setSettings({ ...settings, invoiceShowTaxBreakdown: e.target.checked })
              }
              className="rounded border-[#E8E8E8] text-[#008749]"
            />
            Show tax breakdown line on PDF invoice when tax applies
          </label>
        </div>
      </section>

      <button
        type="submit"
        disabled={saving}
        className="px-6 py-3 bg-[#008749] hover:bg-[#006B39] text-white rounded-xl text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
      >
        <Save size={16} />
        {saving ? 'Saving…' : 'Save Business Settings'}
      </button>
    </form>
  );
}
