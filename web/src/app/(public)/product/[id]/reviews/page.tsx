'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, ChevronLeft, Star } from 'lucide-react';
import type { ProductDto, ReviewDto } from '@/shared/types';
import { customerApi } from '@/lib/api';

export default function ProductReviewsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [product, setProduct] = useState<ProductDto | null>(null);
  const [reviews, setReviews] = useState<ReviewDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      customerApi.getProductById(id),
      customerApi.get<{ success: true; reviews: ReviewDto[] }>(`/products/${id}/reviews`),
    ])
      .then(([pRes, rRes]) => {
        setProduct(pRes.product);
        setReviews(rRes.reviews);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="max-w-3xl mx-auto p-8 text-sm">Loading reviews...</div>;

  return (
    <main className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href={`/product/${id}`}
          className="p-2.5 rounded-full bg-white border border-card-border"
        >
          <ChevronLeft size={18} />
        </Link>
        <div>
          <h1 className="text-2xl font-black text-text-primary">
            {product?.name || 'Product'} Reviews
          </h1>
          <p className="text-xs text-text-secondary">
            Average Rating: {product?.ratingAvg ?? 0} ({product?.ratingCount ?? 0} reviews)
          </p>
        </div>
      </div>

      {reviews.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-card-border">
          <p className="text-sm text-text-secondary">No reviews yet.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((rev) => (
            <div key={rev.id} className="bg-white rounded-2xl p-6 border border-card-border">
              <div className="flex justify-between items-center mb-2">
                <span className="font-bold text-text-primary flex items-center gap-1.5">
                  <span>{rev.userName}</span>
                  {rev.isVerifiedPurchase && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#006B39] bg-[#EFFAF3] px-2 py-0.5 rounded-full">
                      <BadgeCheck size={12} /> Verified Buyer
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-1 text-xs font-bold text-yellow-600">
                  <Star size={14} className="fill-yellow-500 text-yellow-500" />
                  {rev.rating}
                </span>
              </div>
              <p className="text-sm text-text-secondary">{rev.comment}</p>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
