'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PackageOpen, Star, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import type {
  ProductDto,
  ProductHighlightDto,
  ProductSpecificationDto,
  ProductVariantDto,
  ReviewDto,
} from '@/shared/types';
import type { FooterSettingsDto, HeaderConfigDto } from '@/shared/storefront-types';
import { customerApi } from '@/lib/api';
import { useStore, getCartLineKey } from '@/providers/StoreProvider';
import { StorefrontHeader } from '@/components/storefront/StorefrontHeader';
import { StorefrontFooter } from '@/components/storefront/StorefrontFooter';
import { StorefrontProductCard } from '@/components/storefront/StorefrontProductCard';
import { QuickCartDrawer } from '@/components/storefront/QuickCartDrawer';
import { ProductGallery } from './ProductGallery';
import { VariantSelector } from './VariantSelector';
import { ProductHighlights } from './ProductHighlights';
import { ProductSpecifications } from './ProductSpecifications';
import { ProductOffers } from './ProductOffers';
import { ProductReviews } from './ProductReviews';

const DEFAULT_HEADER: HeaderConfigDto = {
  brandName: 'swipto',
  deliveryMessage: 'Delivery in 10 mins',
  deliveryTimeText: '10 mins',
  searchPlaceholders: ['Search "Amul Milk"', 'Search "Aashirvaad Atta"', 'Search "Snacks"'],
  trendingKeywords: ['Milk', 'Bread', 'Snacks'],
  recentKeywords: ['Paneer', 'Atta'],
  showWishlist: true,
  showOffersLink: true,
  showAnnouncement: false,
};

const DEFAULT_FOOTER: FooterSettingsDto = {
  brandName: 'swipto',
  description:
    'Swipto is a fast 10-minute quick commerce store for fresh groceries, dairy, snacks, personal care, and daily essentials.',
  contactEmail: 'support@swipto.in',
  contactPhone: '',
  socialLinks: [],
  appLinks: [],
  paymentBadges: ['UPI', 'Visa / Mastercard', 'RuPay', 'COD'],
  usefulLinks: [
    { label: 'Home', href: '/' },
    { label: 'Offers & Deals', href: '/offers' },
    { label: 'My Orders', href: '/orders' },
    { label: 'Help & Support', href: '/support' },
  ],
  popularCategories: [],
  supportLinks: [],
  copyrightText: '© 2026 Swipto Commerce Pvt. Ltd. All rights reserved.',
};

