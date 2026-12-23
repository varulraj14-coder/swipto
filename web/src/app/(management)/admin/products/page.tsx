'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, EyeOff, Plus, Star, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import type { CategoryDto, CouponDto, ProductDto, ReviewDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { ProductEditorForm } from '@/components/admin/ProductEditorForm';
import { adminApi, getMediaUrl } from '@/lib/api';

export default function AdminProductsPage() {
  const [section, setSection] = useState<'products' | 'reviews'>('products');
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [allSubCategories, setAllSubCategories] = useState<CategoryDto[]>([]);
  const [coupons, setCoupons] = useState<CouponDto[]>([]);
  const [reviews, setReviews] = useState<ReviewDto[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCategoryId, setBulkCategoryId] = useState('');
  const [bulkSubCategoryId, setBulkSubCategoryId] = useState('');
  const [bulkStock, setBulkStock] = useState('');
  const [showEditor, setShowEditor] = useState(false);
  const [editing, setEditing] = useState<ProductDto | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [filterCategoryId, setFilterCategoryId] = useState('');
  const [filterSubCategoryId, setFilterSubCategoryId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [imageFilter, setImageFilter] = useState<
    'all' | 'verified' | 'ai' | 'missing' | 'missing_info' | 'draft'
  >('all');

  const getImageKind = (p: ProductDto): 'verified' | 'ai' | 'missing' => {
    const first = p.images?.[0] || '';
    if (!first) return 'missing';
    if (first.startsWith('/images/products/')) return 'ai';
    return 'verified';
  };

  const hasMissingInfo = (p: ProductDto): boolean =>
    !p.brand || !p.description || !p.packSize || (p.highlights?.length ?? 0) === 0;

  const visibleProducts = products.filter((p) => {
    if (imageFilter === 'all') return true;
    if (imageFilter === 'verified') return getImageKind(p) === 'verified';
    if (imageFilter === 'ai') return getImageKind(p) === 'ai';
    if (imageFilter === 'missing') return getImageKind(p) === 'missing';
    if (imageFilter === 'missing_info') return hasMissingInfo(p);
    if (imageFilter === 'draft') return p.status === 'DRAFT' || !p.isActive;
    return true;
  });

  const loadData = async () => {
    try {
      const [pRes, cRes, coupRes] = await Promise.all([
        adminApi.getProducts({
          limit: 100,
          page,
          includeInactive: 'true',
          ...(filterCategoryId ? { category: filterCategoryId } : {}),
          ...(filterSubCategoryId ? { subCategoryId: filterSubCategoryId } : {}),
          ...(searchQuery.trim() ? { search: searchQuery.trim() } : {}),
        }),
        adminApi.get<{ success: true; categories: CategoryDto[] }>('/categories/admin'),
        adminApi.get<{ success: true; coupons: CouponDto[] }>('/coupons/admin').catch(() => ({ coupons: [] as CouponDto[] })),
      ]);
      setProducts(pRes.products);
      setPages(pRes.totalPages || 1);
      setCategories(cRes.categories.filter((c) => !c.parentCategoryId && !c.isArchived));
      setAllSubCategories(cRes.categories.filter((c) => Boolean(c.parentCategoryId) && !c.isArchived));
      setCoupons(coupRes.coupons ?? []);
    } catch {
      toast.error('Failed to load products');
    }
  };

  const loadReviews = async () => {
    try {
      const res = await adminApi.get<{ success: true; reviews: ReviewDto[] }>('/admin/reviews');
      setReviews(res.reviews ?? []);
    } catch {
      toast.error('Failed to load reviews');
    }
  };

  useEffect(() => {
    void loadData();
  }, [page, filterCategoryId, filterSubCategoryId, searchQuery]);

  useEffect(() => {
    if (section === 'reviews') void loadReviews();
  }, [section]);

  const openEditor = async (item: ProductDto | null) => {
    setEditorKey((k) => k + 1);
    if (item) {
      try {
        const detail = await adminApi.getProductById(item.id);
        setEditing(detail.product);
      } catch {
        setEditing(item);
      }
    } else {
      setEditing(null);
    }
    setShowEditor(true);
    window.scrollTo(0, 0);
  };

  const applyBulk = async (action: {
    categoryId?: string;
    subCategoryId?: string | null;
    stock?: number;
    isActive?: boolean;
  }) => {
    if (!selectedIds.length) return;
    try {
      await adminApi.patch('/products/bulk', { ids: selectedIds, ...action });
      toast.success(`Updated ${selectedIds.length} products`);
      setSelectedIds([]);
      setBulkStock('');
      void loadData();
    } catch (err) {
      toast.error((err as Error).message || 'Bulk update failed');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Remove this product?')) return;
    try {
      if (editing?.id === id) setShowEditor(false);
      await adminApi.delete(`/products/${id}`);
      toast.success('Product removed');
      void loadData();
    } catch (err) {
      toast.error((err as Error).message || 'Delete failed');
    }
  };

  const handleModerateReview = async (id: string, isApproved: boolean) => {
    try {
      await adminApi.patch(`/admin/reviews/${id}`, { isApproved });
      toast.success(isApproved ? 'Review approved' : 'Review hidden');
      void loadReviews();
    } catch {
      toast.error('Failed to update review');
    }
  };

  const handleDeleteReview = async (id: string) => {
    if (!confirm('Delete this review permanently?')) return;
    try {
      await adminApi.delete(`/admin/reviews/${id}`);
      toast.success('Review deleted');
      void loadReviews();
    } catch {
      toast.error('Failed to delete review');
    }
  };

  return (
    <AdminShell>
      <div className="flex flex-wrap justify-between items-center gap-3 mb-5">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616] tracking-tight tabular-nums">
            Products ({products.length})
          </h2>
          <p className="text-xs sm:text-sm text-[#525252] mt-0.5">
            8-tab editor with multi-variant pack sizes, gallery ordering, highlights, specs, offers, and reviews.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-[#E8E8E8] bg-white p-1">
            <button
              type="button"
              onClick={() => setSection('products')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                section === 'products' ? 'bg-[#EFFAF3] text-[#006B39]' : 'text-[#525252]'
              }`}
            >
              Products
            </button>
            <button
              type="button"
              onClick={() => setSection('reviews')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                section === 'reviews' ? 'bg-[#EFFAF3] text-[#006B39]' : 'text-[#525252]'
              }`}
            >
              Review Moderation
            </button>
          </div>
          {section === 'products' && (
            <button type="button" onClick={() => void openEditor(null)} className="admin-btn-primary">
              <Plus size={16} /> Add Product
            </button>
          )}
        </div>
      </div>

      {section === 'reviews' ? (
        <div className="admin-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E8E8E8] bg-[#F7F8FA] text-left text-[11px] font-bold uppercase tracking-wider text-[#737373]">
                <th className="p-3.5">Product</th>
                <th className="p-3.5">Customer</th>
                <th className="p-3.5">Rating</th>
                <th className="p-3.5">Comment</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E8E8]">
              {reviews.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-xs text-[#737373]">
                    No customer reviews submitted yet.
                  </td>
                </tr>
              ) : (
                reviews.map((rev) => (
                  <tr key={rev.id} className="hover:bg-[#F7F8FA]">
                    <td className="p-3.5 font-semibold text-[#161616]">
                      {rev.productName || rev.productId}
                    </td>
                    <td className="p-3.5 text-xs text-[#525252]">
                      {rev.userName}
                      {rev.isVerifiedPurchase && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#EFFAF3] text-[#006B39] text-[10px] font-bold">
                          Verified
                        </span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center gap-1 font-bold text-xs tabular-nums">
                        <Star size={13} className="text-[#FFD600] fill-[#FFD600]" />
                        {rev.rating}
                      </span>
                    </td>
                    <td className="p-3.5 text-xs text-[#525252] max-w-md">{rev.comment}</td>
                    <td className="p-3.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          rev.isApproved ? 'bg-[#EFFAF3] text-[#006B39]' : 'bg-[#FEF2F2] text-[#DC2626]'
                        }`}
                      >
                        {rev.isApproved ? 'Approved' : 'Hidden'}
                      </span>
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleModerateReview(rev.id, !rev.isApproved)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E8E8E8] bg-white text-xs font-semibold mr-1.5 cursor-pointer"
                      >
                        {rev.isApproved ? <EyeOff size={13} /> : <CheckCircle2 size={13} />}
                        {rev.isApproved ? 'Hide' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteReview(rev.id)}
                        className="p-1.5 rounded-lg bg-[#FEF2F2] text-[#DC2626] cursor-pointer"
                        aria-label="Delete review"
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {showEditor && (
            <ProductEditorForm
              key={editorKey}
              editing={editing}
              categories={categories}
              allSubCategories={allSubCategories}
              allProducts={products}
              coupons={coupons}
              onCancel={() => setShowEditor(false)}
              onSaved={() => {
                setShowEditor(false);
                void loadData();
              }}
            />
          )}

          {selectedIds.length > 0 && (
            <div className="admin-card p-4 mb-4 flex flex-wrap items-center gap-3 bg-[#EFFAF3] border-[#008749]/30">
              <span className="text-xs font-bold text-[#006B39]">
                {selectedIds.length} selected
              </span>
              <select
                value={bulkCategoryId}
                onChange={(e) => {
                  setBulkCategoryId(e.target.value);
                  setBulkSubCategoryId('');
                }}
                className="admin-input w-auto py-1.5 text-xs"
              >
                <option value="">Move to Category...</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {bulkCategoryId && (
                <select
                  value={bulkSubCategoryId}
                  onChange={(e) => setBulkSubCategoryId(e.target.value)}
                  className="admin-input w-auto py-1.5 text-xs"
                >
                  <option value="">No Subcategory</option>
                  {allSubCategories
                    .filter((s) => s.parentCategoryId === bulkCategoryId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              )}
              {bulkCategoryId && (
                <button
                  type="button"
                  onClick={() =>
                    void applyBulk({
                      categoryId: bulkCategoryId,
                      subCategoryId: bulkSubCategoryId || null,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#008749] text-white text-xs font-bold cursor-pointer"
                >
                  Apply Move
                </button>
              )}
              <input
                type="number"
                min="0"
                placeholder="Set stock"
                value={bulkStock}
                onChange={(e) => setBulkStock(e.target.value)}
                className="admin-input w-24 py-1.5 text-xs"
              />
              {bulkStock !== '' && (
                <button
                  type="button"
                  onClick={() => void applyBulk({ stock: Number(bulkStock) })}
                  className="px-3 py-1.5 rounded-lg bg-[#008749] text-white text-xs font-bold cursor-pointer"
                >
                  Update Stock
                </button>
              )}
              <button
                type="button"
                onClick={() => void applyBulk({ isActive: true })}
                className="px-3 py-1.5 rounded-lg border border-[#008749] bg-white text-[#006B39] text-xs font-bold cursor-pointer"
              >
                Activate
              </button>
              <button
                type="button"
                onClick={() => void applyBulk({ isActive: false })}
                className="px-3 py-1.5 rounded-lg border border-[#DC2626] bg-white text-[#DC2626] text-xs font-bold cursor-pointer"
              >
                Deactivate
              </button>
            </div>
          )}

          {/* Category, Subcategory & Search Filters */}
          <div className="admin-card p-4 mb-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, SKU, brand, or Tamil alias..."
              className="admin-input"
            />
            <select
              value={filterCategoryId}
              onChange={(e) => {
                setFilterCategoryId(e.target.value);
                setFilterSubCategoryId('');
                setPage(1);
              }}
              className="admin-input"
            >
              <option value="">All Main Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={filterSubCategoryId}
              disabled={!filterCategoryId}
              onChange={(e) => {
                setFilterSubCategoryId(e.target.value);
                setPage(1);
              }}
              className="admin-input disabled:opacity-50"
            >
              <option value="">All Subcategories</option>
              {allSubCategories
                .filter((s) => s.parentCategoryId === filterCategoryId)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </div>

          {/* Image Source & Quality Filters (Admin-only) */}
          <div className="flex flex-wrap gap-2 mb-4">
            {(
              [
                ['all', 'All Products'],
                ['verified', 'Verified / Uploaded Images'],
                ['ai', 'AI Generated (Pending Approval)'],
                ['missing', 'Missing Images'],
                ['missing_info', 'Missing Product Info'],
                ['draft', 'Draft / Inactive'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setImageFilter(key)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                  imageFilter === key
                    ? 'bg-[#008749] text-white border-[#008749]'
                    : 'bg-white text-[#525252] border-[#E8E8E8] hover:border-[#008749]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="admin-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E8E8E8] bg-[#F7F8FA] text-left text-[11px] font-bold uppercase tracking-wider text-[#737373]">
                  <th className="p-3.5 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={
                        visibleProducts.length > 0 &&
                        selectedIds.length === visibleProducts.length
                      }
                      onChange={(e) =>
                        setSelectedIds(
                          e.target.checked ? visibleProducts.map((p) => p.id) : [],
                        )
                      }
                    />
                  </th>
                  <th className="p-3.5">Product</th>
                  <th className="p-3.5">SKU</th>
                  <th className="p-3.5">Category</th>
                  <th className="p-3.5">Pack / Variants</th>
                  <th className="p-3.5">Price / MRP</th>
                  <th className="p-3.5">Stock</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E8E8]">
                {visibleProducts.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-xs text-[#737373]">
                      No products match the selected filter on this page.
                    </td>
                  </tr>
                ) : (
                  visibleProducts.map((p) => {
                    const imgKind = getImageKind(p);
                    return (
                  <tr key={p.id} className="hover:bg-[#F7F8FA]">
                    <td className="p-3.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(p.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id),
                          )
                        }
                      />
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <img
                          src={getMediaUrl(p.images[0]) || '/placeholder-product.svg'}
                          alt=""
                          className="w-11 h-11 rounded-lg object-contain bg-white border border-[#E8E8E8] shrink-0 p-0.5"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/product/${p.id}`}
                            target="_blank"
                            className="font-bold text-[#161616] hover:text-[#008749] line-clamp-1"
                          >
                            {p.name}
                          </Link>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="text-[11px] text-[#737373]">{p.brand || '—'}</span>
                            {imgKind === 'ai' && (
                              <span className="px-1.5 py-0.5 rounded bg-[#FFFBE6] text-[#9A6E00] text-[10px] font-bold">
                                AI Mockup
                              </span>
                            )}
                            {imgKind === 'missing' && (
                              <span className="px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#DC2626] text-[10px] font-bold">
                                Missing Img
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5 text-xs font-mono text-[#525252] whitespace-nowrap">
                      {p.sku || '—'}
                    </td>
                    <td className="p-3.5 text-xs text-[#525252]">
                      <span className="font-semibold text-[#161616]">
                        {p.category?.name || '—'}
                      </span>
                      {p.subCategory && (
                        <span className="block text-[11px] text-[#737373]">{p.subCategory}</span>
                      )}
                    </td>
                    <td className="p-3.5 text-xs tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-[#161616] block">
                        {p.packSize || `${p.weight || ''} ${p.unit || ''}`.trim() || '1 Unit'}
                      </span>
                      <span className="text-[11px] text-[#737373]">
                        {p.variants?.length ?? 1} variant{(p.variants?.length ?? 1) === 1 ? '' : 's'}
                      </span>
                    </td>
                    <td className="p-3.5 text-xs tabular-nums">
                      <span className="font-bold text-[#161616]">₹{p.price}</span>
                      {p.mrp > p.price && (
                        <span className="block text-[#737373] line-through">₹{p.mrp}</span>
                      )}
                    </td>
                    <td className="p-3.5 text-xs font-bold tabular-nums">
                      <span className={p.stock <= 0 ? 'text-[#DC2626]' : 'text-[#006B39]'}>
                        {p.stock}
                      </span>
                    </td>
                    <td className="p-3.5 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                          p.status === 'DRAFT'
                            ? 'bg-[#FFFBE6] text-[#9A6E00]'
                            : p.isActive
                              ? 'bg-[#EFFAF3] text-[#006B39]'
                              : 'bg-[#FEF2F2] text-[#DC2626]'
                        }`}
                      >
                        {p.status === 'DRAFT' ? 'Draft' : p.isActive ? 'Published' : 'Inactive'}
                      </span>
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void openEditor(p)}
                        className="px-3 py-1.5 rounded-lg border border-[#E8E8E8] bg-white hover:border-[#008749] text-xs font-bold text-[#161616] mr-1.5 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(p.id)}
                        className="p-1.5 rounded-lg bg-[#FEF2F2] text-[#DC2626] cursor-pointer"
                        aria-label="Delete product"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {pages > 1 && (
            <div className="flex justify-center gap-2 mt-5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="admin-btn-secondary disabled:opacity-40"
              >
                Prev
              </button>
              <span className="px-3 py-2 text-xs font-bold text-[#525252] tabular-nums">
                Page {page} of {pages}
              </span>
              <button
                type="button"
                disabled={page >= pages}
                onClick={() => setPage((p) => p + 1)}
                className="admin-btn-secondary disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </AdminShell>
  );
}
