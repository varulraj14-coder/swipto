'use client';

import React from 'react';
import Link from 'next/link';
import type { FooterSettingsDto } from '@/shared/storefront-types';
import { getMediaUrl } from '@/lib/api';

export function StorefrontFooter({
  config,
  forceMobile = false,
}: {
  config: FooterSettingsDto;
  forceMobile?: boolean;
}) {
  return (
    <footer className="bg-white border-t border-[#E8E8E8] mt-8">
      <div
        className={`max-w-[1320px] mx-auto px-4 ${
          forceMobile
            ? 'py-8 grid grid-cols-2 gap-6'
            : 'lg:px-6 py-10 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-8'
        }`}
      >
        <div
          className={`${
            forceMobile ? 'col-span-2' : 'col-span-2 md:col-span-4 lg:col-span-2'
          } flex flex-col gap-3`}
        >
          <Link href="/" className="flex items-center w-fit" aria-label={config.brandName || 'Swipto Home'}>
            <img
              src={config.logoUrl ? getMediaUrl(config.logoUrl) : '/images/brand/swipto-logo.png'}
              alt={config.brandName || 'swipto'}
              className="h-8 lg:h-9 w-auto object-contain block"
            />
          </Link>
          <p className="text-[14px] leading-[20px] text-[#525252] max-w-sm">
            {config.description}
          </p>
          {(config.contactEmail || config.contactPhone) && (
            <p className="text-[12px] text-[#737373]">
              {[config.contactEmail, config.contactPhone].filter(Boolean).join(' • ')}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {(config.paymentBadges || []).map((badge) => (
              <span
                key={badge}
                className="px-2.5 py-1 rounded-[6px] bg-[#F7F8FA] border border-[#E8E8E8] text-[12px] text-[#525252]"
              >
                {badge}
              </span>
            ))}
          </div>
          {config.socialLinks?.length > 0 && (
            <div className="flex flex-wrap gap-3 pt-1">
              {config.socialLinks.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[12px] font-semibold text-[#006B39] hover:underline"
                >
                  {s.label}
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="text-[16px] leading-[22px] font-semibold text-[#161616] mb-1">
            Useful Links
          </h3>
          {(config.usefulLinks || []).map((l) => (
            <Link
              key={l.label + l.href}
              href={l.href}
              className="text-[14px] text-[#525252] hover:text-[#008749]"
            >
              {l.label}
            </Link>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="text-[16px] leading-[22px] font-semibold text-[#161616] mb-1">
            Popular Categories
          </h3>
          {(config.popularCategories || []).map((l) => (
            <Link
              key={l.label + l.href}
              href={l.href}
              className="text-[14px] text-[#525252] hover:text-[#008749]"
            >
              {l.label}
            </Link>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="text-[16px] leading-[22px] font-semibold text-[#161616] mb-1">
            Customer Support
          </h3>
          {(config.supportLinks || []).map((l) => (
            <Link
              key={l.label + l.href}
              href={l.href}
              className="text-[14px] text-[#525252] hover:text-[#008749]"
            >
              {l.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="border-t border-[#E8E8E8]">
        <div
          className={`max-w-[1320px] mx-auto px-4 lg:px-6 py-4 flex flex-col ${
            forceMobile ? '' : 'sm:flex-row'
          } items-center justify-between gap-2`}
        >
          <p className="text-[12px] text-[#737373]">{config.copyrightText}</p>
          {config.legalText && <p className="text-[12px] text-[#737373]">{config.legalText}</p>}
        </div>
      </div>
    </footer>
  );
}
