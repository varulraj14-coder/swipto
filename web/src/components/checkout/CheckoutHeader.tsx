'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight, Lock } from 'lucide-react';

export function CheckoutHeader({ step }: { step: 'checkout' | 'payment' }) {
  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#E8E8E8]">
      <div className="max-w-[1320px] mx-auto px-4 lg:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2 shrink-0" aria-label="Swipto Home">
          <img
            src="/images/brand/swipto-logo.png"
            alt="swipto"
            className="h-8 sm:h-9 w-auto object-contain block"
          />
        </Link>

        <nav
          aria-label="Checkout progress"
          className="hidden md:flex items-center gap-2.5 text-xs"
        >
          <Link href="/cart" className="text-[#008749] font-semibold hover:underline">
            Cart
          </Link>
          <ChevronRight size={15} className="text-[#737373]" aria-hidden="true" />
          <Link
            href="/checkout"
            className={
              step === 'checkout'
                ? 'px-3 py-1 rounded-full bg-[#EFFAF3] text-[#006B39] font-bold'
                : 'text-[#008749] font-semibold hover:underline'
            }
          >
            Checkout
          </Link>
          <ChevronRight size={15} className="text-[#737373]" aria-hidden="true" />
          <span
            className={
              step === 'payment'
                ? 'px-3 py-1 rounded-full bg-[#EFFAF3] text-[#006B39] font-bold'
                : 'text-[#737373] font-medium'
            }
          >
            Payment
          </span>
        </nav>

        <div className="flex items-center gap-1.5 text-[#008749] text-xs font-semibold shrink-0">
          <Lock size={15} aria-hidden="true" />
          <span>Secure Checkout</span>
        </div>
      </div>
    </header>
  );
}
