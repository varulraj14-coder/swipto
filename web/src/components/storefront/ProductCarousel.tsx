'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { HydratedSectionDto } from '@/shared/storefront-types';
import { StorefrontProductCard } from './StorefrontProductCard';

export function ProductCarousel({
  section,
  forceMobile = false,
}: {
  section: HydratedSectionDto;
  forceMobile?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement>(null);

  if (!section.products?.length) return null;

  const scroll = (dir: -1 | 1) => {
    trackRef.current?.scrollBy({ left: dir * 480, behavior: 'smooth' });
  };

  return (
    <section
      aria-labelledby={`sec-${section.id}`}
      style={section.bgColor ? { backgroundColor: section.bgColor } : undefined}
      className={`flex flex-col gap-4 ${section.bgColor ? 'p-4 rounded-[16px] border border-[#E8E8E8]' : ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2
            id={`sec-${section.id}`}
            className="text-[20px] sm:text-[24px] leading-[32px] tracking-[-0.2px] font-bold text-[#161616] truncate"
          >
            {section.title}
          </h2>
          {section.subtitle && (
            <p className="text-[13px] text-[#525252] mt-0.5 truncate">{section.subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!forceMobile && (
            <>
              <button
                type="button"
                onClick={() => scroll(-1)}
                className="hidden sm:inline-flex w-8 h-8 rounded-full bg-white border border-[#E8E8E8] items-center justify-center hover:border-[#008749] cursor-pointer"
                aria-label={`Previous ${section.title}`}
              >
                <ChevronLeft size={17} />
              </button>
              <button
                type="button"
                onClick={() => scroll(1)}
                className="hidden sm:inline-flex w-8 h-8 rounded-full bg-white border border-[#E8E8E8] items-center justify-center hover:border-[#008749] cursor-pointer"
                aria-label={`Next ${section.title}`}
              >
                <ChevronRight size={17} />
              </button>
            </>
          )}
          {section.seeAllLink && (
            <Link
              href={section.seeAllLink}
              className="text-[14px] font-semibold text-[#006B39] hover:underline ml-1 whitespace-nowrap"
            >
              {section.seeAllText || 'See All'}
            </Link>
          )}
        </div>
      </div>

      <div
        ref={trackRef}
        className={`grid grid-flow-col gap-4 overflow-x-auto no-scrollbar scroll-smooth pb-1 ${
          forceMobile ? 'auto-cols-[46%]' : 'auto-cols-[44%] sm:auto-cols-[24%] lg:auto-cols-[15.6%]'
        }`}
      >
        {section.products.map((product) => (
          <StorefrontProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
}
