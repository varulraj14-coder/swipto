'use client';

import React, { useEffect, useState } from 'react';
import { Monitor, RefreshCw, Smartphone, Tablet } from 'lucide-react';
import toast from 'react-hot-toast';
import type { StorefrontHomePayload } from '@/shared/storefront-types';
import { AdminShell } from '@/components/admin/AdminShell';
import { StorefrontBar } from '@/components/admin/StorefrontBar';
import { StorefrontHomepageRenderer } from '@/components/storefront/StorefrontHomepageRenderer';
import { adminApi } from '@/lib/api';

const WIDTHS = {
  desktop: 'w-full max-w-[1440px]',
  tablet: 'w-[768px] max-w-full',
  mobile: 'w-[390px] max-w-full',
} as const;

export default function LivePreviewPage() {
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [payload, setPayload] = useState<StorefrontHomePayload | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminApi.post<{ success: true } & StorefrontHomePayload>(
        '/admin/storefront/preview',
        {},
      );
      setPayload(res);
    } catch {
      toast.error('Failed to load preview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <AdminShell>
      <StorefrontBar
        title="Live Homepage Preview"
        subtitle="Previewing your unpublished draft with real database products, categories, and coupons. Customers will not see changes until published."
        hasChanges
        onPublished={() => void load()}
        extra={
          <button type="button" onClick={() => void load()} className="admin-btn-secondary">
            <RefreshCw size={14} /> Refresh
          </button>
        }
      />

      <div className="flex flex-wrap items-center justify-center gap-2 mb-5">
        {(
          [
            ['desktop', 'Desktop (1440px)', Monitor],
            ['tablet', 'Tablet (768px)', Tablet],
            ['mobile', 'Mobile (390px)', Smartphone],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setViewport(key)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold cursor-pointer transition-colors ${
              viewport === key
                ? 'bg-[#008749] text-white'
                : 'bg-white border border-[#E8E8E8] text-[#525252] hover:border-[#008749]'
            }`}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {loading || !payload ? (
        <div className="p-16 text-center text-sm text-[#737373]">Loading live draft preview...</div>
      ) : (
        <div className="flex justify-center overflow-x-auto pb-8">
          <div
            className={`${WIDTHS[viewport]} border-4 border-[#161616] rounded-2xl overflow-hidden bg-[#F7F8FA] shadow-xl`}
          >
            <div className="bg-[#FFD600] text-[#161616] text-[11px] font-bold text-center py-1">
              DRAFT PREVIEW MODE — {viewport.toUpperCase()} — Not visible to public customers yet
            </div>
            <StorefrontHomepageRenderer payload={payload} viewport={viewport} inPreview />
          </div>
        </div>
      )}
    </AdminShell>
  );
}
