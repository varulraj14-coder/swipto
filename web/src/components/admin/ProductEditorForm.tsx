'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  ImagePlus,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type {
  CategoryDto,
  CouponDto,
  ProductDto,
  ProductHighlightDto,
  ProductOfferDto,
  ProductSpecificationDto,
} from '@/shared/types';
import { adminApi, getMediaUrl } from '@/lib/api';
import { HIGHLIGHT_ICONS } from '@/components/product/ProductHighlights';

type VariantDraft = {
  id?: string;
  sku: string;
  packSize: string;
  unit: string;
  price: string;
  mrp: string;
  stock: string;
  image: string;
  isAvailable: boolean;
  isDefault: boolean;
};

const TABS = [
  { id: 'basic', label: '1. Basic Info' },
  { id: 'images', label: '2. Images' },
  { id: 'variants', label: '3. Pricing & Variants' },
  { id: 'highlights', label: '4. Highlights' },
  { id: 'specs', label: '5. Specifications' },
  { id: 'offers', label: '6. Offers' },
  { id: 'related', label: '7. Related' },
  { id: 'publish', label: '8. Publishing' },
] as const;

type TabId = (typeof TABS)[number]['id'];

function moveItem<T>(arr: T[], idx: number, dir: -1 | 1): T[] {
  const next = [...arr];
  const target = idx + dir;
  if (target < 0 || target >= next.length) return arr;
  [next[idx], next[target]] = [next[target], next[idx]];
  return next;
}

