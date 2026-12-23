'use client';

import React from 'react';
import { Minus, Plus } from 'lucide-react';

export function QuantitySelector({
  quantity,
  onIncrement,
  onDecrement,
  maxStock,
  productName,
  size = 'sm',
}: {
  quantity: number;
  onIncrement: () => void;
  onDecrement: () => void;
  maxStock?: number;
  productName?: string;
  size?: 'sm' | 'md';
}) {
  const isAtMax = typeof maxStock === 'number' && quantity >= maxStock;
  const btnSize = size === 'md' ? 'w-10 h-10' : 'w-9 h-9';

  return (
    <div
      role="group"
      aria-label={productName ? `Quantity controls for ${productName}` : 'Quantity controls'}
      className="inline-flex items-center bg-brand-primary rounded-xl overflow-hidden shadow-xs"
    >
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onDecrement();
        }}
        aria-label={productName ? `Decrease quantity of ${productName}` : 'Decrease quantity'}
        className={`${btnSize} flex items-center justify-center text-white hover:bg-brand-primary-hover active:scale-95 transition-colors cursor-pointer`}
      >
        <Minus size={14} strokeWidth={2.5} />
      </button>
      <span
        aria-live="polite"
        className="min-w-[24px] text-center text-xs font-extrabold text-white tabular-nums px-1"
      >
        {quantity}
      </span>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onIncrement();
        }}
        disabled={isAtMax}
        aria-label={productName ? `Increase quantity of ${productName}` : 'Increase quantity'}
        className={`${btnSize} flex items-center justify-center text-white hover:bg-brand-primary-hover active:scale-95 transition-colors disabled:opacity-40 cursor-pointer`}
      >
        <Plus size={14} strokeWidth={2.5} />
      </button>
    </div>
  );
}
