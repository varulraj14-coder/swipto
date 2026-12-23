'use client';

import React from 'react';
import Link from 'next/link';

export function TrackingHeader() {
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
        <div className="flex items-center gap-3">
          <Link
            href="/orders"
            className="text-[14px] font-semibold text-[#008749] hover:underline"
          >
            My Orders
          </Link>
          <Link
            href="/"
            className="px-4 py-2 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] text-[14px] font-semibold transition-colors"
          >
            Shop More
          </Link>
        </div>
      </div>
    </header>
  );
}
