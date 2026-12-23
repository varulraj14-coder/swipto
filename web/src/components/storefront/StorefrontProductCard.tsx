'use client';

import React from 'react';
import Link from 'next/link';
import { Heart, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import type { ProductDto } from '@/shared/types';
import { customerApi, getProductImageUrl } from '@/lib/api';
import { useStore } from '@/providers/StoreProvider';

export function StorefrontProductCard({ product }: { product: ProductDto }) {
  const { user, isAuthenticated, cartItems, addToCart, decrementFromCart, toggleWishlistLocal } =
    useStore();

  const defaultVar =
    product.variants && product.variants.length > 0
      ? (product.variants.find((v) => v.isDefault && v.isAvailable) ??
        product.variants.find((v) => v.isAvailable) ??
        product.variants[0])
      : null;
  const qty = defaultVar
    ? (cartItems.find((i) => i.productId === product.id && (i.variantId ?? null) === defaultVar.id)?.quantity ?? 0)
    : cartItems.filter((i) => i.productId === product.id).reduce((s, i) => s + i.quantity, 0);
  const wished = user?.wishlistProductIds?.includes(product.id) ?? false;
  const disc =
    product.discountPercent && product.discountPercent > 0
      ? product.discountPercent
      : product.mrp > product.price
        ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
        : 0;

  const handleWishlist = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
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

  return (
    <article className="relative flex flex-col justify-between bg-white border border-[#E8E8E8] rounded-[12px] p-3 hover:border-[#008749] transition-colors h-full">
      <div className="flex items-center justify-between gap-2 mb-2 min-h-[22px]">
        {disc > 0 ? (
          <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] bg-[#FF6B00] text-[#313131] text-[12px] leading-[14px] font-bold tabular-nums">
            {disc}% OFF
          </span>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={handleWishlist}
          aria-label={wished ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          className={`transition-colors cursor-pointer ${
            wished ? 'text-[#DC2626]' : 'text-[#737373] hover:text-[#DC2626]'
          }`}
        >
          <Heart size={18} fill={wished ? 'currentColor' : 'none'} />
        </button>
      </div>

      <Link
        href={`/product/${product.id}`}
        className="w-full h-32 sm:h-36 bg-white rounded-[6px] flex items-center justify-center mb-2 overflow-hidden p-1.5"
      >
        <img
          src={getProductImageUrl(product.images[0])}
          alt={product.name}
          loading="lazy"
          decoding="async"
          onError={(e) => {
            e.currentTarget.src = '/placeholder-product.svg';
          }}
          className="w-full h-full object-contain"
        />
      </Link>

      <div className="flex items-center gap-1 mb-1">
        <Zap size={13} className="text-[#008749]" fill="currentColor" aria-hidden="true" />
        <span className="text-[12px] leading-[16px] text-[#008749] font-semibold tabular-nums">
          10 MINS
        </span>
      </div>

      <Link
        href={`/product/${product.id}`}
        className="text-[14px] leading-[20px] font-semibold text-[#161616] line-clamp-2 min-h-[40px] hover:text-[#008749]"
      >
        {product.name}
      </Link>
      <p className="text-[12px] leading-[16px] text-[#737373] mb-3 truncate">
        {product.packSize || `${product.weight || ''} ${product.unit || ''}`.trim() || '1 Unit'}
      </p>

      <div className="flex items-center justify-between gap-2 mt-auto pt-2 border-t border-[#E8E8E8]">
        <div className="flex flex-col tabular-nums">
          <span className="text-[14px] font-semibold text-[#161616] leading-tight">
            ₹{product.price}
          </span>
          {product.mrp > product.price && (
            <span className="text-[12px] text-[#737373] line-through leading-tight">
              ₹{product.mrp}
            </span>
          )}
        </div>

        {product.stock <= 0 ? (
          <span className="text-[11px] font-bold text-[#DC2626] bg-[#FEF2F2] px-2 py-1 rounded-[6px]">
            Out of stock
          </span>
        ) : qty === 0 ? (
          <button
            type="button"
            onClick={() => {
              addToCart(product);
              toast.success('Added to cart');
            }}
            className="px-3.5 py-1.5 bg-white hover:bg-[#EFFAF3] text-[#006B39] border border-[#008749] rounded-[10px] font-semibold text-[13px] whitespace-nowrap transition-colors cursor-pointer"
          >
            ADD +
          </button>
        ) : (
          <div className="inline-flex items-center bg-[#008749] text-white rounded-[10px] overflow-hidden">
            <button
              type="button"
              onClick={() => decrementFromCart(product.id, defaultVar?.id ?? undefined)}
              className="px-2.5 py-1.5 hover:bg-[#006B39] font-semibold text-[13px] cursor-pointer"
              aria-label={`Decrease quantity of ${product.name}`}
            >
              -
            </button>
            <span className="px-2 font-semibold text-[13px] tabular-nums">{qty}</span>
            <button
              type="button"
              onClick={() => addToCart(product)}
              className="px-2.5 py-1.5 hover:bg-[#006B39] font-semibold text-[13px] cursor-pointer"
              aria-label={`Increase quantity of ${product.name}`}
            >
              +
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
