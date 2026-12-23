'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import type {
  AdminStorefrontOverviewDto,
  FooterLinkItemDto,
  FooterSettingsDto,
} from '@/shared/storefront-types';
import { AdminShell } from '@/components/admin/AdminShell';
import { ImageUploadField, StorefrontBar } from '@/components/admin/StorefrontBar';
import { adminApi } from '@/lib/api';

function LinkListEditor({
  title,
  items,
  onChange,
}: {
  title: string;
  items: FooterLinkItemDto[];
  onChange: (next: FooterLinkItemDto[]) => void;
}) {
  return (
    <div className="space-y-2.5 pt-4 border-t border-[#E8E8E8]">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-extrabold text-[#161616]">{title}</h4>
        <button
          type="button"
          onClick={() => onChange([...items, { label: '', href: '/' }])}
          className="admin-btn-secondary !py-1.5 !min-h-0 text-xs"
        >
          <Plus size={13} /> Add Link
        </button>
      </div>
      {items.map((item, idx) => (
        <div key={idx} className="flex gap-2">
          <input
            className="admin-input flex-1"
            placeholder="Label"
            value={item.label}
            onChange={(e) => onChange(items.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))}
          />
          <input
            className="admin-input flex-1"
            placeholder="/path or https://..."
            value={item.href}
            onChange={(e) => onChange(items.map((x, i) => (i === idx ? { ...x, href: e.target.value } : x)))}
          />
          <button
            type="button"
            onClick={() => onChange(items.filter((_, i) => i !== idx))}
            className="p-2.5 rounded-xl border border-[#E8E8E8] text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

export default function FooterSettingsPage() {
  const [footer, setFooter] = useState<FooterSettingsDto | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  const load = async () => {
    try {
      const res = await adminApi.get<{ success: true } & AdminStorefrontOverviewDto>('/admin/storefront');
      setFooter(res.draft.footer);
      setHasChanges(res.settings.hasUnpublishedChanges);
    } catch {
      toast.error('Failed to load footer settings');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!footer) return;
    try {
      await adminApi.patch('/admin/storefront/settings', { footer });
      setHasChanges(true);
      toast.success('Footer settings saved to draft');
    } catch {
      toast.error('Save failed');
    }
  };

  return (
    <AdminShell>
      <StorefrontBar
        title="Footer Settings"
        subtitle="Edit brand description, contact info, payment badges, link columns, social links, and legal text."
        hasChanges={hasChanges}
        onPublished={() => setHasChanges(false)}
      />

      {!footer ? (
        <div className="p-10 text-center text-sm text-[#737373]">Loading...</div>
      ) : (
        <form onSubmit={saveDraft} className="admin-card p-6 space-y-4 max-w-4xl">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Brand Name
              <input className="admin-input" value={footer.brandName} onChange={(e) => setFooter({ ...footer, brandName: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Payment Badges (comma separated)
              <input
                className="admin-input"
                value={(footer.paymentBadges || []).join(', ')}
                onChange={(e) => setFooter({ ...footer, paymentBadges: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })}
              />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Contact Email
              <input className="admin-input" value={footer.contactEmail || ''} onChange={(e) => setFooter({ ...footer, contactEmail: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Contact Phone
              <input className="admin-input" value={footer.contactPhone || ''} onChange={(e) => setFooter({ ...footer, contactPhone: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1 md:col-span-2">
              Brand Description
              <textarea rows={2} className="admin-input" value={footer.description} onChange={(e) => setFooter({ ...footer, description: e.target.value })} />
            </label>
            <div className="md:col-span-2">
              <ImageUploadField label="Footer Logo (optional)" value={footer.logoUrl} onChange={(url) => setFooter({ ...footer, logoUrl: url })} />
            </div>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Copyright Text
              <input className="admin-input" value={footer.copyrightText} onChange={(e) => setFooter({ ...footer, copyrightText: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Legal / FSSAI Line
              <input className="admin-input" value={footer.legalText || ''} onChange={(e) => setFooter({ ...footer, legalText: e.target.value })} />
            </label>
          </div>

          <LinkListEditor title="Useful Links" items={footer.usefulLinks || []} onChange={(usefulLinks) => setFooter({ ...footer, usefulLinks })} />
          <LinkListEditor title="Popular Categories" items={footer.popularCategories || []} onChange={(popularCategories) => setFooter({ ...footer, popularCategories })} />
          <LinkListEditor title="Customer Support" items={footer.supportLinks || []} onChange={(supportLinks) => setFooter({ ...footer, supportLinks })} />
          <LinkListEditor title="Social Media Links" items={footer.socialLinks || []} onChange={(socialLinks) => setFooter({ ...footer, socialLinks })} />

          <div className="flex justify-end pt-4 border-t border-[#E8E8E8]">
            <button type="submit" className="admin-btn-primary">
              <Save size={15} /> Save Draft
            </button>
          </div>
        </form>
      )}
    </AdminShell>
  );
}