export function ProductEditorForm({
  editing,
  categories,
  allSubCategories,
  allProducts,
  coupons,
  onCancel,
  onSaved,
}: {
  editing: ProductDto | null;
  categories: CategoryDto[];
  allSubCategories: CategoryDto[];
  allProducts: ProductDto[];
  coupons: CouponDto[];
  onCancel: () => void;
  onSaved: (saved: ProductDto) => void;
}) {
  const [activeTab, setActiveTab] = useState<TabId>('basic');
  const [saving, setSaving] = useState(false);

  // Tab 1: Basic Info
  const [name, setName] = useState(editing?.name ?? '');
  const [brand, setBrand] = useState(editing?.brand ?? '');
  const [categoryId, setCategoryId] = useState(editing?.categoryId ?? categories[0]?.id ?? '');
  const [subCategoryId, setSubCategoryId] = useState(editing?.subCategoryId ?? '');
  const [shortDescription, setShortDescription] = useState(editing?.shortDescription ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [tags, setTags] = useState((editing?.tags ?? []).join(', '));
  const [status, setStatus] = useState<'DRAFT' | 'PUBLISHED'>(
    editing?.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
  );

  // Tab 2: Images
  const [keptImages, setKeptImages] = useState<string[]>(editing?.images ? [...editing.images] : []);
  const [newFiles, setNewFiles] = useState<FileList | null>(null);

  // Tab 3: Pricing & Variants
  const [variants, setVariants] = useState<VariantDraft[]>(() => {
    if (editing?.variants && editing.variants.length > 0) {
      return editing.variants.map((v) => ({
        id: v.id,
        sku: v.sku ?? '',
        packSize: v.packSize,
        unit: v.unit ?? '',
        price: String(v.price),
        mrp: String(v.mrp),
        stock: String(v.stock),
        image: v.image ?? '',
        isAvailable: v.isAvailable,
        isDefault: v.isDefault,
      }));
    }
    return [
      {
        sku: editing?.sku ?? '',
        packSize: editing?.packSize ?? editing?.weight ?? '1 Unit',
        unit: editing?.unit ?? '',
        price: editing ? String(editing.price) : '',
        mrp: editing ? String(editing.mrp) : '',
        stock: editing ? String(editing.stock) : '10',
        image: editing?.images?.[0] ?? '',
        isAvailable: true,
        isDefault: true,
      },
    ];
  });

  // Tab 4: Highlights
  const [highlightItems, setHighlightItems] = useState<ProductHighlightDto[]>(() => {
    if (editing?.highlightItems && editing.highlightItems.length > 0) {
      return editing.highlightItems.map((h, i) => ({ ...h, sortOrder: i }));
    }
    return (editing?.highlights ?? []).map((h, i) => ({
      icon: 'verified',
      label: h.label,
      value: h.value,
      sortOrder: i,
    }));
  });

  // Tab 5: Specifications
  const [specifications, setSpecifications] = useState<ProductSpecificationDto[]>(() => {
    if (editing?.specifications && editing.specifications.length > 0) {
      return editing.specifications.map((s, i) => ({ ...s, sortOrder: i }));
    }
    return (editing?.information ?? []).map((s, i) => ({
      label: s.label,
      value: s.value,
      sortOrder: i,
    }));
  });

  // Tab 6: Offers
  const [productOffers, setProductOffers] = useState<ProductOfferDto[]>(() =>
    editing?.productOffers ? editing.productOffers.map((o, i) => ({ ...o, sortOrder: i })) : [],
  );

  // Tab 7: Related Products
  const [relatedIds, setRelatedIds] = useState<string[]>(editing?.relatedProductIds ?? []);
  const [autoRecommendations, setAutoRecommendations] = useState(
    editing?.autoRecommendations ?? true,
  );
  const [relatedSearch, setRelatedSearch] = useState('');

  // Tab 8: Publishing
  const [isActive, setIsActive] = useState(editing ? editing.isActive : true);
  const [isFeatured, setIsFeatured] = useState(editing?.isFeatured ?? false);
  const [isHomePage, setIsHomePage] = useState(editing?.isHomePage ?? false);
  const [easyRefunds, setEasyRefunds] = useState(editing?.easyRefunds ?? false);
  const [displayOrder, setDisplayOrder] = useState(String(editing?.displayOrder ?? 0));

  const dependentSubs = useMemo(
    () => allSubCategories.filter((s) => s.parentCategoryId === categoryId),
    [allSubCategories, categoryId],
  );

  const searchableProducts = useMemo(() => {
    const q = relatedSearch.trim().toLowerCase();
    return allProducts
      .filter((p) => p.id !== editing?.id && !relatedIds.includes(p.id))
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.brand ?? '').toLowerCase().includes(q))
      .slice(0, 8);
  }, [allProducts, editing?.id, relatedIds, relatedSearch]);

  const setDefaultVariant = (idx: number) => {
    setVariants((prev) => prev.map((v, i) => ({ ...v, isDefault: i === idx })));
  };

  const handleAttachCoupon = (couponId: string) => {
    const coupon = coupons.find((c) => c.id === couponId);
    if (!coupon) return;
    if (productOffers.some((o) => o.couponId === coupon.id)) {
      toast.error('This coupon is already attached');
      return;
    }
    const label =
      coupon.discountType === 'PERCENTAGE'
        ? `${coupon.discountValue}% OFF`
        : `Flat ₹${coupon.discountValue} OFF`;
    setProductOffers((prev) => [
      ...prev,
      {
        couponId: coupon.id,
        title: `${label} with ${coupon.code}`,
        description:
          coupon.minOrderValuePaise > 0
            ? `Valid on orders above ₹${coupon.minOrderValuePaise / 100}`
            : 'Valid on this product',
        couponCode: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        minOrderValue: coupon.minOrderValuePaise / 100,
        startsAt: null,
        endsAt: coupon.expiresAt ? coupon.expiresAt.slice(0, 10) : null,
        isActive: coupon.isActive,
        sortOrder: prev.length,
      },
    ]);
  };

  const submitWithStatus = async (overrideStatus?: 'DRAFT' | 'PUBLISHED') => {
    const targetStatus = overrideStatus ?? status;
    if (!name.trim()) {
      setActiveTab('basic');
      return toast.error('Product name is required');
    }
    if (!categoryId) {
      setActiveTab('basic');
      return toast.error('Please select a main category');
    }
    if (newFiles && keptImages.length + newFiles.length > 8) {
      setActiveTab('images');
      return toast.error('Maximum 8 product images allowed');
    }

    const validVariants = variants.filter((v) => v.packSize.trim() && Number(v.price) > 0);
    if (validVariants.length === 0) {
      setActiveTab('variants');
      return toast.error('Add at least one variant with pack size and selling price');
    }
    for (const v of validVariants) {
      const priceNum = Number(v.price);
      const mrpNum = Number(v.mrp || v.price);
      if (mrpNum < priceNum) {
        setActiveTab('variants');
        return toast.error(`MRP must be ≥ selling price for variant "${v.packSize}"`);
      }
      if (Number(v.stock) < 0) {
        setActiveTab('variants');
        return toast.error(`Stock cannot be negative for variant "${v.packSize}"`);
      }
    }

    setSaving(true);
    try {
      const defaultVar = validVariants.find((v) => v.isDefault) ?? validVariants[0];
      const subName = allSubCategories.find((s) => s.id === subCategoryId)?.name ?? '';

      const fd = new FormData();
      fd.append('name', name.trim());
      fd.append('brand', brand.trim());
      fd.append('categoryId', categoryId);
      fd.append('subCategoryId', subCategoryId);
      fd.append('subCategory', subName);
      fd.append('shortDescription', shortDescription.trim());
      fd.append('description', description.trim() || name.trim());
      fd.append(
        'tags',
        JSON.stringify(
          tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
        ),
      );
      fd.append('status', targetStatus);
      fd.append('price', String(defaultVar.price));
      fd.append('mrp', String(defaultVar.mrp || defaultVar.price));
      fd.append(
        'stock',
        String(validVariants.reduce((sum, v) => sum + Math.max(0, Number(v.stock || 0)), 0)),
      );
      fd.append('sku', defaultVar.sku.trim());
      fd.append('packSize', defaultVar.packSize.trim());
      fd.append('unit', defaultVar.unit.trim());
      fd.append(
        'variants',
        JSON.stringify(
          validVariants.map((v) => ({
            ...(v.id ? { id: v.id } : {}),
            sku: v.sku.trim() || null,
            packSize: v.packSize.trim(),
            unit: v.unit.trim() || null,
            price: Number(v.price),
            mrp: Number(v.mrp || v.price),
            stock: Math.max(0, Math.floor(Number(v.stock || 0))),
            image: v.image || null,
            isAvailable: v.isAvailable,
            isDefault: v === defaultVar,
          })),
        ),
      );
      fd.append(
        'highlightItems',
        JSON.stringify(highlightItems.filter((h) => h.label.trim() && h.value.trim())),
      );
      fd.append(
        'specifications',
        JSON.stringify(specifications.filter((s) => s.label.trim() && s.value.trim())),
      );
      fd.append(
        'productOffers',
        JSON.stringify(
          productOffers
            .filter((o) => o.title.trim())
            .map((o) => ({
              couponId: o.couponId || null,
              title: o.title.trim(),
              description: o.description?.trim() || null,
              couponCode: o.couponCode?.trim().toUpperCase() || null,
              discountType: o.discountType || null,
              discountValue: o.discountValue ?? null,
              minOrderValue: o.minOrderValue ?? null,
              startsAt: o.startsAt || null,
              endsAt: o.endsAt || null,
              isActive: o.isActive,
            })),
        ),
      );
      fd.append('relatedProductIds', JSON.stringify(relatedIds));
      fd.append('autoRecommendations', String(autoRecommendations));
      fd.append('isActive', String(isActive));
      fd.append('isFeatured', String(isFeatured));
      fd.append('isHomePage', String(isHomePage));
      fd.append('easyRefunds', String(easyRefunds));
      fd.append('displayOrder', String(Number(displayOrder || 0)));

      if (editing) {
        fd.append('keepImages', JSON.stringify(keptImages));
      }
      if (newFiles) {
        Array.from(newFiles).forEach((f) => fd.append('images', f));
      }

      const res = editing
        ? await adminApi.patch<{ success: true; product: ProductDto }>(`/products/${editing.id}`, fd)
        : await adminApi.post<{ success: true; product: ProductDto }>('/products', fd);

      toast.success(targetStatus === 'DRAFT' ? 'Saved as draft' : 'Product published');
      onSaved(res.product);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to save product');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-card p-5 sm:p-6 mb-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E8E8E8]">
        <div>
          <h3 className="font-extrabold text-lg text-[#161616]">
            {editing ? `Edit · ${editing.name}` : 'Add New Product'}
          </h3>
          <p className="text-xs text-[#737373]">
            Configure images, variants, highlights, custom specifications, offers, and recommendations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-bold ${
              status === 'PUBLISHED'
                ? 'bg-[#EFFAF3] text-[#006B39]'
                : 'bg-[#FFFBE6] text-[#9A6E00]'
            }`}
          >
            {status}
          </span>
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-lg border border-[#E8E8E8] hover:bg-[#F7F8FA] cursor-pointer"
            aria-label="Close editor"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* 8 Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 border-b border-[#E8E8E8]">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-2 rounded-t-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#EFFAF3] text-[#006B39] border-b-2 border-[#008749]'
                : 'text-[#525252] hover:bg-[#F7F8FA]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Basic Information */}
      {activeTab === 'basic' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5 md:col-span-2">
            Product Name *
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Amul Taaza Toned Fresh Milk"
              className="admin-input"
            />
          </label>
          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
            Brand
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g. Amul"
              className="admin-input"
            />
          </label>

          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
            Main Category *
            <select
              required
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setSubCategoryId('');
              }}
              className="admin-input"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
            Subcategory (filtered by main category)
            <select
              value={subCategoryId}
              onChange={(e) => setSubCategoryId(e.target.value)}
              className="admin-input"
            >
              <option value="">None</option>
              {dependentSubs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
            Product Status
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value === 'DRAFT' ? 'DRAFT' : 'PUBLISHED')}
              className="admin-input"
            >
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
            </select>
          </label>

          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5 md:col-span-3">
            Short Description
            <input
              type="text"
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              placeholder="One-line highlight shown under the product title"
              className="admin-input"
            />
          </label>

          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5 md:col-span-3">
            Full Description *
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detailed description of the product..."
              className="admin-input"
            />
          </label>

          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5 md:col-span-3">
            Search Tags (comma separated)
            <input
              type="text"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="fresh, milk, dairy, tones"
              className="admin-input"
            />
          </label>
        </div>
      )}

      {/* TAB 2: Product Images */}
      {activeTab === 'images' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#525252]">
              The first image is the primary image. Reorder or remove images below (up to 8 total).
            </p>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#008749] text-[#006B39] bg-[#EFFAF3] text-xs font-bold cursor-pointer hover:bg-[#008749] hover:text-white transition-colors">
              <ImagePlus size={15} />
              Upload Images
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => setNewFiles(e.target.files)}
              />
            </label>
          </div>

          {newFiles && newFiles.length > 0 && (
            <div className="p-3 rounded-xl bg-[#EFFAF3] border border-[#008749]/30 text-xs text-[#006B39] font-semibold">
              {newFiles.length} new image{newFiles.length > 1 ? 's' : ''} queued for upload on save.
            </div>
          )}

          {keptImages.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-[#E8E8E8] text-center text-xs text-[#737373]">
              No saved images yet. Upload product photos to display in the gallery.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {keptImages.map((img, i) => (
                <div
                  key={img + i}
                  className={`rounded-xl border p-2 flex flex-col gap-2 bg-[#F7F8FA] ${
                    i === 0 ? 'border-[#008749] ring-1 ring-[#008749]/30' : 'border-[#E8E8E8]'
                  }`}
                >
                  <div className="relative h-28 bg-white rounded-lg overflow-hidden">
                    <img
                      src={getMediaUrl(img) || '/placeholder-product.svg'}
                      alt=""
                      className="w-full h-full object-contain"
                    />
                    {i === 0 && (
                      <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-[#008749] text-white text-[10px] font-bold">
                        Primary
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        aria-label="Move left"
                        onClick={() => setKeptImages((prev) => moveItem(prev, i, -1))}
                        className="p-1.5 rounded bg-white border border-[#E8E8E8] hover:bg-[#EFFAF3] cursor-pointer"
                      >
                        <ArrowUp size={12} className="-rotate-90" />
                      </button>
                      <button
                        type="button"
                        aria-label="Move right"
                        onClick={() => setKeptImages((prev) => moveItem(prev, i, 1))}
                        className="p-1.5 rounded bg-white border border-[#E8E8E8] hover:bg-[#EFFAF3] cursor-pointer"
                      >
                        <ArrowDown size={12} className="-rotate-90" />
                      </button>
                    </div>
                    {i > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setKeptImages((prev) => {
                            const copy = [...prev];
                            const [picked] = copy.splice(i, 1);
                            return [picked, ...copy];
                          })
                        }
                        className="text-[10px] font-bold text-[#008749] hover:underline cursor-pointer"
                      >
                        Set Primary
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Remove image"
                      onClick={() => setKeptImages((prev) => prev.filter((_, j) => j !== i))}
                      className="p-1.5 rounded bg-[#FEF2F2] text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Pricing & Variants */}
      {activeTab === 'variants' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#525252]">
              Each pack size has its own price, MRP, SKU, stock, and optional image.
            </p>
            <button
              type="button"
              onClick={() =>
                setVariants((prev) => [
                  ...prev,
                  {
                    sku: '',
                    packSize: '',
                    unit: '',
                    price: '',
                    mrp: '',
                    stock: '10',
                    image: '',
                    isAvailable: true,
                    isDefault: prev.length === 0,
                  },
                ])
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#008749] text-white text-xs font-bold cursor-pointer"
            >
              <Plus size={14} /> Add Variant
            </button>
          </div>

          <div className="space-y-3">
            {variants.map((v, idx) => {
              const disc =
                Number(v.mrp) > Number(v.price) && Number(v.price) > 0
                  ? Math.round(((Number(v.mrp) - Number(v.price)) / Number(v.mrp)) * 100)
                  : 0;
              return (
                <div
                  key={v.id ?? `new-${idx}`}
                  className={`rounded-xl border p-4 space-y-3 ${
                    v.isDefault ? 'border-[#008749] bg-[#EFFAF3]/40' : 'border-[#E8E8E8] bg-[#F7F8FA]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-[#161616] cursor-pointer">
                      <input
                        type="radio"
                        name="default-variant"
                        checked={v.isDefault}
                        onChange={() => setDefaultVariant(idx)}
                      />
                      Default Variant {v.isDefault ? '(shown on cards)' : ''}
                    </label>
                    <div className="flex items-center gap-3">
                      <span className="px-2 py-0.5 rounded bg-[#FFF3E6] text-[#C75000] text-[11px] font-bold tabular-nums">
                        {disc}% OFF
                      </span>
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#525252] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={v.isAvailable}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, isAvailable: e.target.checked } : row,
                              ),
                            )
                          }
                        />
                        Available
                      </label>
                      {variants.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setVariants((prev) => {
                              const next = prev.filter((_, i) => i !== idx);
                              if (!next.some((r) => r.isDefault) && next[0]) next[0].isDefault = true;
                              return next;
                            })
                          }
                          className="p-1.5 rounded bg-[#FEF2F2] text-[#DC2626] cursor-pointer"
                          aria-label="Remove variant"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                    <label className="text-[11px] font-semibold text-[#525252] flex flex-col gap-1">
                      Pack Size *
                      <input
                        type="text"
                        placeholder="500 ml"
                        value={v.packSize}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, packSize: e.target.value } : row)),
                          )
                        }
                        className="admin-input"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-[#525252] flex flex-col gap-1">
                      Unit
                      <input
                        type="text"
                        placeholder="ml / kg / pcs"
                        value={v.unit}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, unit: e.target.value } : row)),
                          )
                        }
                        className="admin-input"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-[#525252] flex flex-col gap-1">
                      SKU
                      <input
                        type="text"
                        placeholder="SWP-500ML"
                        value={v.sku}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, sku: e.target.value } : row)),
                          )
                        }
                        className="admin-input"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-[#525252] flex flex-col gap-1">
                      MRP (₹) *
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={v.mrp}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, mrp: e.target.value } : row)),
                          )
                        }
                        className="admin-input tabular-nums"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-[#525252] flex flex-col gap-1">
                      Selling Price (₹) *
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={v.price}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, price: e.target.value } : row)),
                          )
                        }
                        className="admin-input tabular-nums"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-[#525252] flex flex-col gap-1">
                      Stock *
                      <input
                        type="number"
                        min="0"
                        value={v.stock}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, stock: e.target.value } : row)),
                          )
                        }
                        className="admin-input tabular-nums"
                      />
                    </label>
                  </div>

                  {keptImages.length > 0 && (
                    <label className="text-[11px] font-semibold text-[#525252] flex flex-col gap-1 max-w-sm">
                      Variant Image (optional)
                      <select
                        value={v.image}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, image: e.target.value } : row)),
                          )
                        }
                        className="admin-input"
                      >
                        <option value="">Use primary product image</option>
                        {keptImages.map((img, imgIdx) => (
                          <option key={img + imgIdx} value={img}>
                            Image #{imgIdx + 1} ({img.split('/').pop()})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: Product Highlights */}
      {activeTab === 'highlights' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#525252]">
              The first 4 highlights display as compact icon cards on the product page.
            </p>
            <button
              type="button"
              onClick={() =>
                setHighlightItems((prev) => [
                  ...prev,
                  { icon: 'verified', label: '', value: '', sortOrder: prev.length },
                ])
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#008749] text-white text-xs font-bold cursor-pointer"
            >
              <Plus size={14} /> Add Highlight
            </button>
          </div>
          {highlightItems.length === 0 ? (
            <p className="text-xs text-[#737373] p-6 rounded-xl border border-dashed border-[#E8E8E8] text-center">
              No highlights added yet (e.g. Brand — Amul, Shelf Life — 48 Hours).
            </p>
          ) : (
            <div className="space-y-2.5">
              {highlightItems.map((h, i) => (
                <div
                  key={i}
                  className="grid grid-cols-1 sm:grid-cols-[160px_1fr_1fr_auto] gap-2 items-center bg-[#F7F8FA] p-3 rounded-xl border border-[#E8E8E8]"
                >
                  <select
                    value={h.icon}
                    onChange={(e) =>
                      setHighlightItems((prev) =>
                        prev.map((row, idx) => (idx === i ? { ...row, icon: e.target.value } : row)),
                      )
                    }
                    className="admin-input"
                  >
                    {HIGHLIGHT_ICONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Label (e.g. Storage)"
                    value={h.label}
                    onChange={(e) =>
                      setHighlightItems((prev) =>
                        prev.map((row, idx) => (idx === i ? { ...row, label: e.target.value } : row)),
                      )
                    }
                    className="admin-input"
                  />
                  <input
                    type="text"
                    placeholder="Value (e.g. Keep Refrigerated)"
                    value={h.value}
                    onChange={(e) =>
                      setHighlightItems((prev) =>
                        prev.map((row, idx) => (idx === i ? { ...row, value: e.target.value } : row)),
                      )
                    }
                    className="admin-input"
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setHighlightItems((prev) => moveItem(prev, i, -1))}
                      className="p-2 rounded bg-white border border-[#E8E8E8] cursor-pointer"
                      aria-label="Move up"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setHighlightItems((prev) => moveItem(prev, i, 1))}
                      className="p-2 rounded bg-white border border-[#E8E8E8] cursor-pointer"
                      aria-label="Move down"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setHighlightItems((prev) => prev.filter((_, idx) => idx !== i))}
                      className="p-2 rounded bg-[#FEF2F2] text-[#DC2626] cursor-pointer"
                      aria-label="Remove highlight"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: Product Specifications */}
      {activeTab === 'specs' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#525252]">
              The first 4 fields are visible by default; remaining fields expand inside{' '}
              <strong>&ldquo;View More Details&rdquo;</strong>.
            </p>
            <button
              type="button"
              onClick={() =>
                setSpecifications((prev) => [
                  ...prev,
                  { label: '', value: '', sortOrder: prev.length },
                ])
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#008749] text-white text-xs font-bold cursor-pointer"
            >
              <Plus size={14} /> Add Specification
            </button>
          </div>
          {specifications.length === 0 ? (
            <p className="text-xs text-[#737373] p-6 rounded-xl border border-dashed border-[#E8E8E8] text-center">
              Add any custom label/value fields (Ingredients, FSSAI, Manufacturer, Country of Origin, etc.).
            </p>
          ) : (
            <div className="space-y-2.5">
              {specifications.map((s, i) => (
                <div
                  key={i}
                  className="grid grid-cols-1 sm:grid-cols-[auto_1fr_2fr_auto] gap-2 items-center bg-[#F7F8FA] p-3 rounded-xl border border-[#E8E8E8]"
                >
                  <span
                    className={`text-[10px] font-bold px-2 py-1 rounded ${
                      i < 4 ? 'bg-[#EFFAF3] text-[#006B39]' : 'bg-white text-[#737373] border border-[#E8E8E8]'
                    }`}
                  >
                    {i < 4 ? 'Visible' : 'More'}
                  </span>
                  <input
                    type="text"
                    placeholder="Field name (e.g. Manufacturer)"
                    value={s.label}
                    onChange={(e) =>
                      setSpecifications((prev) =>
                        prev.map((row, idx) => (idx === i ? { ...row, label: e.target.value } : row)),
                      )
                    }
                    className="admin-input"
                  />
                  <input
                    type="text"
                    placeholder="Field value"
                    value={s.value}
                    onChange={(e) =>
                      setSpecifications((prev) =>
                        prev.map((row, idx) => (idx === i ? { ...row, value: e.target.value } : row)),
                      )
                    }
                    className="admin-input"
                  />
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setSpecifications((prev) => moveItem(prev, i, -1))}
                      className="p-2 rounded bg-white border border-[#E8E8E8] cursor-pointer"
                      aria-label="Move up"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpecifications((prev) => moveItem(prev, i, 1))}
                      className="p-2 rounded bg-white border border-[#E8E8E8] cursor-pointer"
                      aria-label="Move down"
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpecifications((prev) => prev.filter((_, idx) => idx !== i))}
                      className="p-2 rounded bg-[#FEF2F2] text-[#DC2626] cursor-pointer"
                      aria-label="Delete specification"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: Offers */}
      {activeTab === 'offers' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) handleAttachCoupon(e.target.value);
                  e.target.value = '';
                }}
                className="admin-input max-w-xs"
              >
                <option value="">+ Attach existing coupon...</option>
                {coupons.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.discountType === 'PERCENTAGE' ? `${c.discountValue}%` : `₹${c.discountValue}`} OFF
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() =>
                setProductOffers((prev) => [
                  ...prev,
                  {
                    title: '',
                    description: '',
                    couponCode: '',
                    discountType: 'FIXED',
                    discountValue: null,
                    minOrderValue: null,
                    startsAt: null,
                    endsAt: null,
                    isActive: true,
                    sortOrder: prev.length,
                  },
                ])
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#008749] text-white text-xs font-bold cursor-pointer"
            >
              <Plus size={14} /> Add Product Offer
            </button>
          </div>

          {productOffers.length === 0 ? (
            <p className="text-xs text-[#737373] p-6 rounded-xl border border-dashed border-[#E8E8E8] text-center">
              No product offers configured. Attach a coupon or add a custom offer.
            </p>
          ) : (
            <div className="space-y-3">
              {productOffers.map((offer, i) => (
                <div
                  key={i}
                  className="bg-[#F7F8FA] p-4 rounded-xl border border-[#E8E8E8] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#525252] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={offer.isActive}
                        onChange={(e) =>
                          setProductOffers((prev) =>
                            prev.map((row, idx) =>
                              idx === i ? { ...row, isActive: e.target.checked } : row,
                            ),
                          )
                        }
                      />
                      Active Offer
                    </label>
                    <button
                      type="button"
                      onClick={() => setProductOffers((prev) => prev.filter((_, idx) => idx !== i))}
                      className="p-1.5 rounded bg-[#FEF2F2] text-[#DC2626] cursor-pointer"
                      aria-label="Remove offer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input
                      type="text"
                      placeholder="Offer Title *"
                      value={offer.title}
                      onChange={(e) =>
                        setProductOffers((prev) =>
                          prev.map((row, idx) => (idx === i ? { ...row, title: e.target.value } : row)),
                        )
                      }
                      className="admin-input md:col-span-2"
                    />
                    <input
                      type="text"
                      placeholder="Coupon Code (optional)"
                      value={offer.couponCode ?? ''}
                      onChange={(e) =>
                        setProductOffers((prev) =>
                          prev.map((row, idx) =>
                            idx === i ? { ...row, couponCode: e.target.value.toUpperCase() } : row,
                          ),
                        )
                      }
                      className="admin-input"
                    />
                    <input
                      type="text"
                      placeholder="Description"
                      value={offer.description ?? ''}
                      onChange={(e) =>
                        setProductOffers((prev) =>
                          prev.map((row, idx) =>
                            idx === i ? { ...row, description: e.target.value } : row,
                          ),
                        )
                      }
                      className="admin-input md:col-span-3"
                    />
                    <label className="text-[11px] font-semibold text-[#525252] flex flex-col gap-1">
                      Min Order (₹)
                      <input
                        type="number"
                        min="0"
                        value={offer.minOrderValue ?? ''}
                        onChange={(e) =>
                          setProductOffers((prev) =>
                            prev.map((row, idx) =>
                              idx === i
                                ? { ...row, minOrderValue: e.target.value ? Number(e.target.value) : null }
                                : row,
                            ),
                          )
                        }
                        className="admin-input"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-[#525252] flex flex-col gap-1">
                      Valid From
                      <input
                        type="date"
                        value={offer.startsAt ? offer.startsAt.slice(0, 10) : ''}
                        onChange={(e) =>
                          setProductOffers((prev) =>
                            prev.map((row, idx) =>
                              idx === i ? { ...row, startsAt: e.target.value || null } : row,
                            ),
                          )
                        }
                        className="admin-input"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-[#525252] flex flex-col gap-1">
                      Valid Until
                      <input
                        type="date"
                        value={offer.endsAt ? offer.endsAt.slice(0, 10) : ''}
                        onChange={(e) =>
                          setProductOffers((prev) =>
                            prev.map((row, idx) =>
                              idx === i ? { ...row, endsAt: e.target.value || null } : row,
                            ),
                          )
                        }
                        className="admin-input"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 7: Related Products */}
      {activeTab === 'related' && (
        <div className="space-y-4">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#161616] bg-[#EFFAF3] px-3.5 py-2.5 rounded-xl border border-[#008749]/30 cursor-pointer">
            <input
              type="checkbox"
              checked={autoRecommendations}
              onChange={(e) => setAutoRecommendations(e.target.checked)}
            />
            Enable automatic fallback recommendations from same subcategory / category
          </label>

          <div className="space-y-2">
            <p className="text-xs font-bold text-[#161616]">
              Selected Frequently Bought Together ({relatedIds.length})
            </p>
            {relatedIds.length === 0 ? (
              <p className="text-xs text-[#737373] p-4 rounded-xl border border-dashed border-[#E8E8E8]">
                No manual products selected. Automatic recommendations will fill this section.
              </p>
            ) : (
              <div className="space-y-2">
                {relatedIds.map((rid, i) => {
                  const p = allProducts.find((item) => item.id === rid);
                  return (
                    <div
                      key={rid}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-[#E8E8E8] bg-[#F7F8FA]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={getMediaUrl(p?.images[0]) || '/placeholder-product.svg'}
                          alt=""
                          className="w-10 h-10 rounded-lg object-cover bg-white"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#161616] truncate">
                            {p?.name ?? rid}
                          </p>
                          <p className="text-[11px] text-[#737373]">₹{p?.price ?? '—'}</p>
                        </div>
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => setRelatedIds((prev) => moveItem(prev, i, -1))}
                          className="p-1.5 rounded bg-white border border-[#E8E8E8] cursor-pointer"
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRelatedIds((prev) => moveItem(prev, i, 1))}
                          className="p-1.5 rounded bg-white border border-[#E8E8E8] cursor-pointer"
                        >
                          <ArrowDown size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRelatedIds((prev) => prev.filter((id) => id !== rid))}
                          className="p-1.5 rounded bg-[#FEF2F2] text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-2 pt-2 border-t border-[#E8E8E8]">
            <div className="relative max-w-sm">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#737373]" />
              <input
                type="text"
                value={relatedSearch}
                onChange={(e) => setRelatedSearch(e.target.value)}
                placeholder="Search products to recommend..."
                className="admin-input pl-9"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {searchableProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setRelatedIds((prev) => [...prev, p.id])}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-[#E8E8E8] bg-white hover:border-[#008749] text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <img
                      src={getMediaUrl(p.images[0]) || '/placeholder-product.svg'}
                      alt=""
                      className="w-9 h-9 rounded-lg object-cover bg-[#F7F8FA]"
                    />
                    <span className="text-xs font-semibold text-[#161616] truncate">{p.name}</span>
                  </div>
                  <span className="text-[11px] font-bold text-[#008749] shrink-0">+ Add</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: Publishing */}
      {activeTab === 'publish' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center gap-2.5 text-xs font-semibold text-[#161616] bg-[#F7F8FA] p-3.5 rounded-xl border border-[#E8E8E8] cursor-pointer">
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
              Active (visible in store when published)
            </label>
            <label className="flex items-center gap-2.5 text-xs font-semibold text-[#161616] bg-[#F7F8FA] p-3.5 rounded-xl border border-[#E8E8E8] cursor-pointer">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
              />
              Mark as Featured Product
            </label>
            <label className="flex items-center gap-2.5 text-xs font-semibold text-[#161616] bg-[#F7F8FA] p-3.5 rounded-xl border border-[#E8E8E8] cursor-pointer">
              <input
                type="checkbox"
                checked={isHomePage}
                onChange={(e) => setIsHomePage(e.target.checked)}
              />
              Display on Homepage
            </label>
            <label className="flex items-center gap-2.5 text-xs font-semibold text-[#161616] bg-[#F7F8FA] p-3.5 rounded-xl border border-[#E8E8E8] cursor-pointer">
              <input
                type="checkbox"
                checked={easyRefunds}
                onChange={(e) => setEasyRefunds(e.target.checked)}
              />
              Eligible for Easy Returns / Refunds
            </label>
          </div>
          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5 max-w-xs">
            Display Order (lower shows first)
            <input
              type="number"
              value={displayOrder}
              onChange={(e) => setDisplayOrder(e.target.value)}
              className="admin-input tabular-nums"
            />
          </label>
          {editing && (
            <Link
              href={`/product/${editing.id}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#008749] text-[#006B39] text-xs font-bold hover:bg-[#EFFAF3]"
            >
              <ExternalLink size={14} /> Preview Product Page
            </Link>
          )}
        </div>
      )}

      {/* Footer Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E8E8E8]">
        <button type="button" onClick={onCancel} className="admin-btn-secondary">
          Cancel
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitWithStatus('DRAFT')}
            className="px-4 py-2.5 rounded-xl border border-[#E8E8E8] bg-white hover:bg-[#F7F8FA] text-xs font-bold text-[#161616] cursor-pointer"
          >
            Save Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void submitWithStatus('PUBLISHED')}
            className="admin-btn-primary inline-flex items-center gap-1.5"
          >
            <Star size={14} />
            {saving ? 'Saving...' : status === 'PUBLISHED' ? 'Save & Publish' : 'Publish Product'}
          </button>
        </div>
      </div>
    </div>
  );
}