export function ProductDetailsClient({ id }: { id: string }) {
  const {
    user,
    isAuthenticated,
    cartItems,
    addToCart,
    decrementFromCart,
    toggleWishlistLocal,
  } = useStore();

  const [product, setProduct] = useState<ProductDto | null>(null);
  const [reviews, setReviews] = useState<ReviewDto[]>([]);
  const [related, setRelated] = useState<ProductDto[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setSelectedVariantId(null);

    (async () => {
      try {
        const [detailRes, relatedRes] = await Promise.all([
          customerApi.getProductById(id),
          customerApi.getRelatedProducts(id).catch(() => ({ products: [] as ProductDto[] })),
        ]);
        if (cancelled) return;
        const p = detailRes.product;
        setProduct(p);
        setReviews(detailRes.reviews ?? []);
        setRelated(relatedRes.products ?? []);
        if (p.variants && p.variants.length > 0) {
          const def =
            p.variants.find((v) => v.isDefault && v.isAvailable) ??
            p.variants.find((v) => v.isAvailable) ??
            p.variants[0];
          setSelectedVariantId(def.id);
        }
        try {
          const recent = JSON.parse(localStorage.getItem('swipto-recent') || '[]') as string[];
          localStorage.setItem(
            'swipto-recent',
            JSON.stringify([id, ...recent.filter((v) => v !== id)].slice(0, 8)),
          );
        } catch {}
      } catch (err) {
        if (!cancelled) {
          setProduct(null);
          setErrorMsg((err as Error).message || 'Product not found');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [id]);

  const activeVariant: ProductVariantDto | null = useMemo(() => {
    if (!product?.variants?.length) return null;
    return (
      product.variants.find((v) => v.id === selectedVariantId) ??
      product.variants.find((v) => v.isDefault) ??
      product.variants[0]
    );
  }, [product, selectedVariantId]);

  const highlightItems: ProductHighlightDto[] = useMemo(() => {
    if (!product) return [];
    if (product.highlightItems && product.highlightItems.length > 0) {
      return product.highlightItems;
    }
    return (product.highlights ?? []).map((h, i) => ({
      icon: i === 0 ? 'verified' : i === 1 ? 'ac_unit' : i === 2 ? 'eco' : 'public',
      label: h.label,
      value: h.value,
      sortOrder: i,
    }));
  }, [product]);

  const specItems: ProductSpecificationDto[] = useMemo(() => {
    if (!product) return [];
    if (product.specifications && product.specifications.length > 0) {
      return product.specifications;
    }
    const base: ProductSpecificationDto[] = [];
    if (product.description) {
      base.push({ label: 'Description', value: product.description, sortOrder: base.length });
    }
    (product.information ?? []).forEach((info) => {
      base.push({ label: info.label, value: info.value, sortOrder: base.length });
    });
    const fallbackEntries: Array<[string, string | null | undefined]> = [
      ['Brand', product.brand],
      ['Pack Size', activeVariant?.packSize || product.packSize],
      ['Net Quantity', product.netQuantity],
      ['Ingredients', product.ingredients],
      ['Shelf Life', product.shelfLife],
      ['Storage Instructions', product.storageInstructions],
      ['Usage Instructions', product.usageInstructions],
      ['Manufacturer', product.manufacturer],
      ['Country of Origin', product.countryOfOrigin],
      ['Seller', product.sellerName],
      ['Seller Address', product.sellerAddress],
      ['SKU', activeVariant?.sku || product.sku],
      ['Return Policy', product.easyRefunds ? 'Instant replacement if damaged or expired' : null],
    ];
    fallbackEntries.forEach(([label, value]) => {
      if (value && !base.some((s) => s.label.toLowerCase() === label.toLowerCase())) {
        base.push({ label, value, sortOrder: base.length });
      }
    });
    return base;
  }, [product, activeVariant]);

  const handleToggleWishlist = async () => {
    if (!product) return;
    if (!isAuthenticated) {
      toast.error('Please sign in to save items');
      return;
    }
    toggleWishlistLocal(product.id);
    try {
      const res = await customerApi.post<{ success: true; added: boolean }>(
        `/wishlist/${product.id}`,
      );
      toast.success(res.added ? 'Saved to wishlist' : 'Removed from wishlist');
    } catch {
      toggleWishlistLocal(product.id);
      toast.error('Could not update wishlist');
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Product link copied!');
    } catch {
      toast.error('Unable to copy link');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
        <StorefrontHeader config={DEFAULT_HEADER} onOpenCart={() => setCartOpen(true)} />
        <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 lg:px-6 py-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 h-96 bg-white border border-[#E8E8E8] rounded-[12px] animate-pulse" />
            <div className="lg:col-span-7 space-y-4">
              <div className="h-64 bg-white border border-[#E8E8E8] rounded-[12px] animate-pulse" />
              <div className="h-32 bg-white border border-[#E8E8E8] rounded-[12px] animate-pulse" />
            </div>
          </div>
        </main>
        <StorefrontFooter config={DEFAULT_FOOTER} />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
        <StorefrontHeader config={DEFAULT_HEADER} onOpenCart={() => setCartOpen(true)} />
        <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 lg:px-6 py-16">
          <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-12 text-center flex flex-col items-center gap-3">
            <PackageOpen size={44} className="text-[#737373]" />
            <h1 className="text-[22px] font-bold text-[#161616]">Product not found</h1>
            <p className="text-[14px] text-[#737373]">
              {errorMsg || 'This item may have been removed or is currently unavailable.'}
            </p>
            <Link
              href="/"
              className="mt-2 px-6 py-2.5 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] font-semibold text-[14px]"
            >
              Back to Store
            </Link>
          </div>
        </main>
        <StorefrontFooter config={DEFAULT_FOOTER} />
      </div>
    );
  }

  const price = activeVariant ? activeVariant.price : product.price;
  const pricePaise = activeVariant ? activeVariant.pricePaise : product.pricePaise;
  const mrp = activeVariant ? activeVariant.mrp : product.mrp;
  const stock = activeVariant ? activeVariant.stock : product.stock;
  const isAvailable = activeVariant ? activeVariant.isAvailable && stock > 0 : stock > 0;
  const discountPercent = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
  const savings = mrp > price ? Math.round((mrp - price) * 100) / 100 : 0;

  const lineKey = getCartLineKey(product.id, activeVariant?.id ?? null);
  const qty = cartItems.find((i) => getCartLineKey(i.productId, i.variantId) === lineKey)?.quantity ?? 0;
  const wished = user?.wishlistProductIds?.includes(product.id) ?? false;

  const handleAdd = () => {
    if (!isAvailable) return;
    if (qty >= stock) {
      toast.error(`Only ${stock} units available in stock`);
      return;
    }
    addToCart({
      productId: product.id,
      variantId: activeVariant?.id ?? null,
      variantLabel: activeVariant
        ? `${activeVariant.packSize}${activeVariant.unit ? ` ${activeVariant.unit}` : ''}`.trim()
        : (product.packSize ?? ([product.weight, product.unit].filter(Boolean).join(' ').trim() || null)),
      name: product.name,
      price,
      mrp,
      pricePaise,
      image: activeVariant?.image ?? product.images[0] ?? null,
      weight: activeVariant ? activeVariant.packSize : (product.weight ?? null),
      unit: activeVariant ? (activeVariant.unit ?? null) : (product.unit ?? null),
      stock,
      quantity: 1,
    });
    if (qty === 0) toast.success(`${product.name} added to cart`);
  };

  const renderCta = () => {
    if (!isAvailable) {
      return (
        <span className="inline-flex items-center px-6 py-3 rounded-[10px] bg-[#FEF2F2] text-[#DC2626] font-semibold text-[14px]">
          Out of Stock
        </span>
      );
    }
    if (qty === 0) {
      return (
        <button
          type="button"
          onClick={handleAdd}
          className="px-8 py-3 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] font-semibold text-[14px] leading-[20px] transition-colors cursor-pointer"
        >
          Add to Cart
        </button>
      );
    }
    return (
      <div className="inline-flex items-center bg-[#008749] text-white rounded-[10px] overflow-hidden">
        <button
          type="button"
          onClick={() => decrementFromCart(product.id, activeVariant?.id ?? null)}
          className="px-4 py-3 font-semibold text-[14px] hover:bg-[#006B39] cursor-pointer"
          aria-label="Decrease quantity"
        >
          -
        </button>
        <span className="px-4 font-semibold text-[14px] tabular-nums">{qty}</span>
        <button
          type="button"
          onClick={handleAdd}
          className="px-4 py-3 font-semibold text-[14px] hover:bg-[#006B39] cursor-pointer"
          aria-label="Increase quantity"
        >
          +
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#161616] flex flex-col pb-24 lg:pb-0">
      <StorefrontHeader config={DEFAULT_HEADER} onOpenCart={() => setCartOpen(true)} />

      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 lg:px-6 py-6 flex flex-col gap-8">
        {/* 45% / 55% Product Detail Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <ProductGallery
            images={product.images}
            activeImageOverride={activeVariant?.image}
            productName={product.name}
            discountPercent={discountPercent}
            isWishlisted={wished}
            onToggleWishlist={() => void handleToggleWishlist()}
            onShare={() => void handleShare()}
          />

          <section className="lg:col-span-7 flex flex-col gap-5">
            <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 lg:p-6 flex flex-col gap-4">
              <nav
                aria-label="Breadcrumb"
                className="text-[12px] leading-[16px] text-[#737373] flex flex-wrap items-center gap-1.5"
              >
                <Link href="/" className="hover:text-[#008749]">
                  Home
                </Link>
                <span>/</span>
                {product.category && (
                  <>
                    <Link
                      href={`/category/${product.category.slug || product.category.id}`}
                      className="hover:text-[#008749]"
                    >
                      {product.category.name}
                    </Link>
                    <span>/</span>
                  </>
                )}
                {product.subCategoryRef && product.category && (
                  <>
                    <Link
                      href={`/category/${product.category.slug || product.category.id}/${product.subCategoryRef.slug}`}
                      className="hover:text-[#008749]"
                    >
                      {product.subCategoryRef.name}
                    </Link>
                    <span>/</span>
                  </>
                )}
                <span className="text-[#161616] font-medium truncate max-w-[260px]">
                  {product.name}
                </span>
              </nav>

              <div>
                {product.brand && (
                  <span className="text-[12px] leading-[16px] text-[#008749] font-semibold uppercase tracking-wide">
                    {product.brand}
                  </span>
                )}
                <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616] mt-0.5">
                  {product.name}
                </h1>
                {product.shortDescription && (
                  <p className="text-[14px] leading-[20px] text-[#525252] mt-1">
                    {product.shortDescription}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3 mt-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EFFAF3] text-[#006B39] text-[12px] leading-[14px] font-bold">
                    <Zap size={13} fill="currentColor" />
                    10 MINS DELIVERY
                  </span>
                  {product.ratingCount > 0 && (
                    <span className="inline-flex items-center gap-1 text-[12px] leading-[16px] text-[#161616] font-semibold tabular-nums">
                      <Star size={15} className="text-[#FFD600] fill-[#FFD600]" />
                      {product.ratingAvg.toFixed(1)}{' '}
                      <span className="text-[#737373] font-normal">
                        ({product.ratingCount} {product.ratingCount === 1 ? 'review' : 'reviews'})
                      </span>
                    </span>
                  )}
                  <span
                    className={`text-[12px] font-semibold ${
                      isAvailable ? 'text-[#006B39]' : 'text-[#DC2626]'
                    }`}
                  >
                    {isAvailable ? `In stock (${stock})` : 'Out of stock'}
                  </span>
                </div>
              </div>

              {product.variants && product.variants.length > 0 && (
                <VariantSelector
                  variants={product.variants}
                  selectedId={activeVariant?.id ?? null}
                  onSelect={(v) => setSelectedVariantId(v.id)}
                />
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-[#E8E8E8]">
                <div>
                  <div className="flex items-baseline gap-2.5 tabular-nums">
                    <span className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
                      ₹{price}
                    </span>
                    {mrp > price && (
                      <span className="text-[14px] leading-[20px] text-[#737373] line-through">
                        ₹{mrp}
                      </span>
                    )}
                    {savings > 0 && (
                      <span className="text-[12px] leading-[14px] text-[#FF6B00] font-bold">
                        Save ₹{savings}
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] leading-[16px] text-[#737373]">
                    (Inclusive of all taxes)
                  </p>
                </div>
                <div>{renderCta()}</div>
              </div>

              <ProductOffers
                productOffers={product.productOffers}
                legacyOffers={product.offers}
              />
            </div>

            <ProductHighlights items={highlightItems} />
            <ProductSpecifications specs={specItems} />
          </section>
        </div>

        {/* Frequently Bought Together */}
        {related.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="text-[24px] leading-[32px] tracking-[-0.2px] font-bold text-[#161616]">
              Frequently Bought Together
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              {related.slice(0, 6).map((item) => (
                <StorefrontProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        )}

        {/* Dynamic Verified Customer Reviews */}
        <ProductReviews
          productId={product.id}
          initialReviews={reviews}
          ratingAvg={product.ratingAvg}
          ratingCount={product.ratingCount}
          isAuthenticated={isAuthenticated}
          onReviewSubmitted={(rev, rating) => {
            setReviews((prev) => [rev, ...prev]);
            setProduct((prev) =>
              prev ? { ...prev, ratingAvg: rating.avg, ratingCount: rating.count } : prev,
            );
          }}
        />
      </main>

      <StorefrontFooter config={DEFAULT_FOOTER} />

      {/* Mobile Sticky Bottom Add Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#E8E8E8] px-4 py-3 flex items-center justify-between gap-4">
        <div>
          <p className="text-[16px] leading-[22px] font-semibold text-[#161616] tabular-nums">
            ₹{price}
            {activeVariant ? (
              <span className="text-[12px] font-normal text-[#737373] ml-1.5">
                {activeVariant.packSize}
              </span>
            ) : null}
          </p>
          <p className="text-[12px] leading-[16px] text-[#737373]">Inclusive of taxes</p>
        </div>
        <div>{renderCta()}</div>
      </div>

      <QuickCartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    </div>
  );
}
