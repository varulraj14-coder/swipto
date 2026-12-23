'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import { customerApi } from '@/lib/api';
import type { OrderDto } from '@/shared/types';

const REASONS = [
  'Ordered by mistake',
  'Incorrect delivery address',
  'Delivery taking too long',
  'Want to change products',
  'Payment issue',
  'Other',
];

interface CancelOrderModalProps {
  open: boolean;
  onClose: () => void;
  orderId: string;
  onCancelled: (order: OrderDto) => void;
}

export function CancelOrderModal({ open, onClose, orderId, onCancelled }: CancelOrderModalProps) {
  const [reason, setReason] = useState(REASONS[0]);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const res = await customerApi.patch<{ success: true; order: OrderDto }>(
        `/orders/${orderId}/cancel`,
        { reason, note: note.trim() || undefined },
      );
      toast.success('Order cancelled');
      onCancelled(res.order);
      onClose();
    } catch (err) {
      toast.error((err as Error).message || 'Could not cancel order');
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
      aria-label="Cancel Order"
    >
      <div
        className="bg-white border border-[#E8E8E8] rounded-[16px] p-6 max-w-md w-full flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-semibold text-[#161616]">Cancel Order</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cancel modal"
            className="w-8 h-8 rounded-full hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-xs text-[#525252]">
          Please tell us why you&apos;d like to cancel this order. Prepaid refunds are initiated through the payment provider after cancellation.
        </p>

        <div className="flex flex-col gap-2">
          {REASONS.map((r) => (
            <label
              key={r}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-[10px] border text-sm cursor-pointer ${
                reason === r
                  ? 'border-[#008749] bg-[#EFFAF3] text-[#006B39] font-semibold'
                  : 'border-[#E8E8E8] text-[#525252]'
              }`}
            >
              <input
                type="radio"
                name="cancel-reason"
                checked={reason === r}
                onChange={() => setReason(r)}
                className="text-[#008749]"
              />
              {r}
            </label>
          ))}
        </div>

        <textarea
          rows={2}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional details..."
          className="p-3 border border-[#E8E8E8] bg-[#F7F8FA] rounded-[10px] text-sm focus:outline-none focus:border-[#008749]"
        />

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-[10px] border border-[#E8E8E8] text-sm font-semibold text-[#525252] cursor-pointer"
          >
            Keep Order
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConfirm()}
            className="flex-1 py-2.5 rounded-[10px] bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
          >
            {submitting ? 'Cancelling…' : 'Confirm Cancel'}
          </button>
        </div>
      </div>
    </div>
  );
}
