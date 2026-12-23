'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Lock, Plus, Send, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminApi, getMediaUrl } from '@/lib/api';
import type { FaqItemDto, ReturnRequestDto, SupportTicketDto } from '@/shared/types';

export default function AdminRequestsPage() {
  const [tab, setTab] = useState<'tickets' | 'returns' | 'faqs'>('tickets');

  // Support Tickets
  const [tickets, setTickets] = useState<SupportTicketDto[]>([]);
  const [ticketReply, setTicketReply] = useState<Record<string, string>>({});
  const [internalFlag, setInternalFlag] = useState<Record<string, boolean>>({});
  const [ticketFilter, setTicketFilter] = useState('ALL');

  // Returns
  const [returns, setReturns] = useState<ReturnRequestDto[]>([]);
  const [refundRef, setRefundRef] = useState<Record<string, string>>({});
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});

  // FAQs
  const [faqs, setFaqs] = useState<FaqItemDto[]>([]);
  const [faqForm, setFaqForm] = useState({
    category: 'Order Issues',
    question: '',
    answer: '',
    sortOrder: 0,
  });

  const loadAll = useCallback(async () => {
    try {
      const [tRes, rRes, fRes] = await Promise.all([
        adminApi.get<{ success: true; tickets: SupportTicketDto[] }>(
          `/admin/support/tickets?status=${ticketFilter}`,
        ),
        adminApi.get<{ success: true; returns: ReturnRequestDto[] }>('/admin/returns'),
        adminApi.get<{ success: true; faqs: FaqItemDto[] }>('/admin/faqs'),
      ]);
      setTickets(tRes.tickets ?? []);
      setReturns(rRes.returns ?? []);
      setFaqs(fRes.faqs ?? []);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load support data');
    }
  }, [ticketFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const updateTicket = async (
    id: string,
    patch: { status?: string; priority?: string },
  ) => {
    try {
      await adminApi.patch(`/admin/support/tickets/${id}`, patch);
      toast.success('Ticket updated');
      await loadAll();
    } catch (err) {
      toast.error((err as Error).message || 'Update failed');
    }
  };

  const replyTicket = async (id: string) => {
    const msg = ticketReply[id]?.trim();
    if (!msg) return;
    try {
      await adminApi.post(`/admin/support/tickets/${id}/messages`, {
        message: msg,
        isInternal: Boolean(internalFlag[id]),
      });
      setTicketReply((p) => ({ ...p, [id]: '' }));
      toast.success(internalFlag[id] ? 'Private internal note saved' : 'Reply sent to customer');
      await loadAll();
    } catch (err) {
      toast.error((err as Error).message || 'Reply failed');
    }
  };

  const updateReturn = async (
    id: string,
    patch: Record<string, unknown>,
  ) => {
    try {
      await adminApi.patch(`/admin/returns/${id}`, patch);
      toast.success('Return request updated');
      await loadAll();
    } catch (err) {
      toast.error((err as Error).message || 'Return update failed');
    }
  };

  const createFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.post('/admin/faqs', { ...faqForm, isActive: true });
      setFaqForm({ category: 'Order Issues', question: '', answer: '', sortOrder: 0 });
      toast.success('FAQ created');
      await loadAll();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to create FAQ');
    }
  };

  const deleteFaq = async (id: string) => {
    try {
      await adminApi.delete(`/admin/faqs/${id}`);
      toast.success('FAQ deleted');
      await loadAll();
    } catch (err) {
      toast.error((err as Error).message || 'Delete failed');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['tickets', `Support Tickets (${tickets.length})`],
            ['returns', `Returns & Refunds (${returns.length})`],
            ['faqs', `FAQs (${faqs.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-xl text-sm font-bold cursor-pointer ${
              tab === key
                ? 'bg-[#008749] text-white'
                : 'bg-white border border-[#E8E8E8] text-[#525252]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Support Tickets */}
      {tab === 'tickets' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {['ALL', 'OPEN', 'IN_PROGRESS', 'AWAITING_CUSTOMER', 'RESOLVED', 'CLOSED'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setTicketFilter(st)}
                className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                  ticketFilter === st
                    ? 'bg-[#EFFAF3] text-[#006B39] border border-[#008749]'
                    : 'bg-white border border-[#E8E8E8] text-[#525252]'
                }`}
              >
                {st.replace(/_/g, ' ')}
              </button>
            ))}
          </div>

          {tickets.length === 0 ? (
            <div className="bg-white border border-[#E8E8E8] rounded-2xl p-8 text-center text-sm text-[#737373]">
              No support tickets found.
            </div>
          ) : (
            tickets.map((t) => (
              <div
                key={t.id}
                className="bg-white border border-[#E8E8E8] rounded-2xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-extrabold text-[#161616] tabular-nums">
                      {t.ticketNumber} • {t.subject}
                    </p>
                    <p className="text-xs text-[#737373]">
                      {t.customer?.name} ({t.customer?.email}) • {t.category}
                      {t.orderNumber ? ` • Order #${t.orderNumber}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={t.priority}
                      onChange={(e) => void updateTicket(t.id, { priority: e.target.value })}
                      className="px-2.5 py-1 border border-[#E8E8E8] rounded-lg text-xs font-bold"
                    >
                      <option value="LOW">LOW</option>
                      <option value="NORMAL">NORMAL</option>
                      <option value="HIGH">HIGH</option>
                      <option value="URGENT">URGENT</option>
                    </select>
                    <select
                      value={t.status}
                      onChange={(e) => void updateTicket(t.id, { status: e.target.value })}
                      className="px-2.5 py-1 border border-[#008749] bg-[#EFFAF3] text-[#006B39] rounded-lg text-xs font-bold"
                    >
                      <option value="OPEN">OPEN</option>
                      <option value="IN_PROGRESS">IN PROGRESS</option>
                      <option value="AWAITING_CUSTOMER">AWAITING CUSTOMER</option>
                      <option value="RESOLVED">RESOLVED</option>
                      <option value="CLOSED">CLOSED</option>
                    </select>
                  </div>
                </div>

                <p className="text-sm text-[#525252]">{t.description}</p>
                {t.attachments.length > 0 && (
                  <div className="flex gap-2 flex-wrap">
                    {t.attachments.map((u, i) => (
                      <img
                        key={i}
                        src={getMediaUrl(u)}
                        alt="Attachment"
                        className="w-14 h-14 rounded-lg object-cover border border-[#E8E8E8]"
                      />
                    ))}
                  </div>
                )}

                {t.messages.length > 0 && (
                  <div className="space-y-2 border-t border-[#E8E8E8] pt-3">
                    {t.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-2.5 rounded-xl text-xs ${
                          m.isInternal
                            ? 'bg-[#FFFBE6] border border-[#F5E066] text-[#161616]'
                            : m.senderRole === 'ADMIN'
                              ? 'bg-[#EFFAF3] text-[#161616]'
                              : 'bg-[#F7F8FA] text-[#161616]'
                        }`}
                      >
                        <p className="font-bold flex items-center gap-1">
                          {m.isInternal && <Lock size={11} className="text-[#FF6B00]" />}
                          {m.senderName} ({m.isInternal ? 'INTERNAL NOTE — hidden from customer' : m.senderRole})
                        </p>
                        <p className="mt-0.5">{m.message}</p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E8E8E8]">
                  <input
                    type="text"
                    placeholder={
                      internalFlag[t.id]
                        ? 'Write private internal note (never shown to customer)…'
                        : 'Reply to customer…'
                    }
                    value={ticketReply[t.id] || ''}
                    onChange={(e) => setTicketReply((p) => ({ ...p, [t.id]: e.target.value }))}
                    className="flex-1 min-w-[200px] px-3 py-2 border border-[#E8E8E8] rounded-xl text-xs"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#525252] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(internalFlag[t.id])}
                      onChange={(e) =>
                        setInternalFlag((p) => ({ ...p, [t.id]: e.target.checked }))
                      }
                      className="rounded border-[#E8E8E8]"
                    />
                    Internal note
                  </label>
                  <button
                    type="button"
                    onClick={() => void replyTicket(t.id)}
                    className="px-3.5 py-2 bg-[#008749] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Send size={12} /> Send
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2: Returns & Refunds */}
      {tab === 'returns' && (
        <div className="space-y-4">
          {returns.length === 0 ? (
            <div className="bg-white border border-[#E8E8E8] rounded-2xl p-8 text-center text-sm text-[#737373]">
              No return requests yet.
            </div>
          ) : (
            returns.map((r) => (
              <div
                key={r.id}
                className="bg-white border border-[#E8E8E8] rounded-2xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-[#161616] tabular-nums">
                      {r.requestNumber} • Order #{r.orderNumber}
                    </p>
                    <p className="text-xs text-[#737373]">
                      {r.customer?.name} • Reason: {r.reason} • {r.resolution}
                    </p>
                    <p className="text-xs text-[#525252] mt-1">
                      Items: {r.items.map((it) => `${it.productName} × ${it.quantity}`).join(', ')}
                    </p>
                    {r.comments && <p className="text-xs italic text-[#737373] mt-0.5">&ldquo;{r.comments}&rdquo;</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-base font-extrabold text-[#008749] tabular-nums">
                      ₹{r.refundAmount.toFixed(2)}
                    </p>
                    <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-[#EFFAF3] text-[#006B39] text-xs font-bold">
                      {r.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                </div>

                {r.evidenceUrls.length > 0 && (
                  <div className="flex gap-2 flex-wrap">
                    {r.evidenceUrls.map((u, i) => (
                      <img
                        key={i}
                        src={getMediaUrl(u)}
                        alt="Evidence"
                        className="w-16 h-16 rounded-lg object-cover border border-[#E8E8E8]"
                      />
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E8E8E8]">
                  <input
                    type="text"
                    placeholder="Refund reference ID"
                    value={refundRef[r.id] ?? r.refundReference ?? ''}
                    onChange={(e) => setRefundRef((p) => ({ ...p, [r.id]: e.target.value }))}
                    className="px-3 py-1.5 border border-[#E8E8E8] rounded-lg text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Rejection reason (if rejecting)"
                    value={rejectReason[r.id] ?? r.rejectionReason ?? ''}
                    onChange={(e) => setRejectReason((p) => ({ ...p, [r.id]: e.target.value }))}
                    className="px-3 py-1.5 border border-[#E8E8E8] rounded-lg text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => void updateReturn(r.id, { status: 'APPROVED' })}
                    className="px-3 py-1.5 bg-[#EFFAF3] text-[#006B39] border border-[#008749] rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void updateReturn(r.id, {
                        status: 'REFUND_INITIATED',
                        refundReference: refundRef[r.id] || undefined,
                      })
                    }
                    className="px-3 py-1.5 bg-[#008749] text-white rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Initiate Refund
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void updateReturn(r.id, {
                        status: 'REFUND_COMPLETED',
                        refundReference: refundRef[r.id] || undefined,
                      })
                    }
                    className="px-3 py-1.5 bg-[#006B39] text-white rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Complete Refund
                  </button>
                  {r.resolution === 'REPLACEMENT' && !r.replacementOrderId && (
                    <button
                      type="button"
                      onClick={() =>
                        void updateReturn(r.id, {
                          status: 'REPLACEMENT_PROCESSING',
                          createReplacementOrder: true,
                        })
                      }
                      className="px-3 py-1.5 bg-[#FFD600] text-[#161616] rounded-lg text-xs font-bold cursor-pointer"
                    >
                      Create Replacement Order
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void updateReturn(r.id, {
                        status: 'REJECTED',
                        rejectionReason: rejectReason[r.id] || 'Does not meet return policy',
                      })
                    }
                    className="px-3 py-1.5 border border-[#DC2626] text-[#DC2626] rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
                {r.replacementOrderId && (
                  <p className="text-xs font-semibold text-[#006B39]">
                    Linked replacement order ID: {r.replacementOrderId}
                  </p>
                )}
                <p className="text-[11px] text-[#737373]">
                  Note: Damaged or expired grocery items are never automatically restored to sellable inventory.
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: FAQs */}
      {tab === 'faqs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={createFaq}
            className="lg:col-span-5 bg-white border border-[#E8E8E8] rounded-2xl p-5 space-y-3"
          >
            <h2 className="text-base font-extrabold text-[#161616]">Add FAQ</h2>
            <select
              value={faqForm.category}
              onChange={(e) => setFaqForm({ ...faqForm, category: e.target.value })}
              className="w-full px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
            >
              {[
                'Order Issues',
                'Delivery Delay',
                'Payment Issues',
                'Damaged Item',
                'Returns & Refunds',
                'Coupons',
              ].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Question"
              value={faqForm.question}
              onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
              className="w-full px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
            />
            <textarea
              rows={3}
              required
              placeholder="Answer"
              value={faqForm.answer}
              onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
              className="w-full px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
            />
            <input
              type="number"
              min={0}
              placeholder="Sort order"
              value={faqForm.sortOrder}
              onChange={(e) => setFaqForm({ ...faqForm, sortOrder: Number(e.target.value) })}
              className="w-full px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
            />
            <button
              type="submit"
              className="w-full py-2.5 bg-[#008749] text-white rounded-xl text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus size={15} /> Add FAQ
            </button>
          </form>

          <div className="lg:col-span-7 space-y-2.5">
            {faqs.map((f) => (
              <div
                key={f.id}
                className="bg-white border border-[#E8E8E8] rounded-2xl p-4 flex items-start justify-between gap-3"
              >
                <div>
                  <span className="text-[10px] font-bold uppercase text-[#006B39] bg-[#EFFAF3] px-2 py-0.5 rounded">
                    {f.category}
                  </span>
                  <p className="text-sm font-bold text-[#161616] mt-1">{f.question}</p>
                  <p className="text-xs text-[#525252] mt-0.5">{f.answer}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteFaq(f.id)}
                  className="p-2 text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg cursor-pointer shrink-0"
                  aria-label="Delete FAQ"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
