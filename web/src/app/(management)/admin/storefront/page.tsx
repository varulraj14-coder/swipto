'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Clock,
  Edit3,
  Eye,
  EyeOff,
  History,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LayoutList,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type {
  AdminStorefrontOverviewDto,
  HomepageVersionSummaryDto,
} from '@/shared/storefront-types';
import { AdminShell } from '@/components/admin/AdminShell';
import { StorefrontBar } from '@/components/admin/StorefrontBar';
import { adminApi } from '@/lib/api';

function editHref(type: string) {
  switch (type) {
    case 'HERO_CAROUSEL':
      return '/admin/storefront/hero-banners';
    case 'SECONDARY_BANNERS':
      return '/admin/storefront/secondary-banners';
    case 'CATEGORIES':
      return '/admin/storefront/categories';
    case 'PROMO_BANNER':
      return '/admin/storefront/promotions';
    default:
      return '/admin/storefront/sections';
  }
}

export default function StorefrontOverviewPage() {
  const [data, setData] = useState<AdminStorefrontOverviewDto | null>(null);
  const [versions, setVersions] = useState<HomepageVersionSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [ov, vr] = await Promise.all([
        adminApi.get<{ success: true } & AdminStorefrontOverviewDto>('/admin/storefront'),
        adminApi.get<{ success: true; versions: HomepageVersionSummaryDto[] }>(
          '/admin/storefront/versions',
        ),
      ]);
      setData(ov);
      setVersions(vr.versions || []);
    } catch {
      toast.error('Failed to load storefront overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const toggleSection = async (id: string, isVisible: boolean) => {
    try {
      await adminApi.patch(`/admin/storefront/sections/${id}`, { isVisible: !isVisible });
      toast.success('Visibility updated in draft');
      void load();
    } catch {
      toast.error('Could not update visibility');
    }
  };

  const restore = async (id: string, vNum: number) => {
    if (!confirm(`Restore Homepage Version v${vNum}? This will publish it immediately.`)) return;
    try {
      await adminApi.post(`/admin/storefront/restore/${id}`, {});
      toast.success(`Restored v${vNum}`);
      void load();
    } catch {
      toast.error('Restore failed');
    }
  };

  return (
    <AdminShell>
      <StorefrontBar
        title="Homepage Overview"
        subtitle="Manage every section of your Swipto customer homepage. Drafts stay hidden until published."
        hasChanges={data?.settings.hasUnpublishedChanges}
        onPublished={() => void load()}
      />

      {loading || !data ? (
        <div className="p-12 text-center text-sm text-[#737373]">Loading storefront...</div>
      ) : (
        <div className="space-y-6">
          {/* Summary KPI Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { label: 'Hero Banners', value: data.stats.activeHeroBanners, icon: ImageIcon, href: '/admin/storefront/hero-banners' },
              { label: 'Secondary', value: data.stats.activeSecondaryBanners, icon: LayoutGrid, href: '/admin/storefront/secondary-banners' },
              { label: 'Categories', value: data.stats.visibleCategories, icon: Layers, href: '/admin/storefront/categories' },
              { label: 'Sections', value: data.stats.activeProductSections, icon: LayoutList, href: '/admin/storefront/sections' },
              { label: 'Featured Items', value: data.stats.featuredProducts, icon: Sparkles, href: '/admin/products' },
              { label: 'Scheduled', value: data.stats.scheduledPromotions, icon: Clock, href: '/admin/storefront/promotions' },
              { label: 'Draft Status', value: data.stats.unpublishedChanges ? 'Draft' : 'Live', icon: Eye, href: '/admin/storefront/preview' },
            ].map((c) => {
              const Icon = c.icon;
              return (
                <Link
                  key={c.label}
                  href={c.href}
                  className="admin-card p-4 hover:border-[#008749] transition-colors flex flex-col gap-2"
                >
                  <Icon size={17} className="text-[#008749]" />
                  <p className="text-xl font-extrabold text-[#161616] tabular-nums">{c.value}</p>
                  <p className="text-[11px] font-semibold text-[#525252]">{c.label}</p>
                </Link>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Visual Section Map */}
            <div className="lg:col-span-2 admin-card p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-extrabold text-[#161616]">Homepage Sections</h3>
                <Link href="/admin/storefront/layout" className="text-xs font-bold text-[#008749] hover:underline">
                  Reorder Layout →
                </Link>
              </div>
              <div className="space-y-2.5">
                {data.draft.sections
                  .slice()
                  .sort((a, b) => a.displayOrder - b.displayOrder)
                  .map((s, idx) => (
                    <div
                      key={s.id}
                      className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                        s.isVisible
                          ? 'bg-white border-[#E8E8E8]'
                          : 'bg-[#F7F8FA] border-dashed border-[#CBD5E1] opacity-75'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-[#EFFAF3] text-[#006B39] text-xs font-extrabold flex items-center justify-center tabular-nums shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#161616] truncate">{s.title}</p>
                          <p className="text-[11px] text-[#737373]">
                            {s.type.replace(/_/g, ' ')}
                            {s.selectionType ? ` • ${s.selectionType.replace(/_/g, ' ')}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void toggleSection(s.id, s.isVisible)}
                          className="p-2 rounded-lg border border-[#E8E8E8] hover:bg-[#EFFAF3] text-[#525252] cursor-pointer"
                          title={s.isVisible ? 'Hide section' : 'Show section'}
                        >
                          {s.isVisible ? <Eye size={15} /> : <EyeOff size={15} />}
                        </button>
                        <Link href={editHref(s.type)} className="admin-btn-secondary !py-1.5 !min-h-0 text-xs">
                          <Edit3 size={13} /> Edit
                        </Link>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {/* Version History & Rollback */}
            <div className="admin-card p-5 sm:p-6">
              <div className="flex items-center gap-2 mb-4">
                <History size={17} className="text-[#008749]" />
                <h3 className="text-base font-extrabold text-[#161616]">Version History</h3>
              </div>
              <p className="text-xs text-[#525252] mb-4">
                Current live version:{' '}
                <b>v{data.publishedVersion?.versionNumber ?? 1}</b> · Last saved{' '}
                {new Date(data.settings.updatedAt).toLocaleString('en-IN')}
              </p>
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                {versions.map((v) => {
                  const isCurrent = v.id === data.publishedVersion?.id;
                  return (
                    <div
                      key={v.id}
                      className={`p-3 rounded-xl border ${
                        isCurrent ? 'bg-[#EFFAF3] border-[#CFEBD9]' : 'bg-[#F7F8FA] border-[#E8E8E8]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold text-[#161616] tabular-nums">
                          v{v.versionNumber}
                        </span>
                        {isCurrent ? (
                          <span className="admin-pill">Live</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void restore(v.id, v.versionNumber)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#006B39] hover:underline cursor-pointer"
                          >
                            <RotateCcw size={12} /> Restore
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-[#525252] mt-1">{v.label || 'Published update'}</p>
                      <p className="text-[11px] text-[#737373] mt-0.5">
                        {v.publishedByName || 'Admin'} • {new Date(v.createdAt).toLocaleString('en-IN')}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
