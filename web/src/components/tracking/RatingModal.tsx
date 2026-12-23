'use client';

import React, { useState } from 'react';
import { Star, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { customerApi } from '@/lib/api';
import type { OrderRatingDto } from '@/shared/types';

const FEEDBACK_TAGS = [
  'Fast delivery',
  'Friendly delivery partner',
  'Good packaging',
  'Polite behaviour',
  'Late delivery',
  'Damaged packaging',
];

interface RatingModalProps {
  open: boolean;
  onClose: () => void;
  orderId: string;
  onSubmitted: (rating: OrderRatingDto) => void;
}

export function RatingModal({ open, onClose, orderId, onSubmitted }: RatingModalProps) {
  const [stars, setStars] = useState(5);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const toggleTag = (tag: string) => {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const res = await customerApi.post<{ success: true; rating: OrderRatingDto }>(
        `/orders/${orderId}/rating`,
        { stars, tags, comment: comment.trim() || null },
      );
      toast.success('Thank you for your feedback!');
      onSubmitted(res.rating);
      onClose();
    } catch (err) {
      toast.error((err as Error).message || 'Could not submit rating');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#161616]/40 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Rate Your Delivery"
    >
      <div
        className="bg-white border border-[#E8E8E8] rounded-[16px] p-6 max-w-md w-full flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-semibold text-[#161616]">Rate Your Delivery</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rating modal"
            className="w-8 h-8 rounded-full hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex justify-center gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setStars(n)}
              aria-label={`Rate ${n} star${n > 1 ? 's' : ''}`}
              className="p-1 cursor-pointer transition-transform hover:scale-110"
            >
              <Star
                size={34}
                className={
                  n <= stars ? 'text-[#FFD600] fill-[#FFD600]' : 'text-[#E8E8E8] fill-transparent'
                }
              />
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 justify-center">
          {FEEDBACK_TAGS.map((tag) => {
            const active = tags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className={`px-3 py-1.5 rounded-full text-[12px] border cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#EFFAF3] border-[#008749] text-[#006B39] font-semibold'
                    : 'bg-white border-[#E8E8E8] text-[#525252]'
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>

        <textarea
          rows={3}
          maxLength={1000}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Share feedback on product freshness & delivery..."
          className="p-3 border border-[#E8E8E8] bg-[#F7F8FA] rounded-[10px] text-[14px] text-[#161616] focus:outline-none focus:border-[#008749]"
        />

        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleSubmit()}
          className="py-2.5 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] text-[14px] font-semibold cursor-pointer disabled:opacity-60"
        >
          {submitting ? 'Submitting…' : 'Submit Feedback'}
        </button>
      </div>
    </div>
  );
}
