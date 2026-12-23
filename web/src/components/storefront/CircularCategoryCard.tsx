'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { CmsCategoryItemDto } from '@/shared/storefront-types';
import { getMediaUrl } from '@/lib/api';

function resolveCategorySrc(src: string): string {
  if (src.startsWith('/')) return src;
  return getMediaUrl(src);
}

export function CircularCategoryCard({ category }: { category: CmsCategoryItemDto }) {
  const [imgFailed, setImgFailed] = useState(false);
  const label = category.displayName || category.name;
  const alt = category.imageAlt?.trim() || label;

  return (
    <Link
      href={`/category/${category.slug}`}
      className="group flex flex-col items-center text-center gap-2.5 min-w-0"
    >
      <div className="w-24 h-24 sm:w-28 sm:h-28 lg:w-[120px] lg:h-[120px] rounded-full bg-white border border-[#E8E8E8] group-hover:border-[#008749] group-hover:shadow-sm overflow-hidden flex items-center justify-center transition-all duration-200 shrink-0">
        {category.image && !imgFailed ? (
          <img
            src={resolveCategorySrc(category.image)}
            alt={alt}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-200"
          />
        ) : (
          <div className="w-full h-full bg-[#EFFAF3] flex items-center justify-center text-[#006B39] text-lg font-extrabold">
            {label.slice(0, 2).toUpperCase()}
          </div>
        )}
      </div>
      <span className="text-[13px] leading-[17px] text-[#161616] font-semibold line-clamp-2 break-words max-w-[130px] group-hover:text-[#006B39] transition-colors">
        {label}
      </span>
    </Link>
  );
}
