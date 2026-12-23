'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Link2,
  Rocket,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type { CategoryDto, ProductDto } from '@/shared/types';
import type {
  AdminStorefrontOverviewDto,
  BannerPlacementSlot,
  BannerRedirectType,
  CarouselConfigDto,
  CmsBannerItemDto,
} from '@/shared/storefront-types';
import { adminApi, getMediaUrl } from '@/lib/api';
import { HeroCarousel } from '@/components/storefront/HeroCarousel';
import { SecondaryBannerGrid } from '@/components/storefront/SecondaryBannerGrid';
import { StorefrontBar } from '@/components/admin/StorefrontBar';

const HERO_SLOTS = 4;
const SECONDARY_SLOTS: Array<{ slot: BannerPlacementSlot; label: string }> = [
  { slot: 'SECONDARY_LEFT', label: 'Left Banner' },
  { slot: 'SECONDARY_MIDDLE', label: 'Middle Banner' },
  { slot: 'SECONDARY_RIGHT', label: 'Right Banner' },
];

const REDIRECT_OPTIONS: Array<{ value: BannerRedirectType; label: string }> = [
  { value: 'MAIN_CATEGORY', label: 'Main Category' },
  { value: 'SUBCATEGORY', label: 'Subcategory' },
  { value: 'PRODUCT', label: 'Individual Product' },
  { value: 'OFFERS', label: 'Offers Page' },
  { value: 'COLLECTION', label: 'Product Collection' },
  { value: 'SEARCH', label: 'Search Results' },
  { value: 'INTERNAL_URL', label: 'Custom Internal URL (/path)' },
  { value: 'EXTERNAL_URL', label: 'External HTTPS URL (https://...)' },
];

const COLLECTION_OPTIONS = [
  { label: 'All Products', href: '/category/all' },
  { label: 'Offers & Deals', href: '/offers' },
  { label: 'Best Sellers', href: '/search?sort=popularity' },
  { label: 'Top Discounts', href: '/search?sort=discount' },
];

function imgPreviewSrc(src?: string | null): string {
  if (!src?.trim()) return '';
  if (src.startsWith('/')) return src;
  return getMediaUrl(src);
}

function validateLink(link?: string | null): boolean {
  const trimmed = link?.trim() || '';
  if (!trimmed) return true;
  return /^\/(?![\/\\])[^\s\\]*$/.test(trimmed) || /^https:\/\/[^\s\\]+$/i.test(trimmed);
}

function createEmptySlot(
  id: string,
  slot: BannerPlacementSlot,
  internalName: string,
  sortOrder: number,
): CmsBannerItemDto {
  return {
    id,
    title: internalName,
    internalName,
    slot,
    mode: 'full_image',
    image: '',
    mobileImage: null,
    altText: '',
    redirectType: 'MAIN_CATEGORY',
    redirectTargetId: null,
    link: '/category/all',
    startsAt: null,
    endsAt: null,
    sortOrder,
    isActive: false,
  };
}

