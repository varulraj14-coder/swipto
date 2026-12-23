'use client';

import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import type {
  AdminStorefrontOverviewDto,
  CategoriesConfigDto,
  CmsCategoryItemDto,
} from '@/shared/storefront-types';
import type { CategoryDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { StorefrontBar } from '@/components/admin/StorefrontBar';
import { adminApi, getMediaUrl } from '@/lib/api';

const PASTELS = ['#E8F8F0', '#EFFAF3', '#EAF4FF', '#FFFBE6', '#FFF3E6', '#FFEFE8', '#FFF0F3'];

export default function HomepageCategoriesPage() {
  const [allCats, setAllCats] = useState<CategoryDto[]>([]);
  const [items, setItems] = useState<CmsCategoryItemDto[]>([]);
  const [config, setConfig] = useState<CategoriesConfigDto>({
    title: 'Shop by Category',
    seeAllText: 'View All',
    seeAllLink: '/category/all',
    desktopColumns: 10,
    mobileColumns: 5,
    defaultCount: 20,
  });
  const [addCatId, setAddCatId] = useState('');
  const [hasChanges, setHasChanges] = useState(false);

  const load = async () => {
    try {
      const [ov, cRes] = await Promise.all([
        adminApi.get<{ success: true } & AdminStorefrontOverviewDto>('/admin/storefront'),
        adminApi.getCategories(),
      ]);
      setItems(ov.draft.categories || []);
      setConfig(ov.draft.categoriesConfig);
      setAllCats(cRes.categories || []);
      setHasChanges(ov.settings.hasUnpublishedChanges);
    } catch {
      toast.error('Failed to load homepage categories');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...items];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setItems(next.map((c, i) => ({ ...c, sortOrder: i })));
  };

  const addExistingCategory = () => {
    const cat = allCats.find((c) => c.id === addCatId);
    if (!cat) return;
    if (items.some((i) => i.categoryId === cat.id)) {
      return toast.error('Already added to homepage');
    }
    setItems((prev) => [
      ...prev,
      {
        categoryId: cat.id,
        slug: cat.slug,
        name: cat.name,
        displayName: cat.name,
        image: cat.image,
        icon: cat.icon,
        bgColor: PASTELS[prev.length % PASTELS.length],
        isVisible: true,
        sortOrder: prev.length,
      },
    ]);
    setAddCatId('');
  };

  const saveDraft = async () => {
    try {
      await adminApi.patch('/admin/storefront/settings', {
        categories: items.map((c, i) => ({ ...c, sortOrder: i })),
        categoriesConfig: config,
      });
      setHasChanges(true);
      toast.success('Homepage categories saved to draft');
    } catch {
      toast.error('Save failed');
    }
  };

  const missingCats = allCats.filter((c) => !items.some((i) => i.categoryId === c.id));

  return (
    <AdminShell>
      <StorefrontBar
        title="Homepage Categories"
        subtitle="Circular category grid (10/row desktop, 5/row mobile). Removing here does NOT delete the category or its products."
        hasChanges={hasChanges}
        onPublished={() => setHasChanges(false)}
        extra={
          <button type="button" onClick={() => void saveDraft()} className="admin-btn-secondary">
            <Save size={14} /> Save Draft
          </button>
        }
      />

      <div className="admin-card p-5 mb-6 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
          Section Title
          <input className="admin-input" value={config.title} onChange={(e) => setConfig({ ...config, title: e.target.value })} />
        </label>
        <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
          See All Text
          <input className="admin-input" value={config.seeAllText} onChange={(e) => setConfig({ ...config, seeAllText: e.target.value })} />
        </label>
        <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
          See All Link
          <input className="admin-input" value={config.seeAllLink} onChange={(e) => setConfig({ ...config, seeAllLink: e.target.value })} />
        </label>
        <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
          Homepage Count
          <input
            type="number"
            min={5}
            max={40}
            className="admin-input tabular-nums"
            value={config.defaultCount}
            onChange={(e) => setConfig({ ...config, defaultCount: Number(e.target.value) })}
          />
        </label>
      </div>

      {missingCats.length > 0 && (
        <div className="admin-card p-4 mb-5 flex flex-wrap items-center gap-3">
          <select
            value={addCatId}
            onChange={(e) => setAddCatId(e.target.value)}
            className="admin-input flex-1 max-w-sm"
          >
            <option value="">Select category to add...</option>
            {missingCats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button type="button" onClick={addExistingCategory} className="admin-btn-primary">
            <Plus size={15} /> Add to Homepage
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {items.map((c, idx) => (
          <div key={c.categoryId} className="admin-card p-3.5 flex items-center gap-3">
            <div
              style={{ backgroundColor: c.bgColor || '#EFFAF3' }}
              className="w-12 h-12 rounded-full border border-[#E8E8E8] overflow-hidden flex items-center justify-center shrink-0 text-lg"
            >
              {c.image ? (
                <img src={getMediaUrl(c.image)} alt="" className="w-full h-full object-cover" />
              ) : (
                c.icon || c.name.charAt(0)
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-1">
              <input
                className="admin-input !py-1.5 !min-h-0 text-xs font-bold"
                value={c.displayName || c.name}
                onChange={(e) =>
                  setItems((prev) =>
                    prev.map((x, i) => (i === idx ? { ...x, displayName: e.target.value } : x)),
                  )
                }
              />
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={c.bgColor || '#EFFAF3'}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, bgColor: e.target.value } : x)),
                    )
                  }
                  className="w-8 h-6 rounded border border-[#E8E8E8]"
                />
                <label className="text-[11px] font-semibold flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={c.isVisible}
                    onChange={(e) =>
                      setItems((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, isVisible: e.target.checked } : x)),
                      )
                    }
                    className="accent-[#008749]"
                  />
                  Visible
                </label>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button type="button" onClick={() => move(idx, -1)} className="p-1.5 rounded-lg border border-[#E8E8E8] hover:bg-[#EFFAF3] cursor-pointer">
                <ArrowUp size={13} />
              </button>
              <button type="button" onClick={() => move(idx, 1)} className="p-1.5 rounded-lg border border-[#E8E8E8] hover:bg-[#EFFAF3] cursor-pointer">
                <ArrowDown size={13} />
              </button>
              <button
                type="button"
                title="Remove from homepage only"
                onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                className="p-1.5 rounded-lg border border-[#E8E8E8] text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}
