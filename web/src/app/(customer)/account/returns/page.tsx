'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { RotateCcw, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { customerApi, getMediaUrl } from '@/lib/api';
import type { ReturnRequestDto } from '@/shared/types';

interface EligibleOrder {
  id: string;
  orderNumber: string;
  totalAmount: number;
  paymentMethod: string;
  deliveredAt: string;
  items: Array<{
    id: string;
    productId: string;
    productName: string;
    variantLabel?: string | null;
    quantity: number;
    alreadyReturnedQty: number;
    remainingReturnableQty: number;
    unitPricePaise: number;
  }>;
}

interface ReturnPolicy {
  returnWindowHours: number;
  allowReplacement: boolean;
  evidenceRequiredReasons: string[];
  returnReasons: string[];
  codRefundMethod: string;
  refundProcessingText: string;
}

type ReturnFilter = 'All' | 'Pending' | 'Refunded';

function ReturnsContent() {
  const sp = useSearchParams();
  const initialOrderId = sp.get('orderId') || '';

  const [policy, setPolicy] = useState<ReturnPolicy | null>(null);
  const [eligibleOrders, setEligibleOrders] = useState<EligibleOrder[]>([]);
  const [returns, setReturns] = useState<ReturnRequestDto[]>([]);
  const [filter, setFilter] = useState<ReturnFilter>('All');
  const [loading, setLoading] = useState(true);

  const [orderId, setOrderId] = useState(initialOrderId);
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>({});
  const [reason, setReason] = useState('');
  const [resolution, setResolution] = useState<'REFUND' | 'REPLACEMENT'>('REFUND');
  const [comments, setComments] = useState('');
  const [evidenceUrls, setEvidenceUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [polRes, eligRes, retRes] = await Promise.all([
        customerApi.get<{ success: true; policy: ReturnPolicy }>('/returns/policy'),
        customerApi.get<{ success: true; orders: EligibleOrder[] }>('/returns/eligible-orders'),
        customerApi.get<{ success: true; returns: ReturnRequestDto[] }>('/returns'),
      ]);
      setPolicy(polRes.policy);
      setReason((prev) => prev || polRes.policy.returnReasons[0] || 'Damaged product');
      const elig = eligRes.orders ?? [];
      setEligibleOrders(elig);
      setOrderId((prev) => {
        if (prev && elig.some((o) => o.id === prev)) return prev;
        return elig[0]?.id ?? '';
      });
      setReturns(retRes.returns ?? []);
    } catch (err) {
      toast.error((err as Error).message || 'Could not load returns data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeOrder = eligibleOrders.find((o) => o.id === orderId) ?? null;
  const evidenceRequired = Boolean(
    policy?.evidenceRequiredReasons.some((r) => r.toLowerCase() === reason.toLowerCase()),
  );

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await customerApi.post<{ success: true; url: string }>('/account/upload', fd);
      setEvidenceUrls((prev) => [...prev, res.url].slice(0, 5));
      toast.success('Evidence uploaded');
    } catch (err) {
      toast.error((err as Error).message || 'Upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;
    const items = activeOrder.items
      .filter((it) => (selectedQty[it.id] ?? 0) > 0)
      .map((it) => ({ orderItemId: it.id, quantity: selectedQty[it.id] }));

    if (items.length === 0) {
      toast.error('Select at least one item quantity to return.');
      return;
    }
    if (evidenceRequired && evidenceUrls.length === 0) {
      toast.error(`Please attach a photo for "${reason}".`);
      return;
    }

    setSubmitting(true);
    try {
      await customerApi.post('/returns', {
        orderId: activeOrder.id,
        reason,
        resolution,
        comments: comments.trim() || null,
        evidenceUrls,
        items,
      });
      toast.success('Return request submitted for review');
      setSelectedQty({});
      setComments('');
      setEvidenceUrls([]);
      await loadAll();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to submit return request');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = returns.filter((r) => {
    if (filter === 'All') return true;
    if (filter === 'Refunded') return r.status === 'REFUND_COMPLETED';
    return !['REFUND_COMPLETED', 'REJECTED', 'REFUND_FAILED', 'REPLACEMENT_DELIVERED'].includes(
      r.status,
    );
  });

  const getStageIndex = (status: string) => {
    if (status === 'SUBMITTED' || status === 'UNDER_REVIEW') return 1;
    if (status === 'APPROVED' || status === 'REPLACEMENT_PROCESSING') return 2;
    if (status === 'REFUND_INITIATED' || status === 'REPLACEMENT_DISPATCHED') return 3;
    if (status === 'REFUND_COMPLETED' || status === 'REPLACEMENT_DELIVERED') return 4;
    return 0;
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-5">
        <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
          Returns &amp; Refunds
        </h1>
        <p className="text-[14px] text-[#737373] mt-1">
          Request a refund or replacement for eligible delivered orders and track review progress.
          {policy ? ` Return window: ${policy.returnWindowHours} hours from delivery.` : ''}
        </p>
      </div>

      {/* Return Request Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col gap-4"
      >
        <h2 className="text-[16px] font-semibold text-[#161616]">
          Start a New Return / Refund Request
        </h2>

        {eligibleOrders.length === 0 ? (
          <p className="text-[14px] text-[#737373]">
            {loading
              ? 'Checking eligible orders…'
              : 'You have no delivered orders within the active return window right now.'}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1">
                <span className="text-[14px] font-semibold text-[#161616]">
                  1. Select Eligible Order
                </span>
                <select
                  value={orderId}
                  onChange={(e) => {
                    setOrderId(e.target.value);
                    setSelectedQty({});
                  }}
                  className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
                >
                  {eligibleOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      #{o.orderNumber} — ₹{o.totalAmount.toFixed(0)} ({o.paymentMethod})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[14px] font-semibold text-[#161616]">2. Select Reason</span>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
                >
                  {(policy?.returnReasons ?? ['Damaged product', 'Missing item', 'Wrong product delivered', 'Expired product', 'Poor quality']).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {activeOrder && (
              <div>
                <p className="text-[14px] font-semibold text-[#161616] mb-2">
                  3. Select Items &amp; Return Quantities
                </p>
                <div className="divide-y divide-[#E8E8E8] border border-[#E8E8E8] rounded-[10px]">
                  {activeOrder.items
                    .filter((it) => it.remainingReturnableQty > 0)
                    .map((it) => (
                      <div
                        key={it.id}
                        className="p-3 flex items-center justify-between gap-3 text-[14px]"
                      >
                        <div>
                          <p className="font-semibold text-[#161616]">
                            {it.productName}
                            {it.variantLabel ? ` (${it.variantLabel})` : ''}
                          </p>
                          <p className="text-[12px] text-[#737373] tabular-nums">
                            ₹{(it.unitPricePaise / 100).toFixed(2)} each • Max returnable:{' '}
                            {it.remainingReturnableQty}
                          </p>
                        </div>
                        <select
                          aria-label={`Quantity to return for ${it.productName}`}
                          value={selectedQty[it.id] ?? 0}
                          onChange={(e) =>
                            setSelectedQty((prev) => ({
                              ...prev,
                              [it.id]: Number(e.target.value),
                            }))
                          }
                          className="px-2.5 py-1.5 border border-[#E8E8E8] rounded-[8px] text-[14px]"
                        >
                          {Array.from({ length: it.remainingReturnableQty + 1 }).map((_, n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4">
              <span className="text-[14px] font-semibold text-[#161616]">
                4. Preferred Resolution:
              </span>
              <label className="flex items-center gap-2 text-[14px] cursor-pointer">
                <input
                  type="radio"
                  name="res"
                  checked={resolution === 'REFUND'}
                  onChange={() => setResolution('REFUND')}
                  className="text-[#008749] focus:ring-[#008749]"
                />
                Refund
              </label>
              {policy?.allowReplacement !== false && (
                <label className="flex items-center gap-2 text-[14px] cursor-pointer">
                  <input
                    type="radio"
                    name="res"
                    checked={resolution === 'REPLACEMENT'}
                    onChange={() => setResolution('REPLACEMENT')}
                    className="text-[#008749] focus:ring-[#008749]"
                  />
                  Replacement
                </label>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="text-[14px] font-semibold text-[#161616] block mb-1.5">
                  5. Evidence Photos {evidenceRequired ? <span className="text-[#DC2626]">*</span> : '(Optional)'}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-dashed border-[#008749] text-[#006B39] rounded-[10px] text-[13px] font-semibold cursor-pointer hover:bg-[#EFFAF3]">
                    <Upload size={14} />
                    {uploading ? 'Uploading…' : 'Upload Photo'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => void handleUpload(e)}
                    />
                  </label>
                  {evidenceUrls.map((u, i) => (
                    <img
                      key={i}
                      src={getMediaUrl(u)}
                      alt="Evidence"
                      className="w-11 h-11 rounded-[6px] object-cover border border-[#E8E8E8]"
                    />
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="text-[14px] font-semibold text-[#161616]">6. Comments</span>
                <textarea
                  rows={2}
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder="Describe the issue with the selected item(s)…"
                  className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
                />
              </label>
            </div>

            {policy?.refundProcessingText && (
              <p className="text-[12px] text-[#737373] bg-[#F7F8FA] p-3 rounded-[10px] border border-[#E8E8E8]">
                {policy.refundProcessingText}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="self-start px-6 py-2.5 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] text-[14px] font-semibold cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Submitting…' : 'Submit Return Request'}
            </button>
          </>
        )}
      </form>

      {/* Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {(['All', 'Pending', 'Refunded'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setFilter(t)}
            className={`px-4 py-2 rounded-full text-[14px] font-semibold shrink-0 cursor-pointer ${
              filter === t
                ? 'bg-[#008749] text-white'
                : 'bg-white border border-[#E8E8E8] text-[#525252]'
            }`}
          >
            {t === 'All' ? 'All Requests' : t}
          </button>
        ))}
      </div>

      {/* Returns History */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-10 text-center flex flex-col items-center gap-2">
          <RotateCcw size={32} className="text-[#008749]/50" />
          <p className="text-[16px] font-semibold text-[#161616]">No return requests yet</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((r) => {
            const stage = getStageIndex(r.status);
            const rejected = r.status === 'REJECTED' || r.status === 'REFUND_FAILED';
            return (
              <article
                key={r.id}
                className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col gap-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E8E8E8]">
                  <div>
                    <span className="text-[14px] font-semibold text-[#161616] tabular-nums">
                      {r.requestNumber}
                    </span>
                    <span className="text-[12px] text-[#737373] ml-2">
                      Order #{r.orderNumber}
                    </span>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-[12px] font-bold ${
                      rejected
                        ? 'bg-[#FEF2F2] text-[#DC2626]'
                        : 'bg-[#EFFAF3] text-[#006B39]'
                    }`}
                  >
                    {r.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-[14px] font-semibold text-[#161616]">
                      {r.items.map((it) => `${it.productName} × ${it.quantity}`).join(', ')}
                    </p>
                    <p className="text-[12px] text-[#737373]">
                      Reason: {r.reason} • Resolution: {r.resolution}
                      {r.refundDestination ? ` • ${r.refundDestination}` : ''}
                    </p>
                    {r.refundReference && (
                      <p className="text-[12px] text-[#006B39] font-semibold mt-0.5 tabular-nums">
                        Refund Ref: {r.refundReference}
                      </p>
                    )}
                    {r.rejectionReason && (
                      <p className="text-[12px] text-[#DC2626] font-semibold mt-1">
                        Rejection reason: {r.rejectionReason}
                      </p>
                    )}
                  </div>
                  <p className="text-[16px] font-semibold text-[#008749] tabular-nums shrink-0">
                    ₹{r.refundAmount.toFixed(2)}
                  </p>
                </div>

                {!rejected && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-center text-[12px]">
                    {['1. Submitted', '2. Approved', '3. Initiated', '4. Completed'].map(
                      (lbl, i) => (
                        <div
                          key={lbl}
                          className={`p-2 rounded-[6px] font-semibold ${
                            stage >= i + 1
                              ? 'bg-[#EFFAF3] text-[#006B39]'
                              : 'bg-[#F7F8FA] text-[#737373]'
                          }`}
                        >
                          {lbl}
                        </div>
                      ),
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ReturnsPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-8 text-sm text-[#737373]">
          Loading Returns &amp; Refunds…
        </div>
      }
    >
      <ReturnsContent />
    </Suspense>
  );
}
