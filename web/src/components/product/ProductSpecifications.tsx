'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { ProductSpecificationDto } from '@/shared/types';

export function ProductSpecifications({
  specs,
}: {
  specs: ProductSpecificationDto[];
}) {
  const [expanded, setExpanded] = useState(false);

  if (!specs.length) return null;

  const initialRows = specs.slice(0, 4);
  const extraRows = specs.slice(4);

  return (
    <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col gap-3">
      <h2 className="text-[16px] leading-[22px] font-semibold text-[#161616]">
        Product Information
      </h2>
      <div className="divide-y divide-[#E8E8E8] text-[14px] leading-[20px]">
        {initialRows.map((row, idx) => (
          <div
            key={row.id ?? `${row.label}-${idx}`}
            className="py-2.5 flex justify-between gap-4"
          >
            <span className="text-[#737373] shrink-0">{row.label}</span>
            <span className="text-[#161616] text-right max-w-md break-words">
              {row.value}
            </span>
          </div>
        ))}
        {expanded &&
          extraRows.map((row, idx) => (
            <div
              key={row.id ?? `extra-${row.label}-${idx}`}
              className="py-2.5 flex justify-between gap-4"
            >
              <span className="text-[#737373] shrink-0">{row.label}</span>
              <span className="text-[#161616] text-right max-w-md break-words">
                {row.value}
              </span>
            </div>
          ))}
      </div>

      {extraRows.length > 0 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="self-start text-[14px] leading-[20px] font-semibold text-[#008749] hover:text-[#006B39] flex items-center gap-1 cursor-pointer"
        >
          <span>{expanded ? 'Show Less' : 'View More Details'}</span>
          {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
      )}
    </div>
  );
}
