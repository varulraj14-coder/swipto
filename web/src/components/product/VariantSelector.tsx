'use client';

import React from 'react';
import type { ProductVariantDto } from '@/shared/types';

export function VariantSelector({
  variants,
  selectedId,
  onSelect,
}: {
  variants: ProductVariantDto[];
  selectedId: string | null;
  onSelect: (variant: ProductVariantDto) => void;
}) {
  if (!variants.length) return null;

  return (
    <div>
      <p className="text-[14px] leading-[20px] font-semibold text-[#161616] mb-2">
        Select Pack Size
      </p>
      <div className="flex flex-wrap gap-2.5">
        {variants.map((v) => {
          const isSelected = v.id === selectedId;
          const outOfStock = !v.isAvailable || v.stock <= 0;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelect(v)}
              aria-pressed={isSelected}
              className={`px-4 py-2 rounded-[10px] border text-left transition-colors cursor-pointer min-w-[96px] ${
                isSelected
                  ? 'bg-[#EFFAF3] border-[#008749] text-[#006B39] font-semibold'
                  : outOfStock
                    ? 'bg-[#F7F8FA] border-[#E8E8E8] text-[#737373] opacity-75'
                    : 'bg-white border-[#E8E8E8] text-[#161616] hover:border-[#008749]/60'
              }`}
            >
              <span className="block text-[14px] leading-[20px] font-semibold">
                {v.packSize}
                {v.unit ? ` ${v.unit}` : ''}
              </span>
              <span className="flex items-center gap-1.5 text-[12px] leading-[16px] tabular-nums">
                <span>₹{v.price}</span>
                {v.mrp > v.price && (
                  <span className="line-through text-[#737373]">₹{v.mrp}</span>
                )}
                {outOfStock && (
                  <span className="text-[10px] font-bold text-[#DC2626]">Out</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
