'use client';

import React from 'react';
import { Ticket } from 'lucide-react';
import toast from 'react-hot-toast';
import type { HydratedSectionDto } from '@/shared/storefront-types';
import { useStore } from '@/providers/StoreProvider';
import { getMediaUrl } from '@/lib/api';

export function PromotionalBanner({ section }: { section: HydratedSectionDto }) {
  const { setAppliedCoupon, cartSubtotal } = useStore();

  // Automatically hide expired/invalid coupon promotions if a coupon was linked!
  if ((section.couponId || section.couponCode) && !section.coupon) {
    return null;
  }

  const code = section.coupon?.code || section.couponCode;

  const handleCopyApply = async () => {
    if (!code || !section.coupon) return;
    try {
      await navigator.clipboard?.writeText(code);
    } catch {
      // Clipboard optional
    }
    const subtotalPaise = Math.round(cartSubtotal * 100);
    if (subtotalPaise >= section.coupon.minOrderPaise) {
      const rawDiscount =
        section.coupon.discountType === 'PERCENTAGE'
          ? Math.round((subtotalPaise * section.coupon.discountValue) / 100)
          : Math.round(section.coupon.discountValue * 100);
      const capped = section.coupon.maxDiscountPaise
        ? Math.min(rawDiscount, section.coupon.maxDiscountPaise)
        : rawDiscount;
      setAppliedCoupon({
        code: section.coupon.code,
        discountPaise: capped,
        discountRupees: capped / 100,
      });
      toast.success(`Coupon ${code} copied & applied!`);
    } else {
      toast.success(`Coupon ${code} copied! Min order ₹${section.coupon.minOrderPaise / 100}.`);
    }
  };

  if (section.bannerImage && !section.title) {
    return (
      <section aria-label={section.internalName} className="rounded-[16px] overflow-hidden">
        <img
          src={getMediaUrl(section.bannerImage)}
          alt={section.internalName}
          className="w-full h-auto object-cover"
        />
      </section>
    );
  }

  return (
    <section
      aria-label={section.title}
      style={{
        backgroundColor: section.bgColor || '#006B39',
        color: section.textColor || '#FFFFFF',
      }}
      className="rounded-[16px] p-6 lg:px-10 lg:py-6 flex flex-col md:flex-row items-center justify-between gap-4"
    >
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-full bg-[#FFD600] text-[#161616] flex items-center justify-center shrink-0">
          <Ticket size={24} aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-[20px] sm:text-[24px] leading-[32px] tracking-[-0.2px] font-bold">
            {section.title}
          </h2>
          {section.subtitle && (
            <p className="text-[14px] leading-[20px] text-[#EFFAF3] mt-0.5">{section.subtitle}</p>
          )}
        </div>
      </div>

      {code && (
        <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
          <div className="px-4 py-2 rounded-[10px] bg-[#FFD600] text-[#161616] font-semibold text-[14px] tracking-wide">
            Use Code: {code}
          </div>
          <button
            type="button"
            onClick={() => void handleCopyApply()}
            className="px-4 py-2 rounded-[10px] bg-white text-[#006B39] hover:bg-[#EFFAF3] font-semibold text-[14px] transition-colors cursor-pointer"
          >
            {section.buttonText || 'Copy & Apply'}
          </button>
        </div>
      )}
    </section>
  );
}
