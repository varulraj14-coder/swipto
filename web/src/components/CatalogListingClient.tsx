'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CategoryDto, ProductDto } from '@/shared/types';
import { customerApi } from '@/lib/api';
import { ProductCard } from '@/components/ProductCard';

export function CatalogListingClient({
  slug,
  searchQuery,
}: {
  slug?: string;
  searchQuery?: string;
}) {
  const [group, setGroup] = useState(''),
    [groups, setGroups] = useState<string[]>([]),
    [total, setTotal] = useState(0),
    [recent, setRecent] = useState<ProductDto[]>([]);
  useEffect(() => {
    if (searchQuery !== undefined) {
      try {
        const ids = JSON.parse(localStorage.getItem('swipto-recent') || '[]');
        void Promise.allSettled(
          ids
            .slice(0, 4)
            .map((id: string) =>
              customerApi
                .getProductById(encodeURIComponent(id))
                .then((r) => r.product),
            ) as Promise<ProductDto>[],
        ).then((rs) =>
          setRecent(
            rs.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])),
          ),
        );
      } catch {}
    }
  }, [searchQuery]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState('relevance');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    customerApi
      .getCategories()
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        let categoryId: string | undefined;
        if (slug && slug !== 'all') {
          const catRes = await customerApi.get<{
            success: true;
            category: CategoryDto;
          }>(`/categories/slug/${encodeURIComponent(slug)}`);
          categoryId = catRes.category.id;
        }
        const res = await customerApi.getProducts({
          category: categoryId,
          subCategory: group,
          search: searchQuery || undefined,
          sort,
          inStock: inStockOnly ? 'true' : undefined,
          page,
          limit: 16,
        });
        if (cancelled) return;
        setProducts(res.products);
        setGroups(res.subCategories || []);
        setTotal(res.total);
        setTotalPages(res.totalPages);
      } catch {
        if (!cancelled) setProducts([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, group, searchQuery, sort, inStockOnly, page]);

  const currentCat = categories.find((c) => c.slug === slug);
  const heading = searchQuery
    ? `Search results for "${searchQuery}"`
    : currentCat?.name || 'All Products';

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <p className="text-sm text-gray-500 mb-4">
        <Link href="/">Home</Link> / {heading}
      </p>
      <div className="flex overflow-x-auto gap-2 pb-4 mb-6 no-scrollbar">
        <Link
          href="/category/all"
          className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap border ${
            !slug || slug === 'all'
              ? 'bg-brand-primary text-white border-brand-primary'
              : 'bg-white text-text-secondary border-card-border hover:border-brand-primary'
          }`}
        >
          All Categories
        </Link>
        {categories.map((cat) => (
          <Link
            key={cat.id}
            href={`/category/${cat.slug}`}
            className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap border ${
              slug === cat.slug
                ? 'bg-brand-primary text-white border-brand-primary'
                : 'bg-white text-text-secondary border-card-border hover:border-brand-primary'
            }`}
          >
            {cat.name}
          </Link>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <h1 className="text-2xl font-black text-text-primary tracking-tight">
          {heading}{' '}
          <span className="text-sm font-medium text-gray-500">({total})</span>
        </h1>
        <div className="flex items-center gap-4">
          <label className="flex items-center gap-2 text-xs font-bold text-text-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => {
                setPage(1);
                setInStockOnly(e.target.checked);
              }}
              className="rounded border-gray-300 text-brand-primary"
            />
            <span>In Stock Only</span>
          </label>
          <select
            value={sort}
            onChange={(e) => {
              setPage(1);
              setSort(e.target.value);
            }}
            className="bg-white border border-card-border rounded-xl px-3 py-2 text-xs font-bold text-text-primary"
          >
            <option value="relevance">Relevance</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Top Rated</option>
          </select>
        </div>
      </div>

      <div
        className={
          slug ? 'lg:grid lg:grid-cols-[220px_minmax(0,1fr)] gap-5' : ''
        }
      >
        {slug && (
          <aside className="flex lg:flex-col gap-2 overflow-auto lg:sticky lg:top-24 self-start max-h-[70vh] pb-4">
            {groups.length
              ? ['', ...groups].map((g) => (
                  <button
                    className="shop-pill whitespace-nowrap"
                    key={g}
                    aria-pressed={group === g}
                    onClick={() => {
                      setGroup(g);
                      setPage(1);
                    }}
                  >
                    {g || 'All products'}
                  </button>
                ))
              : categories.map((c) => (
                  <Link
                    key={c.id}
                    className="shop-pill whitespace-nowrap"
                    href={'/category/' + c.slug}
                  >
                    {c.name}
                  </Link>
                ))}
          </aside>
        )}
        <div className="min-w-0">
          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <div
                  key={i}
                  className="h-64 bg-white rounded-2xl animate-pulse border border-card-border"
                />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="bg-white rounded-3xl p-16 text-center border border-card-border">
              <p className="text-lg font-bold text-text-primary mb-2">
                No products found
              </p>
              <p className="text-sm text-text-secondary mb-6">
                Try adjusting your filters or search query.
              </p>
              <Link href="/category/all" className="btn-primary text-xs">
                Browse All Products
              </Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex justify-center items-center gap-3 mt-10">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-4 py-2 rounded-xl bg-white border border-card-border text-xs font-bold disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <span className="text-xs font-bold text-text-secondary">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-4 py-2 rounded-xl bg-white border border-card-border text-xs font-bold disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      {recent.length > 0 && (
        <section className="my-8">
          <h2 className="font-bold text-xl mb-4">Recently viewed</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {recent.map((p) => (
              <ProductCard product={p} key={p.id} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
