'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Rocket, RotateCcw, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import type { CategoryPageSettingsDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminApi } from '@/lib/api';

export default function CategoryPageSettingsAdmin() {
  const [draft, setDraft] = useState<CategoryPageSettingsDto | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  const load = async () => {
    try {
      const res = await adminApi.get<{
        success: true;
        draft: CategoryPageSettingsDto;
        hasUnpublishedChanges: boolean;
      }>('/admin/category-settings');
      setDraft(res.draft);
      setHasChanges(res.hasUnpublishedChanges);
    } catch {
      toast.error('Failed to load category page settings');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    try {
      await adminApi.patch('/admin/category-settings', draft);
      setHasChanges(true);
      toast.success('Draft saved');
    } catch {
      toast.error('Save failed');
    }
  };

  const publish = async () => {
    try {
      await adminApi.post('/admin/category-settings/publish', {});
      setHasChanges(false);
      toast.success('Category page settings published!');
    } catch {
      toast.error('Publish failed');
    }
  };

  const restoreDefaults = async () => {
    if (!confirm('Restore default Stitch category page settings?')) return;
    try {
      const res = await adminApi.post<{ draft: CategoryPageSettingsDto }>(
        '/admin/category-settings/restore-default',
        {},
      );
      setDraft(res.draft);
      setHasChanges(false);
      toast.success('Defaults restored');
    } catch {
      toast.error('Restore failed');
    }
  };

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-4 border-b border-[#E8E8E8]">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616]">
              Category Page Settings
            </h2>
            <span className={hasChanges ? 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFFBE6] text-[#8A6D00] border border-[#F5E066]' : 'admin-pill'}>
              {hasChanges ? 'Unpublished Draft' : 'Published'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#525252] mt-0.5">
            Configure defaults for category listing pages without changing the approved Stitch design.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/category/all" target="_blank" className="admin-btn-secondary">
            <ExternalLink size={14} /> Preview
          </Link>
          <button type="button" onClick={() => void restoreDefaults()} className="admin-btn-secondary">
            <RotateCcw size={14} /> Restore Defaults
          </button>
          <button type="button" onClick={() => void publish()} className="admin-btn-primary">
            <Rocket size={14} /> Publish
          </button>
        </div>
      </div>

      {!draft ? (
        <div className="p-10 text-center text-sm text-[#737373]">Loading settings...</div>
      ) : (
        <form onSubmit={saveDraft} className="admin-card p-6 max-w-3xl space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Default Sort
              <select className="admin-input" value={draft.defaultSort} onChange={(e) => setDraft({ ...draft, defaultSort: e.target.value })}>
                <option value="relevance">Relevance</option>
                <option value="popularity">Popularity</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="discount">Highest Discount</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Products Per Request
              <input
                type="number"
                min={4}
                max={40}
                className="admin-input tabular-nums"
                value={draft.pageSize}
                onChange={(e) => setDraft({ ...draft, pageSize: Number(e.target.value) })}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[#E8E8E8]">
            {(
              [
                ['showCategorySwitcher', 'Show Horizontal Category Switcher'],
                ['showEmptyCategories', 'Show Empty Categories'],
                ['showEmptySubCategories', 'Show Empty Subcategories'],
                ['defaultInStockOnly', 'Default "In Stock Only" Enabled'],
                ['showProductCount', 'Show Product Count'],
                ['showDiscountBadge', 'Show Discount Badge'],
                ['showWishlistButton', 'Show Wishlist Heart Button'],
                ['showDeliveryTime', 'Show Delivery Time Badge'],
                ['showLoadMore', 'Show Load More Button'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2.5 text-sm font-semibold bg-[#F7F8FA] border border-[#E8E8E8] px-4 py-3 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft[key]}
                  onChange={(e) => setDraft({ ...draft, [key]: e.target.checked })}
                  className="accent-[#008749] w-4 h-4"
                />
                {label}
              </label>
            ))}
          </div>

          <div className="flex justify-end pt-3 border-t border-[#E8E8E8]">
            <button type="submit" className="admin-btn-primary">
              <Save size={15} /> Save Draft
            </button>
          </div>
        </form>
      )}
    </AdminShell>
  );
}
