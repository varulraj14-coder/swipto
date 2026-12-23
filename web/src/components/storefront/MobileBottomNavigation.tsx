'use client';

import React from 'react';
import Link from 'next/link';
import { Grid2X2, Home, ReceiptText, ShoppingCart } from 'lucide-react';
import { useStore } from '@/providers/StoreProvider';

export function MobileBottomNavigation({
  onOpenCart,
  forceMobile = false,
}: {
  onOpenCart?: () => void;
  forceMobile?: boolean;
}) {
  const { cartCount } = useStore();

  return (
    <nav
      aria-label="Mobile Navigation"
      className={`${
        forceMobile ? 'sticky bottom-0' : 'lg:hidden fixed bottom-0 left-0 right-0'
      } z-40 bg-white border-t border-[#E8E8E8] h-16 grid grid-cols-4`}
    >
      <Link
        href="/"
        className="flex flex-col items-center justify-center gap-0.5 text-[#008749] font-semibold"
      >
        <Home size={20} />
        <span className="text-[12px]">Home</span>
      </Link>
      <Link
        href="/category/all"
        className="flex flex-col items-center justify-center gap-0.5 text-[#737373] hover:text-[#008749]"
      >
        <Grid2X2 size={20} />
        <span className="text-[12px]">Categories</span>
      </Link>
      <Link
        href="/orders"
        className="flex flex-col items-center justify-center gap-0.5 text-[#737373] hover:text-[#008749]"
      >
        <ReceiptText size={20} />
        <span className="text-[12px]">Orders</span>
      </Link>
      <button
        type="button"
        onClick={onOpenCart}
        className="flex flex-col items-center justify-center gap-0.5 text-[#737373] hover:text-[#008749] relative cursor-pointer"
      >
        <ShoppingCart size={20} />
        <span className="text-[12px]">Cart</span>
        {cartCount > 0 && (
          <span className="absolute top-1.5 right-6 min-w-4 h-4 px-1 rounded-full bg-[#008749] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
            {cartCount}
          </span>
        )}
      </button>
    </nav>
  );
}
