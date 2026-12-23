'use client';

import React from 'react';
import { Copy, Tag } from 'lucide-react';
import toast from 'react-hot-toast';
import type { ProductOfferDto, ProductOfferItem } from '@/shared/types';

export function ProductOffers({
  productOffers,
  legacyOffers,
}: {
  productOffers?: ProductOfferDto[];
  legacyOffers?: ProductOfferItem[];
}) {
  const hasStructured = productOffers && productOffers.length > 0;
  const hasLegacy = legacyOffers && legacyOffers.length > 0;

  if (!hasStructured && !hasLegacy) return null;

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success(`Coupon ${code} copied`);
    } catch {
      toast.error('Unable to copy code');
    }
  };

  return (
    <div className="bg-[#EFFAF3] border border-[#E8E8E8] rounded-[12px] p-3.5 flex flex-col gap-2">
      <p className="text-[14px] leading-[20px] font-semibold text-[#008749] flex items-center gap-1.5">
        <Tag size={16} />
        Available Offers
      </p>

      {hasStructured &&
        productOffers.map((offer, idx) => (
          <div
            key={offer.id ?? idx}
            className="flex flex-wrap items-center justify-between gap-2 text-[12px] leading-[16px] text-[#525252]"
          >
            <p className="min-w-0">
              • <span className="font-semibold text-[#161616]">{offer.title}</span>
              {offer.description ? ` — ${offer.description}` : ''}
              {offer.minOrderValue && offer.minOrderValue > 0
                ? ` (Min ₹${offer.minOrderValue})`
                : ''}
            </p>
            {offer.couponCode && (
              <button
                type="button"
                onClick={() => void copyCode(offer.couponCode!)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-white border border-dashed border-[#008749] text-[#006B39] font-bold tracking-wide cursor-pointer hover:bg-[#008749] hover:text-white transition-colors"
              >
                <span>{offer.couponCode}</span>
                <Copy size={11} />
              </button>
            )}
          </div>
        ))}

      {!hasStructured &&
        legacyOffers?.map((o, i) => (
          <p key={i} className="text-[12px] leading-[16px] text-[#525252]">
            • {o.text}
          </p>
        ))}
    </div>
  );
}
