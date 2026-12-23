'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  ExternalLink,
  FolderTree,
  Plus,
  Search,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type { CategoryDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminApi, getMediaUrl } from '@/lib/api';

function toSlug(v: string) {
  return v.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

const EMPTY_FORM = {
  name: '',
  slug: '',
  icon: '',
  description: '',
  backgroundColor: '#EFFAF3',
  sortOrder: '0',
  parentCategoryId: '',
  seoTitle: '',
  seoDescription: '',
  isActive: true,
  showOnHomepage: true,
  showInNavigation: true,
};

export default function AdminCategoriesPage() {
  const [allCategories, setAllCategories] = useState<CategoryDto[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<CategoryDto | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [file, setFile] = useState<File | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        ...(status !== 'all' ? { status } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      const [filtered, allRes] = await Promise.all([
        adminApi.get<{ success: true; categories: CategoryDto[] }>(
          `/categories/admin?parentId=root${qs.toString() ? `&${qs}` : ''}`,
        ),
        adminApi.get<{ success: true; categories: CategoryDto[] }>('/categories/admin'),
      ]);
      setAllCategories(allRes.categories);
      setVisibleCats(filtered.categories);
    } catch {
      toast.error('Failed to load categories');
    }
  }, [search, status]);

  const [visibleCats, setVisibleCats] = useState<CategoryDto[]>([]);

  useEffect(() => {
    void load();
  }, [load]);

  const parentsAll = allCategories.filter((c) => !c.parentCategoryId);
  const subsAll = allCategories.filter((c) => c.parentCategoryId);
  const activeCount = parentsAll.filter((c) => c.isActive && !c.isArchived).length;
  const inactiveCount = parentsAll.filter((c) => !c.isActive && !c.isArchived).length;

  const openForm = (cat: CategoryDto | null) => {
    setEditing(cat);
    setFile(null);
    setShowForm(true);
    if (cat) {
      setForm({
        name: cat.name,
        slug: cat.slug,
        icon: cat.icon || '',
        description: cat.description || '',
        backgroundColor: cat.backgroundColor || '#EFFAF3',
        sortOrder: String(cat.sortOrder),
        parentCategoryId: cat.parentCategoryId || '',
        seoTitle: cat.seoTitle || '',
        seoDescription: cat.seoDescription || '',
        isActive: cat.isActive,
        showOnHomepage: cat.showOnHomepage ?? true,
        showInNavigation: cat.showInNavigation ?? true,
      });
    } else {
      setForm({ ...EMPTY_FORM, sortOrder: String(parentsAll.length) });
    }
    window.scrollTo(0, 0);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('name', form.name);
      fd.append('slug', form.slug || toSlug(form.name));
      fd.append('icon', form.icon);
      fd.append('description', form.description);
      fd.append('backgroundColor', form.backgroundColor);
      fd.append('sortOrder', form.sortOrder);
      fd.append('parentCategoryId', form.parentCategoryId);
      fd.append('seoTitle', form.seoTitle);
      fd.append('seoDescription', form.seoDescription);
      fd.append('isActive', String(form.isActive));
      fd.append('showOnHomepage', String(form.showOnHomepage));
      fd.append('showInNavigation', String(form.showInNavigation));
      if (file) fd.append('image', file);

      if (editing) await adminApi.patch(`/categories/${editing.id}`, fd);
      else await adminApi.post('/categories', fd);

      toast.success(editing ? 'Category updated' : 'Category created');
      setShowForm(false);
      setEditing(null);
      void load();
    } catch (err) {
      toast.error((err as Error).message || 'Save failed');
    }
  };

  const move = async (idx: number, dir: -1 | 1) => {
    const next = [...visibleCats];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setVisibleCats(next);
    try {
      await adminApi.patch('/categories/reorder', { orderedIds: next.map((c) => c.id) });
      toast.success('Order updated');
    } catch {
      toast.error('Reorder failed');
    }
  };

  const toggleArchive = async (cat: CategoryDto) => {
    const nextArchived = !cat.isArchived;
    try {
      await adminApi.post(`/categories/${cat.id}/archive`, { archived: nextArchived });
      toast.success(nextArchived ? 'Category archived' : 'Category restored');
      void load();
    } catch {
      toast.error('Action failed');
    }
  };

  return (
    <AdminShell>
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616] tracking-tight">
            Categories
          </h2>
          <p className="text-xs sm:text-sm text-[#525252] mt-0.5">
            Manage parent categories, circular images, SEO metadata, homepage and navigation visibility.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/subcategories" className="admin-btn-secondary">
            <FolderTree size={15} /> Subcategories
          </Link>
          <button type="button" onClick={() => openForm(null)} className="admin-btn-primary">
            <Plus size={16} /> Add Category
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Total Categories', val: parentsAll.length, color: 'text-[#161616]' },
          { label: 'Active Categories', val: activeCount, color: 'text-[#008749]' },
          { label: 'Inactive Categories', val: inactiveCount, color: 'text-[#C75000]' },
          { label: 'Total Subcategories', val: subsAll.length, color: 'text-[#006B39]' },
        ].map((k) => (
          <div key={k.label} className="admin-card p-4">
            <p className="text-xs font-semibold text-[#525252]">{k.label}</p>
            <p className={`text-2xl font-extrabold mt-1 tabular-nums ${k.color}`}>{k.val}</p>
          </div>
        ))}
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="admin-card p-6 mb-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E8E8E8]">
            <h3 className="font-extrabold text-base text-[#161616]">
              {editing ? `Edit · ${editing.name}` : 'Add Category'}
            </h3>
            {editing && (
              <Link href={`/category/${editing.slug}`} target="_blank" className="text-xs font-bold text-[#008749] hover:underline flex items-center gap-1">
                Preview <ExternalLink size={12} />
              </Link>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Category Name *
              <input
                required
                className="admin-input"
                value={form.name}
                onChange={(e) =>
                  setForm({
                    ...form,
                    name: e.target.value,
                    ...(editing ? {} : { slug: toSlug(e.target.value) }),
                  })
                }
              />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Slug
              <input
                className="admin-input"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
              />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Emoji Icon (fallback)
              <input
                className="admin-input"
                placeholder="🛒"
                value={form.icon}
                onChange={(e) => setForm({ ...form, icon: e.target.value })}
              />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1 md:col-span-2">
              Description
              <input
                className="admin-input"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Display Order
              <input
                type="number"
                className="admin-input tabular-nums"
                value={form.sortOrder}
                onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
              />
            </label>
            {editing && (
              <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1 md:col-span-3 bg-[#FFFBE6] border border-[#F5E066] rounded-xl p-3">
                Convert to Subcategory (Optional — assign a parent category; preserves ID, image, products & orders)
                <select
                  className="admin-input bg-white mt-1"
                  value={form.parentCategoryId}
                  onChange={(e) => setForm({ ...form, parentCategoryId: e.target.value })}
                >
                  <option value="">Keep as Main Category (no parent)</option>
                  {parentsAll
                    .filter((p) => p.id !== editing.id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        Move under: {p.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              Background Colour
              <input
                type="color"
                className="h-10 w-full rounded-xl border border-[#E8E8E8]"
                value={form.backgroundColor}
                onChange={(e) => setForm({ ...form, backgroundColor: e.target.value })}
              />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1 md:col-span-2">
              Category Image (JPG/PNG/WEBP)
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="admin-input text-xs py-2"
              />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
              SEO Title
              <input className="admin-input" value={form.seoTitle} onChange={(e) => setForm({ ...form, seoTitle: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1 md:col-span-2">
              SEO Description
              <input className="admin-input" value={form.seoDescription} onChange={(e) => setForm({ ...form, seoDescription: e.target.value })} />
            </label>
          </div>
          <div className="flex flex-wrap gap-3 pt-2 border-t border-[#E8E8E8]">
            <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="accent-[#008749]" />
              Active
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
              <input type="checkbox" checked={form.showOnHomepage} onChange={(e) => setForm({ ...form, showOnHomepage: e.target.checked })} className="accent-[#008749]" />
              Show on Homepage
            </label>
            <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
              <input type="checkbox" checked={form.showInNavigation} onChange={(e) => setForm({ ...form, showInNavigation: e.target.checked })} className="accent-[#008749]" />
              Show in Category Switcher
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-xl border border-[#E8E8E8] text-xs font-bold cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="admin-btn-primary">
              {editing ? 'Save Changes' : 'Create Category'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="admin-card p-4 mb-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#737373]" />
          <input
            className="admin-input pl-10"
            placeholder="Search categories..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="admin-input !w-auto bg-white text-xs font-semibold"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {/* Category Table */}
      <div className="admin-card overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead className="bg-[#F7F8FA] border-b border-[#E8E8E8] text-[11px] font-bold uppercase tracking-wider text-[#525252]">
            <tr>
              <th className="p-4">Category</th>
              <th className="p-4">Subcats</th>
              <th className="p-4">Products</th>
              <th className="p-4">Visibility</th>
              <th className="p-4">Status</th>
              <th className="p-4">Order</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E8E8]">
            {visibleCats.map((cat, idx) => (
              <tr key={cat.id} className="hover:bg-[#F7F8FA]/70">
                <td className="p-4 flex items-center gap-3">
                  <div
                    style={{ backgroundColor: cat.backgroundColor || '#EFFAF3' }}
                    className="w-11 h-11 rounded-full overflow-hidden flex items-center justify-center shrink-0 text-lg border border-[#E8E8E8]"
                  >
                    {cat.image && !brokenImages[cat.id] ? (
                      <img
                        src={getMediaUrl(cat.image)}
                        alt={cat.name}
                        onError={() => setBrokenImages((p) => ({ ...p, [cat.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      cat.icon || cat.name.charAt(0)
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-[#161616] truncate">{cat.name}</p>
                    <p className="text-xs text-[#737373] truncate">/{cat.slug}</p>
                  </div>
                </td>
                <td className="p-4 tabular-nums font-semibold">{cat.subCategoryCount ?? 0}</td>
                <td className="p-4 tabular-nums font-semibold">{cat.productCount ?? 0}</td>
                <td className="p-4 text-[11px] font-bold space-x-1.5 whitespace-nowrap">
                  {cat.showOnHomepage && <span className="admin-pill">Home</span>}
                  {cat.showInNavigation && <span className="admin-pill">Nav</span>}
                </td>
                <td className="p-4">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      cat.isArchived
                        ? 'bg-[#F3F5F7] text-[#737373]'
                        : cat.isActive
                          ? 'bg-[#EFFAF3] text-[#006B39]'
                          : 'bg-[#FFF3E6] text-[#C75000]'
                    }`}
                  >
                    {cat.isArchived ? 'Archived' : cat.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="p-4 whitespace-nowrap">
                  <button type="button" onClick={() => void move(idx, -1)} className="p-1.5 rounded border border-[#E8E8E8] hover:bg-[#EFFAF3] mr-1 cursor-pointer"><ArrowUp size={12} /></button>
                  <button type="button" onClick={() => void move(idx, 1)} className="p-1.5 rounded border border-[#E8E8E8] hover:bg-[#EFFAF3] cursor-pointer"><ArrowDown size={12} /></button>
                </td>
                <td className="p-4">
                  <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                    <Link href={`/admin/subcategories?parentId=${cat.id}`} className="px-2.5 py-1.5 rounded-lg border border-[#E8E8E8] text-xs font-bold hover:border-[#008749]">
                      Subcats
                    </Link>
                    <button type="button" onClick={() => openForm(cat)} className="px-3 py-1.5 rounded-lg bg-[#EFFAF3] text-[#006B39] border border-[#CFEBD9] font-bold text-xs cursor-pointer">
                      Edit
                    </button>
                    <Link href={`/category/${cat.slug}`} target="_blank" className="p-1.5 rounded-lg border border-[#E8E8E8] hover:border-[#008749]" title="Preview category page">
                      <ExternalLink size={14} />
                    </Link>
                    <button type="button" onClick={() => void toggleArchive(cat)} className="p-1.5 rounded-lg border border-[#E8E8E8] text-[#737373] hover:text-[#DC2626] cursor-pointer" title={cat.isArchived ? 'Restore' : 'Archive'}>
                      <Archive size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
