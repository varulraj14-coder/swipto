'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { PackageOpen, SlidersHorizontal, X } from 'lucide-react';
import type { CategoryDto, CategoryPageSettingsDto, ProductDto } from '@/shared/types';
import type { HeaderConfigDto } from '@/shared/storefront-types';
import { customerApi, getMediaUrl } from '@/lib/api';
import { StorefrontHeader } from '@/components/storefront/StorefrontHeader';
import { StorefrontProductCard } from '@/components/storefront/StorefrontProductCard';
import { FloatingCartBar } from '@/components/storefront/FloatingCartBar';
import { MobileBottomNavigation } from '@/components/storefront/MobileBottomNavigation';
import { QuickCartDrawer } from '@/components/storefront/QuickCartDrawer';
import { CategoryFilterDrawer, type CategoryFilterState } from './CategoryFilterDrawer';

const DEFAULT_HEADER: HeaderConfigDto = {
  brandName: 'swipto',
  deliveryMessage: 'Delivery in 10 mins',
  deliveryTimeText: '10 mins',
  searchPlaceholders: ['Search "milk, vegetables, atta, snacks..."'],
  trendingKeywords: ['Milk', 'Bread', 'Snacks'],
  recentKeywords: ['Paneer', 'Atta'],
  showWishlist: true,
  showOffersLink: true,
  showAnnouncement: false,
};

