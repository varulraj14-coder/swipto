'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import type { CategoryPageSettingsDto } from '@/shared/types';

export interface CategoryFilterState {
  pricePreset: string;
  minDiscount: number;
  inStockOnly: boolean;
}

export function CategoryFilterDrawer({
  open,
  onClose,
  value,
  onChange,
  onApply,
  onReset,
  settings,
}: {
  open: boolean;
  onClose: () => void;
  value: CategoryFilterState;
  onChange: (next: CategoryFilterState) => void;
  onApply: () => void;
  onReset: () => void;
  settings?: CategoryPageSettingsDto | null;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const pricePresets = settings?.pricePresets ?? [
    { key: 'all', label: 'All Prices' },
    { key: 'under50', label: 'Under ₹50' },
    { key: 'under150', label: 'Under ₹150' },
    { key: 'above150', label: '₹150 & Above' },
  ];
  const discPresets = settings?.discountPresets ?? [0, 10, 20];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#161616]/40 flex justify-end"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Filter Products"
    >
      <div
        className="w-full max-w-sm bg-white h-full flex flex-col border-l border-[#E8E8E8] p-5 gap-5 overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E8E8E8] pb-3">
          <h2 className="text-[16px] font-semibold text-[#161616]">Filter Products</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer"
            aria-label="Close filter drawer"
          >
            <X size={19} />
          </button>
        </div>

        <div>
          <h3 className="text-[14px] font-semibold text-[#161616] mb-2.5">Price Range</h3>
          <div className="flex flex-col gap-2 text-[14px] text-[#161616]">
            {pricePresets.map((preset) => (
              <label key={preset.key} className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="priceFilter"
                  value={preset.key}
                  checked={value.pricePreset === preset.key}
                  onChange={() => onChange({ ...value, pricePreset: preset.key })}
                  className="text-[#008749] accent-[#008749] focus:ring-[#008749]"
                />
                <span>{preset.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-[14px] font-semibold text-[#161616] mb-2.5">Minimum Discount</h3>
          <div className="flex flex-col gap-2 text-[14px] text-[#161616]">
            {discPresets.map((d) => (
              <label key={d} className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="discFilter"
                  value={d}
                  checked={value.minDiscount === d}
                  onChange={() => onChange({ ...value, minDiscount: d })}
                  className="text-[#008749] accent-[#008749] focus:ring-[#008749]"
                />
                <span>{d === 0 ? 'Any Discount' : `${d}% OFF or more`}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <h3 className="text-[14px] font-semibold text-[#161616] mb-2.5">
            Dietary &amp; Availability
          </h3>
          <label className="flex items-center gap-2.5 text-[14px] text-[#161616] cursor-pointer">
            <input
              type="checkbox"
              checked={value.inStockOnly}
              onChange={(e) => onChange({ ...value, inStockOnly: e.target.checked })}
              className="rounded text-[#008749] accent-[#008749] focus:ring-[#008749]"
            />
            <span>In Stock Only</span>
          </label>
        </div>

        <div className="mt-auto grid grid-cols-2 gap-3 pt-4 border-t border-[#E8E8E8]">
          <button
            type="button"
            onClick={onReset}
            className="py-2.5 border border-[#E8E8E8] rounded-[10px] font-semibold text-[14px] text-[#161616] hover:bg-[#F7F8FA] cursor-pointer"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => {
              onApply();
              onClose();
            }}
            className="py-2.5 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] font-semibold text-[14px] cursor-pointer"
          >
            Apply Filters
          </button>
        </div>
      </div>
    </div>
  );
}
