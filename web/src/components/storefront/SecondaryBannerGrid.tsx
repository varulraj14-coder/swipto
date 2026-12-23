'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { CmsBannerItemDto } from '@/shared/storefront-types';
import { getMediaUrl } from '@/lib/api';
import { destination } from '@/lib/placements';

function resolveImg(src: string | null | undefined): string {
  const trimmed = src?.trim() || '';
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  return getMediaUrl(trimmed);
}

function isExternalHttps(url: string): boolean {
  return /^https:\/\/[^\s\\]+$/i.test(url);
}

export function SecondaryBannerGrid({
  banners,
  forceMobile = false,
}: {
  banners: CmsBannerItemDto[];
  forceMobile?: boolean;
}) {
  const [failedIds, setFailedIds] = useState<Set<string>>(() => new Set());

  const valid = banners
    .filter((b) => Boolean(b.image?.trim()) && !failedIds.has(b.id))
    .slice(0, 3);

  if (valid.length === 0) return null;

  const markFailed = (id: string) => {
    setFailedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  return (
    <section
      aria-label="Promotional Offers"
      className={`grid ${
        forceMobile ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'
      } gap-4 items-stretch`}
    >
      {valid.map((b) => {
        const href = destination(b.link);
        const desktopSrc = resolveImg(b.image);
        const mobileSrc = resolveImg(b.mobileImage || b.image);
        const alt = b.altText?.trim() || b.internalName?.trim() || 'Promotional offer';
        const external = isExternalHttps(href);

        const media = (
          <picture className="block w-full aspect-[429/180]">
            {!forceMobile && mobileSrc && mobileSrc !== desktopSrc && (
              <source media="(max-width: 767px)" srcSet={mobileSrc} />
            )}
            <img
              src={forceMobile ? mobileSrc : desktopSrc}
              alt={alt}
              loading="lazy"
              decoding="async"
              onError={() => markFailed(b.id)}
              className="w-full h-full object-cover block select-none"
              draggable={false}
            />
          </picture>
        );

        if (external) {
          return (
            <a
              key={b.id}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={alt}
              className="block w-full rounded-[16px] overflow-hidden leading-none focus-visible:outline-2 focus-visible:outline-[#008749] focus-visible:outline-offset-2"
            >
              {media}
            </a>
          );
        }

        return (
          <Link
            key={b.id}
            href={href}
            aria-label={alt}
            className="block w-full rounded-[16px] overflow-hidden leading-none focus-visible:outline-2 focus-visible:outline-[#008749] focus-visible:outline-offset-2"
          >
            {media}
          </Link>
        );
      })}
    </section>
  );
}