function SidebarThumb({
  image,
  fallbackImage,
  alt,
}: {
  image?: string | null;
  fallbackImage?: string | null;
  alt: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = image || fallbackImage;

  const resolvedSrc = src ? (src.startsWith('/') ? src : getMediaUrl(src)) : '';

  return (
    <div className="w-10 h-10 rounded-full overflow-hidden border border-[#E8E8E8] bg-white shrink-0 flex items-center justify-center text-sm font-bold text-[#006B39]">
      {resolvedSrc && !failed ? (
        <img
          src={resolvedSrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span aria-hidden="true">{alt.charAt(0).toUpperCase()}</span>
      )}
    </div>
  );
}

export function CategoryPageClient({
  slug,
  subSlug,
}: {
  slug: string;
  subSlug?: string;
}) {
  const [activeCat, setActiveCat] = useState<CategoryDto | null>(null);
  const [catResolved, setCatResolved] = useState(slug === 'all');
  const [subCategories, setSubCategories] = useState<CategoryDto[]>([]);
  const [activeSub, setActiveSub] = useState<CategoryDto | null>(null);
  const [settings, setSettings] = useState<CategoryPageSettingsDto | null>(null);

  const [products, setProducts] = useState<ProductDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [sort, setSort] = useState('relevance');
  const [filters, setFilters] = useState<CategoryFilterState>({
    pricePreset: 'all',
    minDiscount: 0,
    inStockOnly: true,
  });
  const [draftFilters, setDraftFilters] = useState<CategoryFilterState>({
    pricePreset: 'all',
    minDiscount: 0,
    inStockOnly: true,
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  // Load published category page settings
  useEffect(() => {
    customerApi
      .get<{ success: true; settings: CategoryPageSettingsDto }>('/category-settings')
      .then((res) => {
        if (res.settings) {
          const s = res.settings;
          setSettings(s);
          setSort(s.defaultSort || 'relevance');
          const initial: CategoryFilterState = {
            pricePreset: 'all',
            minDiscount: 0,
            inStockOnly: s.defaultInStockOnly ?? true,
          };
          setFilters(initial);
          setDraftFilters(initial);
        }
      })
      .catch(() => {});
  }, []);

  // Load ONLY the selected parent category and its own child subcategories
  useEffect(() => {
    let cancelled = false;
    if (!slug || slug === 'all') {
      setActiveCat(null);
      setSubCategories([]);
      setActiveSub(null);
      setCatResolved(true);
      return;
    }
    setCatResolved(false);
    customerApi
      .get<{ success: true; category: CategoryDto }>(
        `/categories/slug/${encodeURIComponent(slug)}`,
      )
      .then((res) => {
        if (cancelled) return;
        const cat = res.category;
        setActiveCat(cat);
        // Strictly child subcategories of this parent category only
        const subs = (cat.subCategories || []).filter(
          (s) => s.parentCategoryId === cat.id && s.isActive && !s.isArchived,
        );
        setSubCategories(subs);
        if (subSlug) {
          setActiveSub(subs.find((s) => s.slug === subSlug) ?? null);
        } else {
          setActiveSub(null);
        }
        setCatResolved(true);
      })
      .catch(() => {
        if (!cancelled) {
          setActiveCat(null);
          setSubCategories([]);
          setActiveSub(null);
          setCatResolved(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [slug, subSlug]);

  // Keep subcategory selection synced with browser Back / Forward buttons
  useEffect(() => {
    const onPop = () => {
      const parts = window.location.pathname.split('/').filter(Boolean);
      const nextSubSlug = parts.length >= 3 ? parts[2] : undefined;
      if (!nextSubSlug) {
        setActiveSub(null);
      } else {
        setActiveSub(subCategories.find((s) => s.slug === nextSubSlug) ?? null);
      }
      setPage(1);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [subCategories]);

  const fetchProducts = useCallback(
    async (targetPage: number, append: boolean) => {
      if (!catResolved) return;
      if (slug && slug !== 'all' && !activeCat) {
        setProducts([]);
        setTotal(0);
        setHasMore(false);
        setLoading(false);
        return;
      }

      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const limit = settings?.pageSize || 10;
        const params = new URLSearchParams({
          ...(activeCat?.id ? { category: activeCat.id } : {}),
          ...(activeSub?.id ? { subCategoryId: activeSub.id } : {}),
          ...(filters.pricePreset !== 'all' ? { pricePreset: filters.pricePreset } : {}),
          ...(filters.minDiscount > 0 ? { minDiscount: String(filters.minDiscount) } : {}),
          ...(filters.inStockOnly ? { inStock: 'true' } : {}),
          sort,
          page: String(targetPage),
          limit: String(limit),
        });

        const res = await customerApi.get<{
          success: true;
          products: ProductDto[];
          total: number;
          hasMore?: boolean;
          totalPages: number;
        }>(`/products?${params.toString()}`);

        setTotal(res.total);
        setPage(targetPage);
        setHasMore(
          res.hasMore !== undefined ? res.hasMore : targetPage < (res.totalPages || 1),
        );
        if (append) {
          setProducts((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            return [...prev, ...res.products.filter((p) => !seen.has(p.id))];
          });
        } else {
          setProducts(res.products);
        }
      } catch {
        if (!append) setProducts([]);
        setHasMore(false);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [catResolved, slug, activeCat, activeSub?.id, filters, sort, settings?.pageSize],
  );

  useEffect(() => {
    void fetchProducts(1, false);
  }, [fetchProducts]);

  // Shallow URL update without reloading the page, preserving filters & sort
  const handleSelectSubCategory = (sub: CategoryDto | null) => {
    setPage(1);
    setActiveSub(sub);
    if (!slug || slug === 'all') return;
    const nextUrl = sub ? `/category/${slug}/${sub.slug}` : `/category/${slug}`;
    if (window.location.pathname !== nextUrl) {
      window.history.pushState(null, '', nextUrl);
    }
  };

  const resetAllFilters = () => {
    const clean: CategoryFilterState = {
      pricePreset: 'all',
      minDiscount: 0,
      inStockOnly: false,
    };
    setFilters(clean);
    setDraftFilters(clean);
    setPage(1);
  };

  const activeFilterCount =
    (filters.pricePreset !== 'all' ? 1 : 0) +
    (filters.minDiscount > 0 ? 1 : 0) +
    (filters.inStockOnly ? 1 : 0);

  const visibleSubCategories = subCategories.filter(
    (s) => (settings?.showEmptySubCategories ?? true) || (s.productCount ?? 0) > 0,
  );
  const showSidebar = Boolean(activeCat && visibleSubCategories.length > 0);

  const headingTitle = activeCat?.name || (slug === 'all' ? 'All Products' : 'Category Not Found');

  return (
    <div
      className="bg-[#F7F8FA] text-[#161616] min-h-screen flex flex-col pb-20 lg:pb-0"
      style={{ fontFamily: "'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', sans-serif" }}
    >
      <StorefrontHeader config={DEFAULT_HEADER} onOpenCart={() => setCartOpen(true)} />

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 lg:px-6 py-5 flex flex-col gap-4">
        {/* Breadcrumb, Category Heading & Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-[#E8E8E8] rounded-[12px] p-4">
          <div className="min-w-0">
            <nav
              aria-label="Breadcrumb"
              className="text-[12px] text-[#737373] flex flex-wrap items-center gap-1.5 mb-1"
            >
              <Link href="/" className="hover:text-[#008749]">
                Home
              </Link>
              <span>/</span>
              {activeSub && activeCat ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleSelectSubCategory(null)}
                    className="hover:text-[#008749] cursor-pointer"
                  >
                    {activeCat.name}
                  </button>
                  <span>/</span>
                  <span className="text-[#161616] font-medium">{activeSub.name}</span>
                </>
              ) : (
                <span className="text-[#161616] font-medium">{headingTitle}</span>
              )}
            </nav>
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h1 className="text-[24px] sm:text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
                {activeSub ? activeSub.name : headingTitle}
              </h1>
              {(settings?.showProductCount ?? true) && (
                <span className="text-[12px] text-[#737373] tabular-nums">
                  {total} {total === 1 ? 'product' : 'products'}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDraftFilters(filters);
                setDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] border border-[#E8E8E8] hover:border-[#008749] bg-white font-semibold text-[14px] text-[#161616] cursor-pointer"
            >
              <SlidersHorizontal size={16} />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-[#EFFAF3] text-[#006B39] text-[11px] font-bold tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              aria-label="Sort products"
              className="px-3.5 py-2 rounded-[10px] border border-[#E8E8E8] bg-white font-semibold text-[14px] text-[#161616] focus:border-[#008749] focus:outline-none"
            >
              <option value="relevance">Sort: Relevance</option>
              <option value="popularity">Popularity</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="discount">Highest Discount</option>
            </select>
          </div>
        </div>

        {/* Subcategory Sidebar (ONLY child subcategories of active parent) + Product Grid */}
        <div className="flex gap-4 items-start">
          {showSidebar && activeCat && (
            <aside
              aria-label={`${activeCat.name} subcategories`}
              className="w-[88px] md:w-[220px] shrink-0 bg-white border border-[#E8E8E8] rounded-[12px] sticky top-20 max-h-[calc(100vh-100px)] overflow-y-auto p-1.5 md:p-2 flex flex-col gap-1"
            >
              <button
                type="button"
                onClick={() => handleSelectSubCategory(null)}
                className={`relative w-full flex flex-col md:flex-row items-center gap-1.5 md:gap-2.5 p-2 rounded-[10px] text-center md:text-left transition-colors cursor-pointer ${
                  !activeSub
                    ? 'bg-[#EFFAF3] text-[#006B39] font-semibold'
                    : 'text-[#525252] hover:bg-[#F7F8FA]'
                }`}
              >
                {!activeSub && (
                  <span className="hidden md:block absolute left-0 top-2 bottom-2 w-1 rounded-r bg-[#008749]" />
                )}
                <SidebarThumb
                  image={activeCat.image}
                  alt={`All ${activeCat.name}`}
                />
                <span className="text-[12px] leading-tight line-clamp-2">
                  All {activeCat.name}
                  <span className="text-[#737373] font-normal tabular-nums ml-1">
                    ({visibleSubCategories.reduce((sum, s) => sum + (s.productCount ?? 0), 0) || total})
                  </span>
                </span>
              </button>

              {visibleSubCategories.map((sub) => {
                const isActive = activeSub?.id === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => handleSelectSubCategory(sub)}
                    className={`relative w-full flex flex-col md:flex-row items-center gap-1.5 md:gap-2.5 p-2 rounded-[10px] text-center md:text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#EFFAF3] text-[#006B39] font-semibold'
                        : 'text-[#525252] hover:bg-[#F7F8FA]'
                    }`}
                  >
                    {isActive && (
                      <span className="hidden md:block absolute left-0 top-2 bottom-2 w-1 rounded-r bg-[#008749]" />
                    )}
                    <SidebarThumb
                      image={sub.image}
                      fallbackImage={activeCat.image}
                      alt={sub.name}
                    />
                    <span className="text-[12px] leading-tight line-clamp-2">
                      {sub.name}
                      {typeof sub.productCount === 'number' && (
                        <span className="text-[#737373] font-normal tabular-nums ml-1">
                          ({sub.productCount})
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </aside>
          )}

          {/* Product Listing Grid */}
          <section className="flex-1 min-w-0 flex flex-col gap-4">
            {activeFilterCount > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {filters.pricePreset !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, pricePreset: 'all' }))}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#EFFAF3] text-[#006B39] text-[12px] font-semibold cursor-pointer"
                  >
                    {filters.pricePreset === 'under50'
                      ? 'Under ₹50'
                      : filters.pricePreset === 'under150'
                        ? 'Under ₹150'
                        : '₹150 & Above'}
                    <X size={13} />
                  </button>
                )}
                {filters.minDiscount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, minDiscount: 0 }))}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#EFFAF3] text-[#006B39] text-[12px] font-semibold cursor-pointer"
                  >
                    {filters.minDiscount}%+ OFF <X size={13} />
                  </button>
                )}
                {filters.inStockOnly && (
                  <button
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, inStockOnly: false }))}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#EFFAF3] text-[#006B39] text-[12px] font-semibold cursor-pointer"
                  >
                    In Stock Only <X size={13} />
                  </button>
                )}
              </div>
            )}

            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4">
                {Array.from({ length: 10 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-64 bg-white border border-[#E8E8E8] rounded-[12px] animate-pulse"
                  />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-10 text-center flex flex-col items-center gap-3">
                <PackageOpen size={42} className="text-[#737373]" strokeWidth={1.5} />
                <p className="text-[16px] font-semibold text-[#161616]">
                  No products found in {activeSub?.name || headingTitle}
                </p>
                <p className="text-[13px] text-[#737373]">
                  Try clearing your filters or explore another category from the homepage.
                </p>
                <div className="flex flex-wrap justify-center gap-2 mt-1">
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="px-4 py-2 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] font-semibold text-[14px] cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  )}
                  <Link
                    href="/"
                    className="px-4 py-2 border border-[#E8E8E8] rounded-[10px] font-semibold text-[14px] text-[#161616] hover:border-[#008749]"
                  >
                    Back to Homepage
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-4 items-stretch">
                  {products.map((product) => (
                    <StorefrontProductCard key={product.id} product={product} />
                  ))}
                  {loadingMore &&
                    Array.from({ length: 5 }).map((_, i) => (
                      <div
                        key={`skel-${i}`}
                        className="h-64 bg-white border border-[#E8E8E8] rounded-[12px] animate-pulse"
                      />
                    ))}
                </div>

                {(settings?.showLoadMore ?? true) && hasMore && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={() => void fetchProducts(page + 1, true)}
                      className="px-6 py-2.5 bg-white border border-[#008749] text-[#006B39] hover:bg-[#EFFAF3] rounded-[10px] font-semibold text-[14px] disabled:opacity-50 cursor-pointer"
                    >
                      {loadingMore ? 'Loading...' : 'Load More Products'}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </main>

      <CategoryFilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        value={draftFilters}
        onChange={setDraftFilters}
        onApply={() => {
          setFilters(draftFilters);
          setPage(1);
        }}
        onReset={() => {
          resetAllFilters();
          setDrawerOpen(false);
        }}
        settings={settings}
      />

      <FloatingCartBar />
      <MobileBottomNavigation onOpenCart={() => setCartOpen(true)} />
      <QuickCartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    </div>
  );
}
