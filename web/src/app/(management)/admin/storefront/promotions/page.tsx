'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import type { AdminStorefrontOverviewDto, CmsSectionDto } from '@/shared/storefront-types';
import type { CouponDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { ImageUploadField, StorefrontBar } from '@/components/admin/StorefrontBar';
import { adminApi } from '@/lib/api';

export default function PromotionsPage() {
  const [promos, setPromos] = useState<CmsSectionDto[]>([]);
  const [coupons, setCoupons] = useState<CouponDto[]>([]);
  const [editing, setEditing] = useState<Partial<CmsSectionDto> | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  const load = async () => {
    try {
      const [ov, cRes] = await Promise.all([
        adminApi.get<{ success: true } & AdminStorefrontOverviewDto>('/admin/storefront'),
        adminApi.get<{ success: true; coupons: CouponDto[] }>('/coupons/admin'),
      ]);
      setPromos(ov.draft.sections.filter((s) => s.type === 'PROMO_BANNER'));
      setCoupons(cRes.coupons || []);
      setHasChanges(ov.settings.hasUnpublishedChanges);
    } catch {
      toast.error('Failed to load promotions');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openNew = () => {
    const first = coupons[0];
    setEditing({
      type: 'PROMO_BANNER',
      title: 'Flat ₹100 OFF on Your First Order',
      internalName: 'Promo Banner',
      subtitle: 'Valid on orders above ₹399. Delivered in 10 minutes.',
      bgColor: '#006B39',
      textColor: '#FFFFFF',
      buttonText: 'Copy & Apply',
      buttonLink: '/cart',
      couponId: first?.id ?? null,
      couponCode: first?.code ?? null,
      isVisible: true,
    });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.title?.trim()) return;
    try {
      if (editing.id) {
        await adminApi.patch(`/admin/storefront/sections/${editing.id}`, editing);
        toast.success('Promotion updated in draft');
      } else {
        await adminApi.post('/admin/storefront/sections', editing);
        toast.success('Promotion added to draft');
      }
      setEditing(null);
      void load();
    } catch {
      toast.error('Save failed');
    }
  };

  const remove = async (id: string) => {
    if (!confirm('Remove this promotional banner?')) return;
    try {
      await adminApi.delete(`/admin/storefront/sections/${id}`);
      toast.success('Promotion removed');
      void load();
    } catch {
      toast.error('Delete failed');
    }
  };

  return (
    <AdminShell>
      <StorefrontBar
        title="Promotional Banners"
        subtitle="Create slim dark-green coupon strips linked directly to active database coupons. Expired coupons auto-hide."
        hasChanges={hasChanges}
        onPublished={() => setHasChanges(false)}
        extra={
          <button type="button" onClick={openNew} className="admin-btn-secondary">
            <Plus size={15} /> Add Promo Banner
          </button>
        }
      />

      {editing && (
        <form onSubmit={save} className="admin-card p-6 mb-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Promotional Heading *
              <input required className="admin-input" value={editing.title || ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Linked Database Coupon
              <select
                className="admin-input"
                value={editing.couponId || ''}
                onChange={(e) => {
                  const c = coupons.find((x) => x.id === e.target.value);
                  setEditing({ ...editing, couponId: c?.id ?? null, couponCode: c?.code ?? null });
                }}
              >
                <option value="">No coupon linked</option>
                {coupons.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} ({c.discountType === 'FIXED' ? `₹${c.discountValue}` : `${c.discountValue}%`} off{!c.isActive ? ' · Inactive' : ''})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1 md:col-span-2">
              Description
              <input className="admin-input" value={editing.subtitle || ''} onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Button Text
              <input className="admin-input" value={editing.buttonText || 'Copy & Apply'} onChange={(e) => setEditing({ ...editing, buttonText: e.target.value })} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
                Background Color
                <input type="color" className="h-10 w-full rounded-xl border border-[#E8E8E8]" value={editing.bgColor || '#006B39'} onChange={(e) => setEditing({ ...editing, bgColor: e.target.value })} />
              </label>
              <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
                Text Color
                <input type="color" className="h-10 w-full rounded-xl border border-[#E8E8E8]" value={editing.textColor || '#FFFFFF'} onChange={(e) => setEditing({ ...editing, textColor: e.target.value })} />
              </label>
            </div>
            <div className="md:col-span-2">
              <ImageUploadField
                label="Optional Banner Artwork (replaces text banner only when title is empty)"
                value={editing.bannerImage}
                onChange={(url) => setEditing({ ...editing, bannerImage: url })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl border border-[#E8E8E8] text-xs font-bold cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="admin-btn-primary">
              Save Draft
            </button>
          </div>
        </form>
      )}

      <div className="space-y-4">
        {promos.map((p) => (
          <div
            key={p.id}
            style={{ backgroundColor: p.bgColor || '#006B39', color: p.textColor || '#FFFFFF' }}
            className="rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4"
          >
            <div>
              <h3 className="text-lg font-bold">{p.title}</h3>
              <p className="text-sm opacity-90">{p.subtitle}</p>
              {p.couponCode && (
                <span className="inline-block mt-2 px-3 py-1 rounded-lg bg-[#FFD600] text-[#161616] text-xs font-bold">
                  Code: {p.couponCode}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setEditing(p)} className="px-4 py-2 rounded-xl bg-white text-[#006B39] text-xs font-bold cursor-pointer">
                Edit
              </button>
              <button type="button" onClick={() => void remove(p.id)} className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer">
                <Trash2 size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}
