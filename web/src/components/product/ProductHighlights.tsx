'use client';

import React from 'react';
import {
  BadgeCheck,
  Clock,
  Globe,
  Leaf,
  Package,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Star,
  Truck,
  Zap,
} from 'lucide-react';
import type { ProductHighlightDto } from '@/shared/types';

export const HIGHLIGHT_ICONS = [
  { key: 'verified', label: 'Verified', Icon: BadgeCheck },
  { key: 'ac_unit', label: 'Cold / Storage', Icon: Snowflake },
  { key: 'eco', label: 'Fresh / Eco', Icon: Leaf },
  { key: 'public', label: 'Origin', Icon: Globe },
  { key: 'bolt', label: 'Fast / Power', Icon: Zap },
  { key: 'inventory_2', label: 'Pack / Weight', Icon: Package },
  { key: 'schedule', label: 'Shelf Life', Icon: Clock },
  { key: 'shield', label: 'Safety / Warranty', Icon: ShieldCheck },
  { key: 'local_shipping', label: 'Delivery', Icon: Truck },
  { key: 'sparkles', label: 'Quality', Icon: Sparkles },
  { key: 'star', label: 'Top Rated', Icon: Star },
] as const;

const ICON_MAP = new Map<string, React.ComponentType<{ size?: number; className?: string }>>(
  HIGHLIGHT_ICONS.map((h) => [h.key, h.Icon]),
);

export function ProductHighlights({
  items,
}: {
  items: ProductHighlightDto[];
}) {
  if (!items.length) return null;

  return (
    <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-5">
      <h2 className="text-[16px] leading-[22px] font-semibold text-[#161616] mb-3">
        Product Highlights
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {items.slice(0, 4).map((item, idx) => {
          const Icon = ICON_MAP.get(item.icon) ?? BadgeCheck;
          return (
            <div
              key={item.id ?? `${item.label}-${idx}`}
              className="p-3 rounded-[12px] bg-[#F7F8FA] border border-[#E8E8E8] flex flex-col gap-1"
            >
              <Icon size={20} className="text-[#008749]" />
              <span className="text-[12px] leading-[16px] text-[#737373] truncate">
                {item.label}
              </span>
              <span className="text-[14px] leading-[20px] font-semibold text-[#161616] break-words">
                {item.value}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
