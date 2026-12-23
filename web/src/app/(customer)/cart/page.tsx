'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Minus, Plus, ShoppingBag, Ticket, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { BUSINESS_POLICY } from '@/shared/constants';
import type { ProductDto } from '@/shared/types';
import { customerApi, getProductImageUrl } from '@/lib/api';
import { useStore, getCartLineKey } from '@/providers/StoreProvider';
import { ProductCard } from '@/components/ProductCard';

export default function CartPage() {
  const router = useRouter();
  const {
    isAuthenticated,
    cartItems,
    cartSubtotal,
    appliedCoupon,
    setAppliedCoupon,
    addToCart,
    decrementFromCart,
    removeFromCart,
    totals,
  } = useStore();

  const [couponCode, setCouponCode] = useState(appliedCoupon?.code ?? '');
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [related, setRelated] = useState<ProductDto[]>([]);

  const threshold = BUSINESS_POLICY.FREE_DELIVERY_THRESHOLD_RUPEES;
  const remainingForFree = Math.max(0, threshold - cartSubtotal);
  const freeProgress = Math.min(100, (cartSubtotal / threshold) * 100);

  useEffect(() => {
    const firstId = cartItems[0]?.productId;
    (async () => {
      try {
        if (firstId) {
          const res = await customerApi.getRelatedProducts(firstId);
          setRelated(res.products);
        } else {
          const res = await customerApi.getProducts({ limit: 6 });
          setRelated(res.products);
        }
      } catch {
        setRelated([]);
      }
    })();
  }, [cartItems[0]?.productId]);

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    if (!isAuthenticated) {
      toast.error('Please login to apply coupons');
      router.push('/login');
      return;
    }
    setValidatingCoupon(true);
    try {
      const res = await customerApi.post<{
        success: true;
        code: string;
        discount: number;
        discountPaise: number;
      }>('/coupons/validate', {
        code: couponCode.trim().toUpperCase(),
        orderAmount: cartSubtotal,
        productIds: [...new Set(cartItems.map((i) => i.productId))],
      });
      setAppliedCoupon({
        code: res.code,
        discountRupees: res.discount,
        discountPaise: res.discountPaise,
      });
      toast.success(`Coupon ${res.code} applied! Saved ₹${res.discount}`);
    } catch (err) {
      setAppliedCoupon(null);
      toast.error((err as Error).message || 'Invalid coupon code');
    } finally {
      setValidatingCoupon(false);
    }
  };

  if (cartItems.length === 0) {
    return (
      <main className="max-w-7xl mx-auto px-4 py-16 text-center">
        <div className="w-28 h-28 bg-brand-bg-light rounded-full flex items-center justify-center mx-auto mb-6">
          <ShoppingBag size={44} className="text-brand-primary" />
        </div>
        <h1 className="text-3xl font-black text-text-primary mb-2">
          Your cart is empty
        </h1>
        <p className="text-sm text-text-secondary mb-8">
          Explore our fresh categories and add items to get started.
        </p>
        <Link href="/" className="btn-primary px-8">
          Start Shopping
        </Link>

        {related.length > 0 && (
          <div className="mt-16 text-left">
            <h2 className="text-xl font-extrabold text-text-primary mb-6">
              Frequently Bought Items
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {related.slice(0, 6).map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl md:text-3xl font-black text-text-primary">
          Shopping Cart ({cartItems.length} items)
        </h1>
        <div className="bg-white p-3.5 rounded-2xl border border-card-border min-w-[280px]">
          <div className="flex justify-between text-xs font-bold mb-1.5">
            <span className="text-text-secondary">
              {totals.deliveryCharge === 0
                ? 'Free Delivery Unlocked!'
                : `Add ₹${remainingForFree} more for FREE delivery`}
            </span>
            <span className="text-brand-primary">
              {Math.round(freeProgress)}%
            </span>
          </div>
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-brand-primary transition-all"
              style={{ width: `${freeProgress}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          {cartItems.map((item) => {
            const lineKey = getCartLineKey(item.productId, item.variantId);
            return (
            <div
              key={lineKey}
              className="bg-white rounded-2xl p-4 md:p-5 border border-card-border shadow-sm flex flex-wrap items-center gap-3"
            >
              <img
                src={getProductImageUrl(item.image)}
                alt={item.name}
                className="w-20 h-20 rounded-xl object-cover bg-gray-50 border border-gray-100"
              />
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-text-primary truncate">
                  {item.name}
                </h3>
                <p className="text-xs text-text-secondary">
                  {item.variantLabel || `${item.weight || ''} ${item.unit || ''}`.trim()} • ₹{item.price} / unit
                </p>
                <p className="text-base font-black text-text-primary mt-1">
                  ₹{item.price * item.quantity}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center bg-gray-50 rounded-xl p-1 border border-gray-100">
                  <button
                    type="button"
                    onClick={() => decrementFromCart(item.productId, item.variantId ?? null)}
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="w-8 text-center font-bold text-sm">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => addToCart(item)}
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => removeFromCart(item.productId, item.variantId ?? null)}
                  aria-label="Remove item"
                  className="p-2 text-gray-400 hover:text-red-500"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            </div>
            );
          })}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 self-start w-full">
          <Link href="/offers" className="shop-pill">
            View offers & coupons →
          </Link>
          <div className="bg-white rounded-2xl p-6 border border-card-border shadow-sm space-y-4">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-text-secondary">
              <Ticket size={16} className="text-brand-primary" />
              <span>Coupons & Offers</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="Enter code (e.g. SWIFTOO50)"
                className="input-field py-2.5"
              />
              <button
                type="button"
                disabled={validatingCoupon}
                onClick={handleApplyCoupon}
                className="px-4 py-2.5 bg-navy-dark text-white rounded-xl text-xs font-bold"
              >
                {validatingCoupon ? '...' : 'Apply'}
              </button>
            </div>
            {appliedCoupon && (
              <div className="flex items-center justify-between text-xs bg-green-50 text-green-700 px-3 py-2 rounded-xl font-bold">
                <span>
                  {appliedCoupon.code} applied (-₹{appliedCoupon.discountRupees}
                  )
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponCode('');
                  }}
                  className="underline"
                >
                  Remove
                </button>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl p-6 border border-card-border shadow-sm space-y-3 text-sm">
            <h2 className="font-black text-text-primary text-base mb-2">
              Bill Summary
            </h2>
            <div className="flex justify-between text-text-secondary">
              <span>Item Total</span>
              <span className="font-bold text-text-primary">
                ₹{totals.subtotal}
              </span>
            </div>
            {totals.discount > 0 && (
              <div className="flex justify-between text-green-600 font-bold">
                <span>Coupon Discount</span>
                <span>-₹{totals.discount}</span>
              </div>
            )}
            <div className="flex justify-between text-text-secondary">
              <span>Delivery Fee</span>
              <span className="font-bold text-text-primary">
                {totals.deliveryCharge === 0
                  ? 'FREE'
                  : `₹${totals.deliveryCharge}`}
              </span>
            </div>
            <div className="flex justify-between text-text-secondary">
              <span>Handling & GST (5%)</span>
              <span className="font-bold text-text-primary">
                ₹{totals.taxAmount}
              </span>
            </div>
            <div className="border-t border-gray-100 pt-3 flex justify-between items-center">
              <span className="font-black text-text-primary">Grand Total</span>
              <span className="text-xl font-black text-brand-primary">
                ₹{totals.total}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!isAuthenticated) {
                  toast.error('Please login to continue');
                  router.push('/login?redirect=/checkout');
                  return;
                }
                router.push('/checkout');
              }}
              className="btn-primary w-full mt-3 py-3.5 text-sm uppercase tracking-wider"
            >
              Proceed to Checkout
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
}
