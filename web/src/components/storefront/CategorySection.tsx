'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { CategoriesConfigDto, CmsCategoryItemDto } from '@/shared/storefront-types';
import { CircularCategoryCard } from './CircularCategoryCard';

export function CategorySection({
  categories,
  config,
  forceMobile = false,
}: {
  categories: CmsCategoryItemDto[];
  config: CategoriesConfigDto;
  forceMobile?: boolean;
}) {
  if (!categories.length) return null;

  return (
    <section aria-labelledby="cat-heading" className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h2
          id="cat-heading"
          className="text-[20px] sm:text-[24px] leading-[32px] tracking-[-0.2px] font-bold text-[#161616]"
        >
          {config.title || 'Shop by Category'}
        </h2>
        <Link
          href={config.seeAllLink || '/category/all'}
          className="text-[14px] font-semibold text-[#006B39] hover:underline flex items-center gap-0.5"
        >
          <span>{config.seeAllText || 'View All'}</span>
          <ChevronRight size={17} aria-hidden="true" />
        </Link>
      </div>
      <div
        className={`grid gap-x-4 gap-y-6 ${
          forceMobile
            ? 'grid-cols-3'
            : 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-6'
        }`}
      >
        {categories.slice(0, config.defaultCount || 12).map((cat) => (
          <CircularCategoryCard key={cat.categoryId} category={cat} />
        ))}
      </div>
    </section>
  );
}
