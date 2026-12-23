'use client';

import React, { use } from 'react';
import { ProductDetailsClient } from '@/components/product/ProductDetailsClient';

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <ProductDetailsClient id={id} />;
}
