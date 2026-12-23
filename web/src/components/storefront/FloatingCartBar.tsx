'use client';

import React from 'react';
import Link from 'next/link';
import { ShoppingBag } from 'lucide-react';
import { useStore } from '@/providers/StoreProvider';

export function FloatingCartBar({ forceMobile = false }: { forceMobile?: boolean }) {
  const { cartCount, cartSubtotal } = useStore();
  if (cartCount <= 0) return null;

  return (
    <div
      className={`${
        forceMobile ? '' : 'lg:hidden'
      } fixed bottom-[68px] left-4 right-4 z-30 bg-[#008749] text-white rounded-[12px] px-4 py-2.5 flex items-center justify-between shadow-lg`}
    >
      <div className="flex items-center gap-2.5">
        <span className="w-8 h-8 rounded-[10px] bg-[#006B39] flex items-center justify-center">
          <ShoppingBag size={18} />
        </span>
        <div>
          <p className="text-[14px] font-semibold tabular-nums leading-tight">
            {cartCount} {cartCount === 1 ? 'item' : 'items'}
          </p>
          <p className="text-[12px] text-[#EFFAF3] tabular-nums leading-tight">₹{cartSubtotal}</p>
        </div>
      </div>
      <Link
        href="/cart"
        className="px-3.5 py-1.5 bg-white text-[#008749] rounded-[10px] font-semibold text-[13px]"
      >
        View Cart →
      </Link>
    </div>
  );
}
