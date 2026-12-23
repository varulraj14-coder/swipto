import React from 'react';

type BadgeTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral' | 'info';

const TONE_CLASSES: Record<BadgeTone, string> = {
  brand: 'bg-brand-bg-light text-brand-primary border-[#F2C7BE]',
  success: 'bg-[#E6F4EC] text-[#0F7D45] border-[#BBE2CB]',
  warning: 'bg-[#FFF3E0] text-[#C25E00] border-[#F5D2A3]',
  danger: 'bg-[#FDECEC] text-[#C62828] border-[#F5C0C0]',
  info: 'bg-[#E8F2FC] text-[#1D5E9A] border-[#C0DBF5]',
  neutral: 'bg-surface-subtle text-text-secondary border-card-border',
};

export function Badge({
  tone = 'neutral',
  className = '',
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide border ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
