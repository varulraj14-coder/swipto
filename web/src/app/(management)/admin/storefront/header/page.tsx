'use client';

import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import toast from 'react-hot-toast';
import type { AdminStorefrontOverviewDto, HeaderConfigDto } from '@/shared/storefront-types';
import { AdminShell } from '@/components/admin/AdminShell';
import { ImageUploadField, StorefrontBar } from '@/components/admin/StorefrontBar';
import { adminApi } from '@/lib/api';

export default function HeaderSettingsPage() {
  const [header, setHeader] = useState<HeaderConfigDto | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await adminApi.get<{ success: true } & AdminStorefrontOverviewDto>(
        '/admin/storefront',
      );
      setHeader(res.draft.header);
      setHasChanges(res.settings.hasUnpublishedChanges);
    } catch {
      toast.error('Failed to load header settings');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!header) return;
    setSaving(true);
    try {
      await adminApi.patch('/admin/storefront/settings', { header });
      setHasChanges(true);
      toast.success('Header settings saved to draft');
    } catch {
      toast.error('Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell>
      <StorefrontBar
        title="Header Settings"
        subtitle="Control logo, brand name, delivery message, rotating search placeholders, and announcement bar."
        hasChanges={hasChanges}
        onPublished={() => setHasChanges(false)}
      />

      {!header ? (
        <div className="p-10 text-center text-sm text-[#737373]">Loading...</div>
      ) : (
        <form onSubmit={saveDraft} className="admin-card p-6 space-y-5 max-w-3xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
              Brand Name
              <input
                className="admin-input"
                value={header.brandName}
                onChange={(e) => setHeader({ ...header, brandName: e.target.value })}
              />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
              Delivery Message
              <input
                className="admin-input"
                value={header.deliveryMessage}
                onChange={(e) => setHeader({ ...header, deliveryMessage: e.target.value })}
              />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
              Delivery Time Text
              <input
                className="admin-input"
                value={header.deliveryTimeText}
                onChange={(e) => setHeader({ ...header, deliveryTimeText: e.target.value })}
              />
            </label>
          </div>

          <ImageUploadField
            label="Website Logo (leave blank for default yellow bolt icon)"
            value={header.logoUrl}
            onChange={(url) => setHeader({ ...header, logoUrl: url })}
          />
          <ImageUploadField
            label="Mobile Logo (optional)"
            value={header.mobileLogoUrl}
            onChange={(url) => setHeader({ ...header, mobileLogoUrl: url })}
          />

          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
            Rotating Search Placeholders (one per line)
            <textarea
              rows={4}
              className="admin-input"
              value={(header.searchPlaceholders || []).join('\n')}
              onChange={(e) =>
                setHeader({
                  ...header,
                  searchPlaceholders: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean),
                })
              }
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
              Trending Search Keywords (comma separated)
              <input
                className="admin-input"
                value={(header.trendingKeywords || []).join(', ')}
                onChange={(e) =>
                  setHeader({
                    ...header,
                    trendingKeywords: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
              />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
              Recent Default Keywords (comma separated)
              <input
                className="admin-input"
                value={(header.recentKeywords || []).join(', ')}
                onChange={(e) =>
                  setHeader({
                    ...header,
                    recentKeywords: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                  })
                }
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-3 pt-2 border-t border-[#E8E8E8]">
            <label className="flex items-center gap-2 text-sm font-semibold bg-[#F7F8FA] px-4 py-2.5 rounded-xl border border-[#E8E8E8] cursor-pointer">
              <input
                type="checkbox"
                checked={header.showWishlist}
                onChange={(e) => setHeader({ ...header, showWishlist: e.target.checked })}
                className="accent-[#008749]"
              />
              Show Wishlist Icon
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold bg-[#F7F8FA] px-4 py-2.5 rounded-xl border border-[#E8E8E8] cursor-pointer">
              <input
                type="checkbox"
                checked={header.showOffersLink}
                onChange={(e) => setHeader({ ...header, showOffersLink: e.target.checked })}
                className="accent-[#008749]"
              />
              Show Offers Link
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold bg-[#EFFAF3] px-4 py-2.5 rounded-xl border border-[#CFEBD9] cursor-pointer">
              <input
                type="checkbox"
                checked={header.showAnnouncement}
                onChange={(e) => setHeader({ ...header, showAnnouncement: e.target.checked })}
                className="accent-[#008749]"
              />
              Show Announcement Bar
            </label>
          </div>

          {header.showAnnouncement && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5 sm:col-span-2">
                Announcement Text
                <input
                  className="admin-input"
                  value={header.announcementText || ''}
                  onChange={(e) => setHeader({ ...header, announcementText: e.target.value })}
                  placeholder="Free delivery on orders above ₹299!"
                />
              </label>
              <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
                Background Color
                <input
                  type="color"
                  className="admin-input h-11 !p-1"
                  value={header.announcementBgColor || '#006B39'}
                  onChange={(e) => setHeader({ ...header, announcementBgColor: e.target.value })}
                />
              </label>
            </div>
          )}

          <div className="flex justify-end pt-3 border-t border-[#E8E8E8]">
            <button type="submit" disabled={saving} className="admin-btn-primary">
              <Save size={15} /> {saving ? 'Saving...' : 'Save Draft'}
            </button>
          </div>
        </form>
      )}
    </AdminShell>
  );
}
