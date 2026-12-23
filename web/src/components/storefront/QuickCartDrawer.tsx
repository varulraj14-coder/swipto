'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { ShoppingBag, X } from 'lucide-react';
import { useStore, getCartLineKey } from '@/providers/StoreProvider';
import { getProductImageUrl } from '@/lib/api';

export function QuickCartDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { cartItems, cartSubtotal, addToCart, decrementFromCart } = useStore();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#161616]/40 flex justify-end"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="My Cart"
    >
      <div
        className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#E8E8E8]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-[#E8E8E8] flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-semibold text-[#161616]">My Cart</h2>
            <p className="text-[12px] text-[#008749] font-semibold">Delivery in 10 minutes</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer"
            aria-label="Close cart"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
          {cartItems.length === 0 ? (
            <div className="my-auto text-center py-10 flex flex-col items-center gap-3">
              <ShoppingBag size={48} className="text-[#737373]" strokeWidth={1.5} />
              <p className="text-[16px] font-semibold text-[#161616]">Your cart is empty</p>
              <p className="text-[14px] text-[#737373]">
                Add groceries to get 10-minute delivery.
              </p>
            </div>
          ) : (
            cartItems.map((item) => (
              <div
                key={getCartLineKey(item.productId, item.variantId)}
                className="flex items-center gap-3 p-3 bg-white border border-[#E8E8E8] rounded-[12px]"
              >
                <img
                  src={getProductImageUrl(item.image)}
                  alt={item.name}
                  onError={(e) => {
                    e.currentTarget.src = '/placeholder-product.svg';
                  }}
                  className="w-14 h-14 object-cover rounded-[6px] bg-[#F7F8FA] shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold text-[#161616] truncate">{item.name}</p>
                  <p className="text-[12px] text-[#737373] tabular-nums">
                    {item.variantLabel || `${item.weight || ''} ${item.unit || ''}`.trim()} • ₹{item.price}
                  </p>
                </div>
                <div className="inline-flex items-center bg-[#008749] text-white rounded-[10px] overflow-hidden shrink-0">
                  <button
                    type="button"
                    onClick={() => decrementFromCart(item.productId, item.variantId ?? null)}
                    className="px-2.5 py-1 hover:bg-[#006B39] font-semibold text-[14px] cursor-pointer"
                    aria-label={`Decrease quantity of ${item.name}`}
                  >
                    -
                  </button>
                  <span className="px-2 font-semibold text-[14px] tabular-nums">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => addToCart(item)}
                    className="px-2.5 py-1 hover:bg-[#006B39] font-semibold text-[14px] cursor-pointer"
                    aria-label={`Increase quantity of ${item.name}`}
                  >
                    +
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="p-4 border-t border-[#E8E8E8] bg-[#F7F8FA] flex flex-col gap-3">
          {cartItems.length === 0 ? (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] font-semibold text-[14px] cursor-pointer"
            >
              Start Shopping
            </button>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-[14px] text-[#525252]">Subtotal</span>
                <span className="text-[16px] font-semibold text-[#161616] tabular-nums">
                  ₹{cartSubtotal}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/cart"
                  onClick={onClose}
                  className="py-2.5 text-center border border-[#008749] text-[#006B39] rounded-[10px] font-semibold text-[14px] hover:bg-[#EFFAF3]"
                >
                  View Cart
                </Link>
                <Link
                  href="/checkout"
                  onClick={onClose}
                  className="py-2.5 text-center bg-[#008749] text-white rounded-[10px] font-semibold text-[14px] hover:bg-[#006B39]"
                >
                  Checkout →
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
