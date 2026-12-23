'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import type { AdminStorefrontOverviewDto, CmsSectionDto } from '@/shared/storefront-types';
import { AdminShell } from '@/components/admin/AdminShell';
import { StorefrontBar } from '@/components/admin/StorefrontBar';
import { adminApi } from '@/lib/api';

export default function HomepageLayoutPage() {
  const [sections, setSections] = useState<CmsSectionDto[]>([]);
  const [hasChanges, setHasChanges] = useState(false);

  const load = async () => {
    try {
      const res = await adminApi.get<{ success: true } & AdminStorefrontOverviewDto>('/admin/storefront');
      setSections(res.draft.sections.slice().sort((a, b) => a.displayOrder - b.displayOrder));
      setHasChanges(res.settings.hasUnpublishedChanges);
    } catch {
      toast.error('Failed to load layout');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const persistOrder = async (next: CmsSectionDto[]) => {
    setSections(next);
    try {
      await adminApi.patch('/admin/storefront/sections/reorder', {
        orderedIds: next.map((s) => s.id),
      });
      setHasChanges(true);
      toast.success('Layout order saved to draft');
    } catch {
      toast.error('Reorder failed');
    }
  };

  const move = (idx: number, dir: -1 | 1) => {
    const next = [...sections];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    void persistOrder(next.map((s, i) => ({ ...s, displayOrder: i })));
  };

  const toggle = async (s: CmsSectionDto) => {
    try {
      await adminApi.patch(`/admin/storefront/sections/${s.id}`, { isVisible: !s.isVisible });
      toast.success('Visibility updated in draft');
      void load();
    } catch {
      toast.error('Update failed');
    }
  };

  const remove = async (s: CmsSectionDto) => {
    if (!confirm(`Remove "${s.title}" from homepage?`)) return;
    try {
      await adminApi.delete(`/admin/storefront/sections/${s.id}`);
      toast.success('Removed from draft');
      void load();
    } catch (err) {
      toast.error((err as Error).message || 'Cannot remove system section');
    }
  };

  return (
    <AdminShell>
      <StorefrontBar
        title="Homepage Layout"
        subtitle="Reorder homepage sections, toggle visibility, and insert new product or promo sections between existing rows. Header and Footer remain fixed."
        hasChanges={hasChanges}
        onPublished={() => setHasChanges(false)}
        extra={
          <div className="flex gap-2">
            <Link href="/admin/storefront/sections" className="admin-btn-secondary">
              <Plus size={14} /> Add Product Section
            </Link>
            <Link href="/admin/storefront/promotions" className="admin-btn-secondary">
              <Plus size={14} /> Add Promo
            </Link>
          </div>
        }
      />

      <div className="space-y-2.5 max-w-3xl">
        <div className="p-3 rounded-xl bg-[#F3F5F7] border border-dashed border-[#CBD5E1] text-xs font-bold text-[#525252]">
          FIXED · Global Sticky Header (edit in Header Settings)
        </div>

        {sections.map((s, idx) => (
          <div
            key={s.id}
            className={`admin-card p-4 flex items-center gap-3 ${
              s.isVisible ? '' : 'opacity-65 bg-[#F7F8FA]'
            }`}
          >
            <GripVertical size={18} className="text-[#94A3B8] shrink-0" />
            <span className="w-7 h-7 rounded-lg bg-[#EFFAF3] text-[#006B39] text-xs font-extrabold flex items-center justify-center tabular-nums shrink-0">
              {String(idx + 1).padStart(2, '0')}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-extrabold text-[#161616] truncate">{s.title}</p>
              <p className="text-[11px] text-[#737373]">
                {s.type.replace(/_/g, ' ')}
                {s.isSystem ? ' • Core section' : ''}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button type="button" onClick={() => move(idx, -1)} className="p-2 rounded-lg border border-[#E8E8E8] hover:bg-[#EFFAF3] cursor-pointer" aria-label="Move up">
                <ArrowUp size={14} />
              </button>
              <button type="button" onClick={() => move(idx, 1)} className="p-2 rounded-lg border border-[#E8E8E8] hover:bg-[#EFFAF3] cursor-pointer" aria-label="Move down">
                <ArrowDown size={14} />
              </button>
              <button type="button" onClick={() => void toggle(s)} className="p-2 rounded-lg border border-[#E8E8E8] hover:bg-[#EFFAF3] cursor-pointer" aria-label="Toggle visibility">
                {s.isVisible ? <Eye size={14} /> : <EyeOff size={14} />}
              </button>
              {!s.isSystem && (
                <button type="button" onClick={() => void remove(s)} className="p-2 rounded-lg border border-[#E8E8E8] text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer" aria-label="Remove section">
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>
        ))}

        <div className="p-3 rounded-xl bg-[#F3F5F7] border border-dashed border-[#CBD5E1] text-xs font-bold text-[#525252]">
          FIXED · Global Footer (edit in Footer Settings)
        </div>
      </div>
    </AdminShell>
  );
}
