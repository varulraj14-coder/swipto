'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Eye, Rocket, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminApi, getMediaUrl } from '@/lib/api';

export function StorefrontBar({
  title,
  subtitle,
  hasChanges,
  onPublished,
  extra,
}: {
  title: string;
  subtitle: string;
  hasChanges?: boolean;
  onPublished?: () => void;
  extra?: React.ReactNode;
}) {
  const [publishing, setPublishing] = useState(false);

  const publish = async () => {
    setPublishing(true);
    try {
      const res = await adminApi.post<{
        success: true;
        version: { versionNumber: number };
      }>('/admin/storefront/publish', {});
      toast.success(`Published Homepage v${res.version.versionNumber}!`);
      onPublished?.();
    } catch (err) {
      toast.error((err as Error).message || 'Publish failed');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-4 border-b border-[#E8E8E8]">
      <div>
        <div className="flex items-center gap-2.5">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616] tracking-tight">
            {title}
          </h2>
          {hasChanges ? (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFFBE6] text-[#8A6D00] border border-[#F5E066]">
              Unpublished Draft
            </span>
          ) : (
            <span className="admin-pill">Published</span>
          )}
        </div>
        <p className="text-xs sm:text-sm text-[#525252] mt-0.5">{subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {extra}
        <Link href="/admin/storefront/preview" className="admin-btn-secondary">
          <Eye size={15} /> Preview
        </Link>
        <button
          type="button"
          disabled={publishing}
          onClick={() => void publish()}
          className="admin-btn-primary"
        >
          <Rocket size={15} /> {publishing ? 'Publishing...' : 'Publish Changes'}
        </button>
      </div>
    </div>
  );
}

export function ImageUploadField({
  label,
  value,
  hint,
  onChange,
}: {
  label: string;
  value?: string | null;
  hint?: string;
  onChange: (url: string) => void;
}) {
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await adminApi.post<{ success: true; url: string }>(
        '/admin/storefront/upload',
        fd,
      );
      onChange(res.url);
      toast.success('Image uploaded');
    } catch (err) {
      toast.error((err as Error).message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-[#525252]">{label}</span>
      <div className="flex items-center gap-2.5">
        {value && (
          <img
            src={value.startsWith('/') ? value : getMediaUrl(value)}
            alt=""
            className="w-16 h-11 rounded-lg object-cover border border-[#E8E8E8] bg-[#F7F8FA] shrink-0"
          />
        )}
        <input
          type="text"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="/stitch/image_1.png or upload"
          className="admin-input flex-1"
        />
        <label className="admin-btn-secondary shrink-0 !py-2">
          <Upload size={14} />
          <span>{uploading ? '...' : 'Upload'}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleFile(e)}
            className="hidden"
          />
        </label>
      </div>
      {hint && <span className="text-[11px] text-[#737373]">{hint}</span>}
    </div>
  );
}
