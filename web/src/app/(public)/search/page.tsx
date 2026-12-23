'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { CatalogListingClient } from '@/components/CatalogListingClient';

function SearchInner() {
  const searchParams = useSearchParams();
  const q = searchParams.get('q') ?? '';
  return <CatalogListingClient key={q} searchQuery={q} />;
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <SearchInner />
    </Suspense>
  );
}
