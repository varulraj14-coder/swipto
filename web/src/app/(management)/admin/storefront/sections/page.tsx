'use client';

import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Plus, Search, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import type {
  AdminStorefrontOverviewDto,
  CmsSectionDto,
  ProductSelectionKind,
} from '@/shared/storefront-types';
import type { CategoryDto, ProductDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { StorefrontBar } from '@/components/admin/StorefrontBar';
import { adminApi, getMediaUrl } from '@/lib/api';

const SELECTION_TYPES: Array<[ProductSelectionKind, string]> = [
  ['MANUAL', 'Manual product selection'],
  ['CATEGORY', 'Category-based selection'],
  ['SUBCATEGORY', 'Subcategory-based selection'],
  ['BEST_SELLING', 'Best-selling products'],
  ['RECENT', 'Recently added products'],
  ['FEATURED', 'Featured products (isHomePage)'],
  ['DISCOUNTED', 'Discounted products'],
  ['UNDER_PRICE', 'Products under a specific price'],
  ['TOP_RATED', 'Highest-rated products'],
  ['BRAND', 'Brand-based products'],
];

export default function ProductSectionsPage() {
  const [sections, setSections] = useState<CmsSectionDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [editing, setEditing] = useState<Partial<CmsSectionDto> | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [hasChanges, setHasChanges] = useState(false);

  const load = async () => {
    try {
      const [ov, cRes, pRes] = await Promise.all([
        adminApi.get<{ success: true } & AdminStorefrontOverviewDto>('/admin/storefront'),
        adminApi.getCategories(),
        adminApi.getProducts({ limit: 100, includeInactive: 'true' }),
      ]);
      setSections(ov.draft.sections.filter((s) => s.type === 'PRODUCT_SECTION'));
      setCategories(cRes.categories || []);
      setProducts(pRes.products || []);
      setHasChanges(ov.settings.hasUnpublishedChanges);
    } catch {
      toast.error('Failed to load sections');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openNew = () => {
    setEditing({
      title: 'New Product Section',
      internalName: 'New Product Section',
      subtitle: '',
      type: 'PRODUCT_SECTION',
      selectionType: 'MANUAL',
      itemCount: 12,
      seeAllText: 'See All',
      seeAllLink: '/category/all',
      isVisible: true,
      productIds: [],
    });
  };

  const saveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing?.title?.trim()) return toast.error('Title is required');
    try {
      if (editing.id) {
        await adminApi.patch(`/admin/storefront/sections/${editing.id}`, editing);
        toast.success('Section updated in draft');
      } else {
        await adminApi.post('/admin/storefront/sections', editing);
        toast.success('Section added to draft');
      }
      setEditing(null);
      void load();
    } catch (err) {
      toast.error((err as Error).message || 'Save failed');
    }
  };

  const duplicate = async (s: CmsSectionDto) => {
    try {
      await adminApi.post('/admin/storefront/sections', {
        ...s,
        id: undefined,
        title: `${s.title} (Copy)`,
        internalName: `${s.internalName} Copy`,
      });
      toast.success('Section duplicated in draft');
      void load();
    } catch {
      toast.error('Duplicate failed');
    }
  };

  const remove = async (id: string) => {
    if (!confirm('Delete this section from draft?')) return;
    try {
      await adminApi.delete(`/admin/storefront/sections/${id}`);
      toast.success('Section deleted');
      void load();
    } catch (err) {
      toast.error((err as Error).message || 'Delete failed');
    }
  };

  const moveSelected = (idx: number, dir: -1 | 1) => {
    if (!editing?.productIds) return;
    const next = [...editing.productIds];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setEditing({ ...editing, productIds: next });
  };

  const prodMap = new Map(products.map((p) => [p.id, p]));
  const filteredPicker = products.filter(
    (p) =>
      !pickerQuery.trim() ||
      p.name.toLowerCase().includes(pickerQuery.toLowerCase()) ||
      (p.category?.name || '').toLowerCase().includes(pickerQuery.toLowerCase()),
  );

  return (
    <AdminShell>
      <StorefrontBar
        title="Product Sections"
        subtitle="Build dynamic carousels (manual picks, best sellers, categories, under-₹99, festival collections like Pongal Special Offers)."
        hasChanges={hasChanges}
        onPublished={() => setHasChanges(false)}
        extra={
          <button type="button" onClick={openNew} className="admin-btn-secondary">
            <Plus size={15} /> New Section
          </button>
        }
      />

      {editing && (
        <form onSubmit={saveSection} className="admin-card p-6 mb-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E8E8E8]">
            <h3 className="text-base font-extrabold text-[#161616]">
              {editing.id ? `Edit · ${editing.title}` : 'Create Product Section'}
            </h3>
            <button type="button" onClick={() => setEditing(null)} className="p-1.5 cursor-pointer">
              <X size={18} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Section Title *
              <input required className="admin-input" value={editing.title || ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Internal Name
              <input className="admin-input" value={editing.internalName || ''} onChange={(e) => setEditing({ ...editing, internalName: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Subtitle (optional)
              <input className="admin-input" value={editing.subtitle || ''} onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Product Selection Type
              <select
                className="admin-input"
                value={editing.selectionType || 'MANUAL'}
                onChange={(e) => setEditing({ ...editing, selectionType: e.target.value as ProductSelectionKind })}
              >
                {SELECTION_TYPES.map(([val, lbl]) => (
                  <option key={val} value={val}>
                    {lbl}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Product Count
              <input
                type="number"
                min={1}
                max={40}
                className="admin-input tabular-nums"
                value={editing.itemCount ?? 12}
                onChange={(e) => setEditing({ ...editing, itemCount: Number(e.target.value) })}
              />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              See All Text
              <input className="admin-input" value={editing.seeAllText || ''} onChange={(e) => setEditing({ ...editing, seeAllText: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              See All Link
              <input className="admin-input" value={editing.seeAllLink || ''} onChange={(e) => setEditing({ ...editing, seeAllLink: e.target.value })} />
            </label>

            {(editing.selectionType === 'CATEGORY' || editing.selectionType === 'SUBCATEGORY') && (
              <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
                Category
                <select className="admin-input" value={editing.categoryId || ''} onChange={(e) => setEditing({ ...editing, categoryId: e.target.value || null })}>
                  <option value="">Any category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {editing.selectionType === 'SUBCATEGORY' && (
              <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
                Subcategory Text
                <input className="admin-input" value={editing.subCategory || ''} onChange={(e) => setEditing({ ...editing, subCategory: e.target.value })} />
              </label>
            )}
            {editing.selectionType === 'BRAND' && (
              <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
                Brand Name
                <input className="admin-input" value={editing.brand || ''} onChange={(e) => setEditing({ ...editing, brand: e.target.value })} />
              </label>
            )}
            {editing.selectionType === 'UNDER_PRICE' && (
              <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
                Max Price (₹)
                <input
                  type="number"
                  className="admin-input tabular-nums"
                  value={Math.round((editing.maxPricePaise ?? 9900) / 100)}
                  onChange={(e) => setEditing({ ...editing, maxPricePaise: Number(e.target.value) * 100 })}
                />
              </label>
            )}

            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Start Schedule
              <input
                type="datetime-local"
                className="admin-input"
                value={editing.startsAt ? editing.startsAt.slice(0, 16) : ''}
                onChange={(e) => setEditing({ ...editing, startsAt: e.target.value ? new Date(e.target.value).toISOString() : null })}
              />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              End Schedule
              <input
                type="datetime-local"
                className="admin-input"
                value={editing.endsAt ? editing.endsAt.slice(0, 16) : ''}
                onChange={(e) => setEditing({ ...editing, endsAt: e.target.value ? new Date(e.target.value).toISOString() : null })}
              />
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold self-end pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.isVisible ?? true}
                onChange={(e) => setEditing({ ...editing, isVisible: e.target.checked })}
                className="accent-[#008749]"
              />
              Visible on homepage
            </label>
          </div>

          {editing.selectionType === 'MANUAL' && (
            <div className="pt-4 border-t border-[#E8E8E8] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-[#161616]">
                  Selected Products ({editing.productIds?.length || 0})
                </h4>
                <button type="button" onClick={() => setPickerOpen(true)} className="admin-btn-secondary">
                  <Plus size={14} /> Add / Manage Products
                </button>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {(editing.productIds || []).map((pid, idx) => {
                  const p = prodMap.get(pid);
                  if (!p) return null;
                  return (
                    <div key={pid} className="flex items-center gap-3 p-2.5 bg-[#F7F8FA] border border-[#E8E8E8] rounded-xl">
                      <img src={getMediaUrl(p.images[0]) || '/placeholder-product.svg'} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-[#161616] truncate">{p.name}</p>
                        <p className="text-[11px] text-[#737373]">₹{p.price} • Stock {p.stock}</p>
                      </div>
                      <button type="button" onClick={() => moveSelected(idx, -1)} className="p-1.5 rounded bg-white border border-[#E8E8E8] cursor-pointer"><ArrowUp size={12} /></button>
                      <button type="button" onClick={() => moveSelected(idx, 1)} className="p-1.5 rounded bg-white border border-[#E8E8E8] cursor-pointer"><ArrowDown size={12} /></button>
                      <button type="button" onClick={() => setEditing({ ...editing, productIds: (editing.productIds || []).filter((x) => x !== pid) })} className="p-1.5 rounded text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"><Trash2 size={13} /></button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E8E8E8]">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl border border-[#E8E8E8] text-xs font-bold cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="admin-btn-primary">
              Save Section to Draft
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {sections.map((s) => (
          <div key={s.id} className="admin-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-extrabold text-[#161616]">{s.title}</p>
              <div className="flex flex-wrap gap-2 mt-1">
                <span className="admin-pill">{s.selectionType}</span>
                <span className="text-xs text-[#737373] tabular-nums">
                  Up to {s.itemCount} items
                  {s.selectionType === 'MANUAL' ? ` (${s.productIds.length} selected)` : ''}
                </span>
                {!s.isVisible && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#DC2626]">
                    Hidden
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setEditing(s)} className="admin-btn-secondary !py-1.5 !min-h-0 text-xs">
                Edit
              </button>
              <button type="button" onClick={() => void duplicate(s)} className="p-2 rounded-lg border border-[#E8E8E8] hover:bg-[#EFFAF3] cursor-pointer" title="Duplicate">
                <Copy size={14} />
              </button>
              <button type="button" onClick={() => void remove(s.id)} className="p-2 rounded-lg border border-[#E8E8E8] text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer" title="Delete">
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Searchable Manual Product Picker Modal */}
      {pickerOpen && editing && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setPickerOpen(false)}>
          <div className="bg-white rounded-2xl border border-[#E8E8E8] w-full max-w-2xl max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 border-b border-[#E8E8E8] flex items-center justify-between">
              <h3 className="font-extrabold text-[#161616]">Select Products</h3>
              <button type="button" onClick={() => setPickerOpen(false)} className="p-1 cursor-pointer"><X size={18} /></button>
            </div>
            <div className="p-3 border-b border-[#E8E8E8] relative">
              <Search size={16} className="absolute left-6 top-1/2 -translate-y-1/2 text-[#737373]" />
              <input
                className="admin-input pl-9"
                placeholder="Search products by name or category..."
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
              />
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {filteredPicker.map((p) => {
                const selected = (editing.productIds || []).includes(p.id);
                return (
                  <label
                    key={p.id}
                    className={`flex items-center gap-3 p-2.5 rounded-xl border cursor-pointer ${
                      selected ? 'bg-[#EFFAF3] border-[#008749]' : 'border-[#E8E8E8] hover:bg-[#F7F8FA]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      className="accent-[#008749] w-4 h-4"
                      onChange={() => {
                        const curr = editing.productIds || [];
                        setEditing({
                          ...editing,
                          productIds: selected ? curr.filter((x) => x !== p.id) : [...curr, p.id],
                        });
                      }}
                    />
                    <img src={getMediaUrl(p.images[0]) || '/placeholder-product.svg'} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-[#161616] truncate">{p.name}</p>
                      <p className="text-xs text-[#737373]">{p.category?.name}</p>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <p className="text-sm font-extrabold text-[#161616]">₹{p.price}</p>
                      <p className="text-[11px] text-[#006B39]">Stock {p.stock}</p>
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="p-4 border-t border-[#E8E8E8] flex justify-end">
              <button type="button" onClick={() => setPickerOpen(false)} className="admin-btn-primary">
                Done ({editing.productIds?.length || 0} selected)
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