function UploadImageBox({
  label,
  hint,
  aspectClass,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  aspectClass: string;
  value?: string | null;
  onChange: (next: string) => void;
}) {
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Please upload WebP, JPG, or PNG artwork');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await adminApi.post<{ success: true; url: string }>(
        '/admin/storefront/upload',
        fd,
      );
      onChange(res.url);
      toast.success('Banner image uploaded');
    } catch (err) {
      toast.error((err as Error).message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const preview = imgPreviewSrc(value);

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-bold text-[#161616]">{label}</span>
        <span className="text-[11px] text-[#737373]">{hint}</span>
      </div>

      {preview ? (
        <div className={`relative w-full ${aspectClass} rounded-[12px] overflow-hidden border border-[#E8E8E8] bg-[#F7F8FA]`}>
          <img src={preview} alt="" className="w-full h-full object-cover block" />
        </div>
      ) : (
        <div className={`w-full ${aspectClass} rounded-[12px] border-2 border-dashed border-[#D4D4D4] bg-[#F7F8FA] flex flex-col items-center justify-center gap-1 text-[#737373]`}>
          <ImagePlus size={20} />
          <span className="text-[11px] font-semibold">No artwork uploaded</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#008749] bg-[#EFFAF3] text-[#006B39] text-xs font-bold cursor-pointer hover:bg-[#008749] hover:text-white transition-colors">
          <ImagePlus size={13} />
          {uploading ? 'Uploading...' : preview ? 'Replace Image' : 'Upload Image'}
          <input
            type="file"
            accept="image/webp,image/jpeg,image/png"
            className="hidden"
            onChange={(e) => void handleFile(e)}
          />
        </label>
        {preview && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E8E8E8] bg-white text-[#DC2626] text-xs font-semibold hover:bg-[#FEF2F2] cursor-pointer"
          >
            <Trash2 size={13} /> Remove Image
          </button>
        )}
      </div>
    </div>
  );
}

function BannerSlotEditorCard({
  label,
  banner,
  isHero,
  canMoveUp,
  canMoveDown,
  onMove,
  onChange,
  parentCategories,
  subCategories,
  products,
}: {
  label: string;
  banner: CmsBannerItemDto;
  isHero: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMove?: (dir: -1 | 1) => void;
  onChange: (patch: Partial<CmsBannerItemDto>) => void;
  parentCategories: CategoryDto[];
  subCategories: CategoryDto[];
  products: ProductDto[];
}) {
  const [productQuery, setProductQuery] = useState('');
  const [parentForSub, setParentForSub] = useState<string>(() => {
    if (banner.redirectType === 'SUBCATEGORY' && banner.redirectTargetId) {
      const sub = subCategories.find((s) => s.id === banner.redirectTargetId);
      return sub?.parentCategoryId || parentCategories[0]?.id || '';
    }
    return parentCategories[0]?.id || '';
  });

  const redirectType: BannerRedirectType =
    (banner.redirectType as BannerRedirectType) ||
    (banner.link?.startsWith('https://')
      ? 'EXTERNAL_URL'
      : banner.link === '/offers'
        ? 'OFFERS'
        : banner.link?.startsWith('/search')
          ? 'SEARCH'
          : banner.link?.startsWith('/product/')
            ? 'PRODUCT'
            : banner.link?.match(/^\/category\/[^/]+\/[^/]+/)
              ? 'SUBCATEGORY'
              : banner.link?.startsWith('/category/')
                ? 'MAIN_CATEGORY'
                : 'INTERNAL_URL');

  const filteredSubs = useMemo(
    () => subCategories.filter((s) => s.parentCategoryId === parentForSub),
    [subCategories, parentForSub],
  );

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return products
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.brand || '').toLowerCase().includes(q))
      .slice(0, 25);
  }, [products, productQuery]);

  const handleTypeChange = (nextType: BannerRedirectType) => {
    if (nextType === 'OFFERS') {
      onChange({ redirectType: nextType, redirectTargetId: null, link: '/offers' });
    } else if (nextType === 'COLLECTION') {
      onChange({ redirectType: nextType, redirectTargetId: null, link: '/category/all' });
    } else if (nextType === 'SEARCH') {
      onChange({ redirectType: nextType, redirectTargetId: null, link: '/search?q=' });
    } else if (nextType === 'MAIN_CATEGORY') {
      const first = parentCategories[0];
      onChange({
        redirectType: nextType,
        redirectTargetId: first?.id ?? null,
        link: first ? `/category/${first.slug}` : '/category/all',
      });
    } else if (nextType === 'SUBCATEGORY') {
      const firstParent = parentCategories[0]?.id || '';
      setParentForSub(firstParent);
      const firstSub = subCategories.find((s) => s.parentCategoryId === firstParent);
      const parentObj = parentCategories.find((c) => c.id === firstParent);
      onChange({
        redirectType: nextType,
        redirectTargetId: firstSub?.id ?? null,
        link:
          firstSub && parentObj
            ? `/category/${parentObj.slug}/${firstSub.slug}`
            : parentObj
              ? `/category/${parentObj.slug}`
              : '/category/all',
      });
    } else if (nextType === 'PRODUCT') {
      const firstProd = products[0];
      onChange({
        redirectType: nextType,
        redirectTargetId: firstProd?.id ?? null,
        link: firstProd ? `/product/${firstProd.id}` : '/category/all',
      });
    } else {
      onChange({ redirectType: nextType, redirectTargetId: null });
    }
  };

  const searchTerm = useMemo(() => {
    if (!banner.link?.startsWith('/search?q=')) return '';
    try {
      return decodeURIComponent(banner.link.replace('/search?q=', '').split('&')[0] || '');
    } catch {
      return '';
    }
  }, [banner.link]);

  const linkValid = validateLink(banner.link);

  return (
    <div className="admin-card p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E8E8E8]">
        <div className="flex items-center gap-2">
          <span className="admin-pill">{label}</span>
          {!banner.image?.trim() && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#F3F4F6] text-[#525252]">
              Empty Slot
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={banner.isActive}
              onChange={(e) => onChange({ isActive: e.target.checked })}
              className="accent-[#008749] w-4 h-4"
            />
            {banner.isActive ? 'Active' : 'Inactive'}
          </label>
          {onMove && (
            <>
              <button
                type="button"
                disabled={!canMoveUp}
                onClick={() => onMove(-1)}
                aria-label="Move slide up"
                className="p-1.5 rounded-lg border border-[#E8E8E8] hover:bg-[#EFFAF3] disabled:opacity-35 cursor-pointer"
              >
                <ArrowUp size={13} />
              </button>
              <button
                type="button"
                disabled={!canMoveDown}
                onClick={() => onMove(1)}
                aria-label="Move slide down"
                className="p-1.5 rounded-lg border border-[#E8E8E8] hover:bg-[#EFFAF3] disabled:opacity-35 cursor-pointer"
              >
                <ArrowDown size={13} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Artwork Uploads */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <UploadImageBox
          label="Desktop Banner Image"
          hint={isHero ? 'Recommended: 1320 × 280 px (WebP/JPG/PNG)' : 'Recommended: 429 × 180 px (WebP/JPG/PNG)'}
          aspectClass={isHero ? 'aspect-[1320/280]' : 'aspect-[429/180]'}
          value={banner.image}
          onChange={(url) => onChange({ image: url, mode: 'full_image' })}
        />
        <UploadImageBox
          label="Mobile Banner Image (optional)"
          hint={isHero ? 'Recommended: 780 × 380 px (WebP/JPG/PNG)' : 'Recommended: 780 × 328 px (WebP/JPG/PNG)'}
          aspectClass={isHero ? 'aspect-[2/1] max-h-[120px]' : 'aspect-[429/180]'}
          value={banner.mobileImage}
          onChange={(url) => onChange({ mobileImage: url || null })}
        />
      </div>

      {/* Metadata */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-2 border-t border-[#E8E8E8]">
        <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
          Internal Banner Name (admin only)
          <input
            type="text"
            value={banner.internalName ?? banner.title ?? ''}
            onChange={(e) => onChange({ internalName: e.target.value, title: e.target.value })}
            placeholder={`e.g. ${label} Promo`}
            className="admin-input"
          />
        </label>
        <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
          Image Alt Text (accessibility)
          <input
            type="text"
            value={banner.altText ?? ''}
            onChange={(e) => onChange({ altText: e.target.value })}
            placeholder="Describe the artwork for screen readers"
            className="admin-input"
          />
        </label>
        <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
          Display Order
          <input
            type="number"
            min={0}
            value={banner.sortOrder}
            onChange={(e) => onChange({ sortOrder: Number(e.target.value) })}
            className="admin-input tabular-nums"
          />
        </label>
      </div>

      {/* Structured Redirection */}
      <div className="bg-[#F7F8FA] border border-[#E8E8E8] rounded-[12px] p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
            Redirect Type
            <select
              value={redirectType}
              onChange={(e) => handleTypeChange(e.target.value as BannerRedirectType)}
              className="admin-input bg-white"
            >
              {REDIRECT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          {redirectType === 'MAIN_CATEGORY' && (
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Select Main Category
              <select
                value={banner.redirectTargetId || ''}
                onChange={(e) => {
                  const cat = parentCategories.find((c) => c.id === e.target.value);
                  onChange({
                    redirectType: 'MAIN_CATEGORY',
                    redirectTargetId: cat?.id ?? null,
                    link: cat ? `/category/${cat.slug}` : '/category/all',
                  });
                }}
                className="admin-input bg-white"
              >
                <option value="">Choose a category...</option>
                {parentCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          {redirectType === 'SUBCATEGORY' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
                Parent Category
                <select
                  value={parentForSub}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setParentForSub(pid);
                    const pObj = parentCategories.find((c) => c.id === pid);
                    onChange({
                      redirectType: 'SUBCATEGORY',
                      redirectTargetId: null,
                      link: pObj ? `/category/${pObj.slug}` : '/category/all',
                    });
                  }}
                  className="admin-input bg-white"
                >
                  <option value="">Select parent...</option>
                  {parentCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
                Subcategory
                <select
                  value={banner.redirectTargetId || ''}
                  onChange={(e) => {
                    const sub = filteredSubs.find((s) => s.id === e.target.value);
                    const pObj = parentCategories.find((c) => c.id === parentForSub);
                    onChange({
                      redirectType: 'SUBCATEGORY',
                      redirectTargetId: sub?.id ?? null,
                      link:
                        sub && pObj
                          ? `/category/${pObj.slug}/${sub.slug}`
                          : pObj
                            ? `/category/${pObj.slug}`
                            : '/category/all',
                    });
                  }}
                  className="admin-input bg-white"
                >
                  <option value="">Select subcategory...</option>
                  {filteredSubs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {redirectType === 'PRODUCT' && (
            <div className="space-y-1.5">
              <div className="relative">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#737373]" />
                <input
                  type="text"
                  value={productQuery}
                  onChange={(e) => setProductQuery(e.target.value)}
                  placeholder="Search products..."
                  className="admin-input pl-8 bg-white"
                />
              </div>
              <select
                value={banner.redirectTargetId || ''}
                onChange={(e) => {
                  const p = products.find((x) => x.id === e.target.value);
                  onChange({
                    redirectType: 'PRODUCT',
                    redirectTargetId: p?.id ?? null,
                    link: p ? `/product/${p.id}` : '/category/all',
                  });
                }}
                className="admin-input bg-white"
              >
                <option value="">Choose a product...</option>
                {filteredProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (₹{p.price})
                  </option>
                ))}
              </select>
            </div>
          )}

          {redirectType === 'COLLECTION' && (
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Collection Destination
              <select
                value={banner.link || '/category/all'}
                onChange={(e) =>
                  onChange({ redirectType: 'COLLECTION', redirectTargetId: null, link: e.target.value })
                }
                className="admin-input bg-white"
              >
                {COLLECTION_OPTIONS.map((c) => (
                  <option key={c.href} value={c.href}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {redirectType === 'SEARCH' && (
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Search Keyword
              <input
                type="text"
                value={searchTerm}
                onChange={(e) =>
                  onChange({
                    redirectType: 'SEARCH',
                    redirectTargetId: null,
                    link: `/search?q=${encodeURIComponent(e.target.value)}`,
                  })
                }
                placeholder="e.g. chocolate"
                className="admin-input bg-white"
              />
            </label>
          )}

          {redirectType === 'OFFERS' && (
            <div className="flex items-end pb-2 text-xs font-semibold text-[#006B39]">
              Automatically links to /offers
            </div>
          )}

          {(redirectType === 'INTERNAL_URL' || redirectType === 'EXTERNAL_URL') && (
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              {redirectType === 'EXTERNAL_URL' ? 'HTTPS URL' : 'Internal Path'}
              <input
                type="text"
                value={banner.link || ''}
                onChange={(e) =>
                  onChange({ redirectType, redirectTargetId: null, link: e.target.value })
                }
                placeholder={redirectType === 'EXTERNAL_URL' ? 'https://example.com' : '/category/all'}
                className={`admin-input bg-white ${!linkValid ? '!border-[#DC2626]' : ''}`}
              />
            </label>
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-[#525252]">
          <Link2 size={13} className="text-[#008749] shrink-0" />
          <span className="font-semibold">Destination URL:</span>
          <code className={`truncate ${linkValid ? 'text-[#006B39]' : 'text-[#DC2626] font-bold'}`}>
            {banner.link || 'Not set'}
          </code>
          {!linkValid && (
            <span className="text-[#DC2626] font-bold ml-1">Invalid (use /path or https://)</span>
          )}
        </div>
      </div>

      {/* Scheduling */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
          Schedule Start (optional)
          <input
            type="datetime-local"
            className="admin-input"
            value={banner.startsAt ? banner.startsAt.slice(0, 16) : ''}
            onChange={(e) =>
              onChange({ startsAt: e.target.value ? new Date(e.target.value).toISOString() : null })
            }
          />
        </label>
        <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
          Schedule End (optional)
          <input
            type="datetime-local"
            className="admin-input"
            value={banner.endsAt ? banner.endsAt.slice(0, 16) : ''}
            onChange={(e) =>
              onChange({ endsAt: e.target.value ? new Date(e.target.value).toISOString() : null })
            }
          />
        </label>
      </div>
    </div>
  );
}

export function BannerSlotManager({
  initialView = 'all',
}: {
  initialView?: 'all' | 'hero' | 'secondary';
}) {
  const [heroSlots, setHeroSlots] = useState<CmsBannerItemDto[]>([]);
  const [secondarySlots, setSecondarySlots] = useState<CmsBannerItemDto[]>([]);
  const [carousel, setCarousel] = useState<CarouselConfigDto>({
    autoplay: true,
    durationMs: 4000,
    showIndicators: true,
    pauseOnHover: true,
  });
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [hasChanges, setHasChanges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const parentCategories = useMemo(
    () => categories.filter((c) => !c.parentCategoryId && !c.isArchived),
    [categories],
  );
  const subCategories = useMemo(
    () => categories.filter((c) => Boolean(c.parentCategoryId) && !c.isArchived),
    [categories],
  );

  const load = async () => {
    setLoading(true);
    try {
      const [sfRes, catRes, prodRes] = await Promise.all([
        adminApi.get<{ success: true } & AdminStorefrontOverviewDto>('/admin/storefront'),
        adminApi.get<{ success: true; categories: CategoryDto[] }>('/categories/admin'),
        adminApi.getProducts({ limit: 100, includeInactive: 'false' }),
      ]);

      const rawHeroes = (sfRes.draft.heroBanners || []).slice(0, HERO_SLOTS);
      const nextHeroes: CmsBannerItemDto[] = [];
      for (let i = 0; i < HERO_SLOTS; i++) {
        nextHeroes.push(
          rawHeroes[i]
            ? { ...rawHeroes[i], slot: 'HERO_CAROUSEL', mode: 'full_image', sortOrder: i }
            : createEmptySlot(`hero-slot-${i + 1}`, 'HERO_CAROUSEL', `Hero Slide ${i + 1}`, i),
        );
      }

      const rawSec = sfRes.draft.secondaryBanners || [];
      const nextSec: CmsBannerItemDto[] = SECONDARY_SLOTS.map(({ slot, label }, i) => {
        const match = rawSec.find(
          (b) =>
            b.slot === slot ||
            (slot === 'SECONDARY_MIDDLE' && b.slot === 'SECONDARY_CENTER'),
        );
        return match
          ? { ...match, slot, mode: 'full_image', sortOrder: i }
          : createEmptySlot(`sec-slot-${i + 1}`, slot, label, i);
      });

      setHeroSlots(nextHeroes);
      setSecondarySlots(nextSec);
      setCarousel({
        autoplay: sfRes.draft.carousel?.autoplay ?? true,
        durationMs: sfRes.draft.carousel?.durationMs ?? 4000,
        showIndicators: sfRes.draft.carousel?.showIndicators ?? true,
        pauseOnHover: sfRes.draft.carousel?.pauseOnHover ?? true,
      });
      setCategories(catRes.categories || []);
      setProducts(prodRes.products || []);
      setHasChanges(sfRes.settings.hasUnpublishedChanges);
    } catch {
      toast.error('Failed to load banner configuration');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const updateHero = (idx: number, patch: Partial<CmsBannerItemDto>) => {
    setHeroSlots((prev) => prev.map((b, i) => (i === idx ? { ...b, ...patch } : b)));
  };

  const moveHero = (idx: number, dir: -1 | 1) => {
    setHeroSlots((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next.map((b, i) => ({ ...b, sortOrder: i }));
    });
  };

  const updateSecondary = (idx: number, patch: Partial<CmsBannerItemDto>) => {
    setSecondarySlots((prev) => prev.map((b, i) => (i === idx ? { ...b, ...patch } : b)));
  };

  const validateAll = (): boolean => {
    for (const b of [...heroSlots, ...secondarySlots]) {
      if (!validateLink(b.link)) {
        toast.error(`Invalid destination URL on "${b.internalName || b.title}"`);
        return false;
      }
      if (b.startsAt && b.endsAt && new Date(b.endsAt) < new Date(b.startsAt)) {
        toast.error(`End date must be after start date on "${b.internalName || b.title}"`);
        return false;
      }
    }
    return true;
  };

  const saveDraft = async (andPublish = false) => {
    if (!validateAll()) return;
    setSaving(true);
    try {
      await adminApi.patch('/admin/storefront/settings', {
        heroBanners: heroSlots.map((b, i) => ({
          ...b,
          slot: 'HERO_CAROUSEL',
          mode: 'full_image',
          sortOrder: i,
        })),
        secondaryBanners: secondarySlots.map((b, i) => ({
          ...b,
          mode: 'full_image',
          sortOrder: i,
        })),
        carousel,
      });
      if (andPublish) {
        const res = await adminApi.post<{ success: true; version: { versionNumber: number } }>(
          '/admin/storefront/publish',
          { label: 'Full-image promotional banners update' },
        );
        setHasChanges(false);
        toast.success(`Saved & published Homepage v${res.version.versionNumber}!`);
      } else {
        setHasChanges(true);
        toast.success('Banners saved to draft');
      }
    } catch (err) {
      toast.error((err as Error).message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const showHero = initialView === 'all' || initialView === 'hero';
  const showSecondary = initialView === 'all' || initialView === 'secondary';

  return (
    <div>
      <StorefrontBar
        title={
          initialView === 'hero'
            ? 'Main Hero Carousel (4 Slots)'
            : initialView === 'secondary'
              ? 'Secondary Promotional Banners (3 Slots)'
              : 'Banner Management'
        }
        subtitle="Upload finished full-image artwork (WebP, JPG, PNG). No text overlays or CTA buttons are added on the storefront."
        hasChanges={hasChanges}
        onPublished={() => setHasChanges(false)}
        extra={
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveDraft(false)}
              className="admin-btn-secondary"
            >
              <Save size={14} /> Save Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveDraft(true)}
              className="admin-btn-primary"
            >
              <Rocket size={14} /> {saving ? 'Saving...' : 'Save & Publish'}
            </button>
          </div>
        }
      />

      {loading ? (
        <div className="admin-card p-10 text-center text-sm text-[#737373]">
          Loading banner slots...
        </div>
      ) : (
        <div className="space-y-8">
          {showHero && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-extrabold text-[#161616]">
                    A. Main Hero Carousel (4 Configurable Slides)
                  </h3>
                  <p className="text-xs text-[#737373]">
                    Desktop <b>1320 × 280 px</b> · Mobile <b>780 × 380 px</b> · Auto-slides every {Math.round((carousel.durationMs || 4000) / 1000)}s with infinite loop.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#525252] bg-white border border-[#E8E8E8] rounded-xl px-3.5 py-2">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={carousel.autoplay}
                      onChange={(e) => setCarousel({ ...carousel, autoplay: e.target.checked })}
                      className="accent-[#008749]"
                    />
                    Autoplay
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={carousel.showIndicators}
                      onChange={(e) => setCarousel({ ...carousel, showIndicators: e.target.checked })}
                      className="accent-[#008749]"
                    />
                    Dots
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={carousel.pauseOnHover}
                      onChange={(e) => setCarousel({ ...carousel, pauseOnHover: e.target.checked })}
                      className="accent-[#008749]"
                    />
                    Pause on Hover
                  </label>
                  <label className="flex items-center gap-1.5">
                    Interval (ms)
                    <input
                      type="number"
                      min={2000}
                      step={500}
                      value={carousel.durationMs}
                      onChange={(e) => setCarousel({ ...carousel, durationMs: Number(e.target.value) })}
                      className="admin-input !w-24 !py-1 !min-h-0 tabular-nums"
                    />
                  </label>
                </div>
              </div>

              {heroSlots.some((b) => b.isActive && b.image?.trim()) && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#737373]">
                    Live Preview (Active Slides Only)
                  </p>
                  <HeroCarousel
                    slides={heroSlots.filter((b) => b.isActive && b.image?.trim())}
                    config={carousel}
                  />
                </div>
              )}

              <div className="space-y-4">
                {heroSlots.map((banner, i) => (
                  <BannerSlotEditorCard
                    key={banner.id}
                    label={`Slide ${i + 1}`}
                    banner={banner}
                    isHero
                    canMoveUp={i > 0}
                    canMoveDown={i < heroSlots.length - 1}
                    onMove={(dir) => moveHero(i, dir)}
                    onChange={(patch) => updateHero(i, patch)}
                    parentCategories={parentCategories}
                    subCategories={subCategories}
                    products={products}
                  />
                ))}
              </div>
            </section>
          )}

          {showSecondary && (
            <section className="space-y-4">
              <div>
                <h3 className="text-lg font-extrabold text-[#161616]">
                  B. Secondary Promotional Banners (3 Positions)
                </h3>
                <p className="text-xs text-[#737373]">
                  Desktop <b>429 × 180 px</b> · Mobile <b>780 × 328 px</b> · Three edge-to-edge clickable cards below the hero carousel.
                </p>
              </div>

              {secondarySlots.some((b) => b.isActive && b.image?.trim()) && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#737373]">
                    Live 3-Banner Preview
                  </p>
                  <SecondaryBannerGrid
                    banners={secondarySlots.filter((b) => b.isActive && b.image?.trim())}
                  />
                </div>
              )}

              <div className="space-y-4">
                {secondarySlots.map((banner, i) => (
                  <BannerSlotEditorCard
                    key={banner.id}
                    label={SECONDARY_SLOTS[i].label}
                    banner={banner}
                    isHero={false}
                    onChange={(patch) => updateSecondary(i, patch)}
                    parentCategories={parentCategories}
                    subCategories={subCategories}
                    products={products}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
