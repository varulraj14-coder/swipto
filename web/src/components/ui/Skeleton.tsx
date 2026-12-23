import React from 'react';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-xl bg-surface-subtle/80 ${className}`}
    />
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="bg-white rounded-2xl p-3.5 border border-card-border flex flex-col justify-between h-full">
      <div>
        <Skeleton className="aspect-square w-full rounded-xl mb-3" />
        <Skeleton className="h-3 w-16 mb-2" />
        <Skeleton className="h-4 w-full mb-1.5" />
        <Skeleton className="h-3 w-20 mb-3" />
      </div>
      <div className="flex items-center justify-between pt-2 border-t border-surface-subtle/60">
        <Skeleton className="h-5 w-14" />
        <Skeleton className="h-9 w-20 rounded-xl" />
      </div>
    </div>
  );
}
