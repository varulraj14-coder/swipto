'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Archive, ArrowDown, ArrowUp, Plus, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import type { CategoryDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminApi, getMediaUrl } from '@/lib/api';

function toSlug(v: string) {
  return v.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function SubcategoriesInner() {
  const sp = useSearchParams();
  const [parents, setParents] = useState<CategoryDto[]>([]);
  const [subs, setSubs] = useState<CategoryDto[]>([]);
  const [parentFilter, setParentFilter] = useState(sp.get('parentId') || '');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<CategoryDto | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState({
    parentCategoryId: '',
    name: '',
    slug: '',
    description: '',
    sortOrder: '0',
    isActive: true,
    showInNavigation: true,
    seoTitle: '',
    seoDescription: '',
  });

  const load = useCallback(async () => {
    try {
      const [pRes, sRes] = await Promise.all([
        adminApi.get<{ success: true; categories: CategoryDto[] }>('/categories/admin?parentId=root'),
        adminApi.get<{ success: true; categories: CategoryDto[] }>(
          `/categories/admin?parentId=${parentFilter || 'sub'}${search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ''}`,
        ),
      ]);
      setParents(pRes.categories);
      setSubs(sRes.categories);
    } catch {
      toast.error('Failed to load subcategories');
    }
  }, [parentFilter, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const openForm = (sub: CategoryDto | null) => {
    setEditing(sub);
    setFile(null);
    setShowForm(true);
    if (sub) {
      setForm({
        parentCategoryId: sub.parentCategoryId || '',
        name: sub.name,
        slug: sub.slug,
        description: sub.description || '',
        sortOrder: String(sub.sortOrder),
        isActive: sub.isActive,
        showInNavigation: sub.showInNavigation ?? true,
        seoTitle: sub.seoTitle || '',
        seoDescription: sub.seoDescription || '',
      });
    } else {
      setForm({
        parentCategoryId: parentFilter || parents[0]?.id || '',
        name: '',
        slug: '',
        description: '',
        sortOrder: String(subs.length),
        isActive: true,
        showInNavigation: true,
        seoTitle: '',
        seoDescription: '',
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.parentCategoryId) return toast.error('Select a parent category');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, String(v)));
      if (file) fd.append('image', file);
      if (editing) await adminApi.patch(`/categories/${editing.id}`, fd);
      else await adminApi.post('/categories', fd);
      toast.success(editing ? 'Subcategory updated' : 'Subcategory created');
      setShowForm(false);
      setEditing(null);
      void load();
    } catch (err) {
      toast.error((err as Error).message || 'Save failed');
    }
  };

  const move = async (idx: number, dir: -1 | 1) => {
    const next = [...subs];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setSubs(next);
    try {
      await adminApi.patch('/categories/reorder', { orderedIds: next.map((c) => c.id) });
      toast.success('Order updated');
    } catch {
      toast.error('Reorder failed');
    }
  };

  const archive = async (sub: CategoryDto) => {
    try {
      await adminApi.post(`/categories/${sub.id}/archive`, { archived: !sub.isArchived });
      toast.success(sub.isArchived ? 'Restored' : 'Archived');
      void load();
    } catch {
      toast.error('Failed');
    }
  };

  return (
    <AdminShell>
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616] tracking-tight">
            Subcategories ({subs.length})
          </h2>
          <p className="text-xs sm:text-sm text-[#525252] mt-0.5">
            Changes immediately appear in the sticky category sidebar on the storefront.
          </p>
        </div>
        <button type="button" onClick={() => openForm(null)} className="admin-btn-primary">
          <Plus size={16} /> Add Subcategory
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="admin-card p-6 mb-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          <h3 className="md:col-span-3 font-extrabold text-base text-[#161616]">
            {editing ? `Edit · ${editing.name}` : 'Add Subcategory'}
          </h3>
          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
            Parent Category *
            <select
              required
              className="admin-input"
              value={form.parentCategoryId}
              onChange={(e) => setForm({ ...form, parentCategoryId: e.target.value })}
            >
              <option value="">Select parent</option>
              {parents.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
            Subcategory Name *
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
            <input className="admin-input" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          </label>
          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1 md:col-span-2">
            Description
            <input className="admin-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1">
            Display Order
            <input type="number" className="admin-input tabular-nums" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} />
          </label>
          <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1 md:col-span-2">
            Circular Thumbnail Image
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="admin-input text-xs py-2"
            />
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold self-end pb-2 cursor-pointer">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="accent-[#008749]" />
            Active
          </label>
          <div className="md:col-span-3 flex justify-end gap-2 pt-2 border-t border-[#E8E8E8]">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-xl border border-[#E8E8E8] text-xs font-bold cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="admin-btn-primary">
              {editing ? 'Save Changes' : 'Create Subcategory'}
            </button>
          </div>
        </form>
      )}

      <div className="admin-card p-4 mb-4 flex flex-wrap gap-3 items-center">
        <select
          className="admin-input !w-auto min-w-[200px] bg-white text-xs font-semibold"
          value={parentFilter}
          onChange={(e) => setParentFilter(e.target.value)}
        >
          <option value="">All Parent Categories</option>
          {parents.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#737373]" />
          <input className="admin-input pl-10" placeholder="Search subcategories..." value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      <div className="admin-card overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead className="bg-[#F7F8FA] border-b border-[#E8E8E8] text-[11px] font-bold uppercase tracking-wider text-[#525252]">
            <tr>
              <th className="p-4">Subcategory</th>
              <th className="p-4">Parent Category</th>
              <th className="p-4">Products</th>
              <th className="p-4">Status</th>
              <th className="p-4">Order</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E8E8]">
            {subs.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-10 text-center text-[#737373]">
                  No subcategories yet. Click &ldquo;Add Subcategory&rdquo; to create one.
                </td>
              </tr>
            ) : (
              subs.map((sub, idx) => (
                <tr key={sub.id} className="hover:bg-[#F7F8FA]/70">
                  <td className="p-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full overflow-hidden border border-[#E8E8E8] bg-[#EFFAF3] shrink-0 flex items-center justify-center font-bold text-[#006B39]">
                      {sub.image ? (
                        <img src={getMediaUrl(sub.image)} alt="" className="w-full h-full object-cover" />
                      ) : (
                        sub.name.charAt(0)
                      )}
                    </div>
                    <div>
                      <p className="font-bold text-[#161616]">{sub.name}</p>
                      <p className="text-xs text-[#737373]">/{sub.slug}</p>
                    </div>
                  </td>
                  <td className="p-4 text-[#525252]">{sub.parentCategoryName || '—'}</td>
                  <td className="p-4 tabular-nums font-semibold">{sub.productCount ?? 0}</td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${sub.isArchived ? 'bg-[#F3F5F7] text-[#737373]' : sub.isActive ? 'bg-[#EFFAF3] text-[#006B39]' : 'bg-[#FFF3E6] text-[#C75000]'}`}>
                      {sub.isArchived ? 'Archived' : sub.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="p-4 whitespace-nowrap">
                    <button type="button" onClick={() => void move(idx, -1)} className="p-1.5 rounded border border-[#E8E8E8] hover:bg-[#EFFAF3] mr-1 cursor-pointer"><ArrowUp size={12} /></button>
                    <button type="button" onClick={() => void move(idx, 1)} className="p-1.5 rounded border border-[#E8E8E8] hover:bg-[#EFFAF3] cursor-pointer"><ArrowDown size={12} /></button>
                  </td>
                  <td className="p-4 text-right whitespace-nowrap space-x-1.5">
                    <button type="button" onClick={() => openForm(sub)} className="px-3 py-1.5 rounded-lg bg-[#EFFAF3] text-[#006B39] border border-[#CFEBD9] font-bold text-xs cursor-pointer">
                      Edit
                    </button>
                    <button type="button" onClick={() => void archive(sub)} className="p-1.5 rounded-lg border border-[#E8E8E8] text-[#737373] hover:text-[#DC2626] cursor-pointer" title="Archive">
                      <Archive size={14} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}

export default function AdminSubcategoriesPage() {
  return (
    <Suspense fallback={null}>
      <SubcategoriesInner />
    </Suspense>
  );
}
