'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, ShoppingBag } from 'lucide-react';
import { useStore } from '@/providers/StoreProvider';

export function StickyCartBar() {
  const pathname = usePathname();
  const { cartCount, cartSubtotal } = useStore();

  if (cartCount === 0 || pathname === '/cart' || pathname === '/checkout') {
    return null;
  }

  return (
    <div className="fixed bottom-20 md:bottom-6 left-4 right-4 md:left-auto md:right-8 z-40">
      <Link
        href="/cart"
        className="flex items-center justify-between gap-6 bg-brand-primary hover:bg-brand-primary-hover text-white px-4 py-3 rounded-2xl shadow-lg border border-white/10 transition-colors min-h-[52px]"
      >
        <div className="flex items-center gap-3">
          <div className="bg-white/15 p-2 rounded-xl">
            <ShoppingBag size={18} aria-hidden="true" />
          </div>
          <div className="tabular-nums">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/85 leading-none">
              {cartCount} {cartCount === 1 ? 'Item' : 'Items'}
            </p>
            <p className="text-base font-extrabold leading-tight mt-0.5">₹{cartSubtotal}</p>
          </div>
        </div>
        <div className="flex items-center gap-1 font-bold text-sm">
          <span>View Cart</span>
          <ChevronRight size={17} aria-hidden="true" />
        </div>
      </Link>
    </div>
  );
}
