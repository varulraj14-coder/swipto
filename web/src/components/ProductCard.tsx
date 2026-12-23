'use client';

import React from 'react';
import Link from 'next/link';
import { Heart } from 'lucide-react';
import toast from 'react-hot-toast';
import type { ProductDto } from '@/shared/types';
import { customerApi, getProductImageUrl } from '@/lib/api';
import { useStore } from '@/providers/StoreProvider';
import { QuantitySelector } from '@/components/ui/QuantitySelector';

export function ProductCard({ product }: { product: ProductDto }) {
  const {
    user,
    isAuthenticated,
    cartItems,
    addToCart,
    decrementFromCart,
    toggleWishlistLocal,
  } = useStore();

  const defaultVar =
    product.variants && product.variants.length > 0
      ? (product.variants.find((v) => v.isDefault && v.isAvailable) ??
        product.variants.find((v) => v.isAvailable) ??
        product.variants[0])
      : null;
  const quantity = defaultVar
    ? (cartItems.find((i) => i.productId === product.id && (i.variantId ?? null) === defaultVar.id)?.quantity ?? 0)
    : cartItems.filter((i) => i.productId === product.id).reduce((s, i) => s + i.quantity, 0);
  const isWishlisted = user?.wishlistProductIds?.includes(product.id) ?? false;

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
    <article className="group bg-white rounded-2xl p-3.5 border border-card-border hover:border-[#C9BFB0] hover:-translate-y-0.5 hover:shadow-sm transition-all duration-150 relative flex flex-col justify-between h-full">
      {product.discountPercent && product.discountPercent > 0 ? (
        <span className="absolute top-2.5 left-2.5 z-10 bg-[#c75000] text-white text-[10px] font-extrabold px-2 py-0.5 rounded-md tracking-wide tabular-nums">
          {product.discountPercent}% OFF
        </span>
      ) : null}

      <button
        type="button"
        onClick={handleWishlist}
        aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
        aria-pressed={isWishlisted}
        className={`absolute top-2 right-2 z-10 w-10 h-10 rounded-full bg-white/95 border border-card-border flex items-center justify-center transition-colors cursor-pointer ${
          isWishlisted ? 'text-brand-primary' : 'text-text-secondary hover:text-brand-primary'
        }`}
      >
        <Heart size={16} fill={isWishlisted ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>

      <div>
        <Link
          href={`/product/${product.id}`}
          className="block mb-3 overflow-hidden rounded-xl aspect-square bg-white p-1.5"
        >
          <img
            src={getProductImageUrl(product.images[0])}
            alt={product.name}
            loading="lazy"
            className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-200"
            onError={(e) => {
              e.currentTarget.src = '/placeholder-product.svg';
            }}
          />
        </Link>

        <p className="text-[11px] font-semibold text-text-secondary uppercase tracking-wider truncate">
          {product.category?.name || 'Grocery'}
        </p>
        <Link href={`/product/${product.id}`} className="block mt-0.5">
          <h3 className="font-bold text-text-primary text-sm leading-snug line-clamp-2 min-h-[2.4rem] group-hover:text-brand-primary transition-colors">
            {product.name}
          </h3>
        </Link>
        <p className="text-xs font-medium text-text-secondary mt-1 mb-3 tabular-nums">
          {product.weight} {product.unit}
        </p>
      </div>

      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-surface-subtle/60 min-h-[46px]">
        <div className="flex flex-col tabular-nums">
          <span className="text-base font-extrabold text-text-primary leading-tight">
            ₹{product.price}
          </span>
          {product.mrp > product.price && (
            <span className="text-[11px] text-text-secondary line-through leading-tight">
              ₹{product.mrp}
            </span>
          )}
        </div>

        {product.stock <= 0 ? (
          <span className="text-[11px] font-bold text-[#C62828] bg-[#FDECEC] px-2.5 py-1.5 rounded-lg">
            Out of stock
          </span>
        ) : quantity === 0 ? (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              addToCart(product);
              toast.success(`${product.name} added`);
            }}
            aria-label={`Add ${product.name} to cart`}
            className="min-h-[38px] px-2 sm:px-4 py-1.5 bg-white border border-brand-primary text-brand-primary hover:bg-brand-primary hover:text-white rounded-xl text-xs font-bold uppercase tracking-wide transition-colors cursor-pointer"
          >
            Add
          </button>
        ) : (
          <QuantitySelector
            quantity={quantity}
            maxStock={defaultVar ? defaultVar.stock : product.stock}
            productName={product.name}
            onIncrement={() => addToCart(product)}
            onDecrement={() => decrementFromCart(product.id, defaultVar?.id ?? undefined)}
          />
        )}
      </div>
    </article>
  );
}
