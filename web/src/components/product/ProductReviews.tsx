'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, Star } from 'lucide-react';
import toast from 'react-hot-toast';
import type { ReviewDto } from '@/shared/types';
import { customerApi } from '@/lib/api';

export function ProductReviews({
  productId,
  initialReviews,
  ratingAvg,
  ratingCount,
  isAuthenticated,
  onReviewSubmitted,
}: {
  productId: string;
  initialReviews: ReviewDto[];
  ratingAvg: number;
  ratingCount: number;
  isAuthenticated: boolean;
  onReviewSubmitted: (review: ReviewDto, rating: { avg: number; count: number }) => void;
}) {
  const [reviews, setReviews] = useState<ReviewDto[]>(initialReviews);
  const [canReview, setCanReview] = useState(false);
  const [hasReviewed, setHasReviewed] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setReviews(initialReviews);
  }, [initialReviews]);

  useEffect(() => {
    if (!isAuthenticated) {
      setCanReview(false);
      setHasReviewed(false);
      return;
    }
    customerApi
      .get<{ success: true; canReview: boolean; hasReviewed: boolean }>(
        `/products/${productId}/can-review`,
      )
      .then((res) => {
        setCanReview(res.canReview);
        setHasReviewed(res.hasReviewed);
      })
      .catch(() => {
        setCanReview(false);
      });
  }, [isAuthenticated, productId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (comment.trim().length < 2) {
      toast.error('Please write a short review');
      return;
    }
    setSubmitting(true);
    try {
      const res = await customerApi.post<{
        success: true;
        review: ReviewDto;
        rating: { avg: number; count: number };
      }>(`/products/${productId}/review`, { rating, comment: comment.trim() });
      setReviews((prev) => [res.review, ...prev]);
      setCanReview(false);
      setHasReviewed(true);
      setComment('');
      onReviewSubmitted(res.review, res.rating);
      toast.success('Thank you! Your review has been posted.');
    } catch (err) {
      toast.error((err as Error).message || 'Could not submit review');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 lg:p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[20px] leading-[28px] font-bold text-[#161616]">
            Customer Reviews
          </h2>
          {ratingCount > 0 ? (
            <p className="inline-flex items-center gap-1.5 text-[14px] text-[#525252] mt-1 tabular-nums">
              <Star size={16} className="text-[#FFD600] fill-[#FFD600]" />
              <span className="font-bold text-[#161616]">{ratingAvg.toFixed(1)}</span>
              <span>based on {ratingCount} {ratingCount === 1 ? 'review' : 'reviews'}</span>
            </p>
          ) : (
            <p className="text-[13px] text-[#737373] mt-1">
              No customer ratings yet. Only verified purchasers can submit reviews.
            </p>
          )}
        </div>
        {reviews.length > 0 && (
          <Link
            href={`/product/${productId}/reviews`}
            className="text-[13px] font-semibold text-[#008749] hover:text-[#006B39]"
          >
            View All Reviews →
          </Link>
        )}
      </div>

      {canReview && (
        <form
          onSubmit={handleSubmit}
          className="bg-[#F7F8FA] border border-[#E8E8E8] rounded-[12px] p-4 space-y-3"
        >
          <p className="text-[14px] font-semibold text-[#161616]">
            Write a Verified Review
          </p>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                className="p-1 cursor-pointer"
              >
                <Star
                  size={22}
                  className={
                    star <= rating
                      ? 'text-[#FFD600] fill-[#FFD600]'
                      : 'text-[#D4D4D4]'
                  }
                />
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            required
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share what you liked about the quality, freshness, or packaging..."
            className="w-full rounded-[10px] border border-[#E8E8E8] bg-white px-3 py-2 text-[14px] text-[#161616] focus:outline-none focus:border-[#008749]"
          />
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] font-semibold text-[14px] cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Review'}
          </button>
        </form>
      )}

      {!canReview && isAuthenticated && hasReviewed && (
        <p className="text-[13px] font-semibold text-[#006B39] bg-[#EFFAF3] px-3.5 py-2 rounded-[10px] w-fit">
          You have already submitted a review for this product.
        </p>
      )}

      {reviews.length === 0 ? (
        <p className="text-[14px] text-[#737373]">
          Be the first verified buyer to review this product.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reviews.map((rev) => (
            <article
              key={rev.id}
              className="p-4 rounded-[12px] bg-[#F7F8FA] border border-[#E8E8E8] flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[14px] font-semibold text-[#161616] flex items-center gap-1.5">
                    <span>{rev.userName}</span>
                    {rev.isVerifiedPurchase && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#006B39] bg-[#EFFAF3] px-2 py-0.5 rounded-full">
                        <BadgeCheck size={12} /> Verified Buyer
                      </span>
                    )}
                  </p>
                  <p className="text-[12px] text-[#737373]">
                    {new Date(rev.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-white border border-[#E8E8E8] text-[12px] font-bold text-[#161616] tabular-nums">
                  <Star size={12} className="text-[#FFD600] fill-[#FFD600]" />
                  {rev.rating}
                </span>
              </div>
              <p className="text-[14px] leading-[20px] text-[#525252]">{rev.comment}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
