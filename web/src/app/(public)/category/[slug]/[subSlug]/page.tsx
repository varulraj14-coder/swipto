import React from 'react';
import { CategoryPageClient } from '@/components/category/CategoryPageClient';

export default async function SubCategoryPage({
  params,
}: {
  params: Promise<{ slug: string; subSlug: string }>;
}) {
  const { slug, subSlug } = await params;
  return <CategoryPageClient slug={slug} subSlug={subSlug} />;
}
