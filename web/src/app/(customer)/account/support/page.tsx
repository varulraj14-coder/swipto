'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Bike,
  ChevronDown,
  CreditCard,
  Package,
  RotateCcw,
  Search,
  Send,
  Tag,
  Upload,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { customerApi, getMediaUrl } from '@/lib/api';
import type { FaqItemDto, OrderDto, SupportCategoryConfigDto, SupportTicketDto } from '@/shared/types';

function CategoryIcon({ icon }: { icon: string }) {
  if (icon === 'two_wheeler') return <Bike size={19} className="text-[#008749] shrink-0" />;
  if (icon === 'payments') return <CreditCard size={19} className="text-[#008749] shrink-0" />;
  if (icon === 'broken_image') return <AlertTriangle size={19} className="text-[#008749] shrink-0" />;
  if (icon === 'assignment_return') return <RotateCcw size={19} className="text-[#008749] shrink-0" />;
  if (icon === 'local_offer') return <Tag size={19} className="text-[#008749] shrink-0" />;
  return <Package size={19} className="text-[#008749] shrink-0" />;
}

function SupportContent() {
  const sp = useSearchParams();
  const initialOrderId = sp.get('orderId') || '';

  const [faqs, setFaqs] = useState<FaqItemDto[]>([]);
  const [categories, setCategories] = useState<SupportCategoryConfigDto[]>([]);
  const [supportMeta, setSupportMeta] = useState<{
    email?: string | null;
    phone?: string | null;
    whatsapp?: string | null;
    hours?: string;
    responseTime?: string;
  }>({});
  const [faqQuery, setFaqQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');

  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [tickets, setTickets] = useState<SupportTicketDto[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState(initialOrderId);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [ticketCategory, setTicketCategory] = useState('Order Issues');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [expandedTicketId, setExpandedTicketId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const loadFaqs = useCallback(async (cat: string, q: string) => {
    const params = new URLSearchParams();
    if (cat && cat !== 'All') params.set('category', cat);
    if (q.trim()) params.set('q', q.trim());
    const res = await customerApi.get<{
      success: true;
      faqs: FaqItemDto[];
      support: {
        email?: string | null;
        phone?: string | null;
        whatsapp?: string | null;
        hours?: string;
        responseTime?: string;
        categories: SupportCategoryConfigDto[];
      };
    }>(`/support/faqs?${params.toString()}`);
    setFaqs(res.faqs ?? []);
    if (res.support) {
      setCategories(res.support.categories ?? []);
      setSupportMeta(res.support);
    }
  }, []);

  const loadTickets = useCallback(async () => {
    try {
      const res = await customerApi.get<{ success: true; tickets: SupportTicketDto[] }>(
        '/support/tickets',
      );
      setTickets(res.tickets ?? []);
    } catch {
      // handled silently on first load
    }
  }, []);

  useEffect(() => {
    void loadFaqs(activeCategory, faqQuery);
  }, [activeCategory, faqQuery, loadFaqs]);

  useEffect(() => {
    void loadTickets();
    customerApi
      .get<{ success: true; orders: OrderDto[] }>('/orders/my')
      .then((res) => setOrders(res.orders ?? []))
      .catch(() => {});
  }, [loadTickets]);

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) ?? null;

  const handleUploadAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await customerApi.post<{ success: true; url: string }>('/account/upload', fd);
      setAttachments((prev) => [...prev, res.url].slice(0, 5));
      toast.success('Photo attached');
    } catch (err) {
      toast.error((err as Error).message || 'Upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await customerApi.post<{ success: true; ticket: SupportTicketDto }>(
        '/support/tickets',
        {
          orderId: selectedOrderId || null,
          itemId: selectedItemId || null,
          category: ticketCategory,
          subject: subject.trim(),
          description: description.trim(),
          attachments,
        },
      );
      setTickets((prev) => [res.ticket, ...prev]);
      setSubject('');
      setDescription('');
      setAttachments([]);
      setSelectedItemId('');
      setExpandedTicketId(res.ticket.id);
      toast.success(`Support ticket ${res.ticket.ticketNumber} submitted`);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to submit ticket');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (ticketId: string) => {
    if (!replyText.trim()) return;
    setSendingReply(true);
    try {
      await customerApi.post(`/support/tickets/${ticketId}/messages`, {
        message: replyText.trim(),
      });
      setReplyText('');
      await loadTickets();
      toast.success('Reply sent');
    } catch (err) {
      toast.error((err as Error).message || 'Could not send reply');
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <main className="max-w-[1320px] w-full mx-auto px-4 lg:px-6 py-6 flex flex-col gap-6">
      {/* Hero Search Banner (code(10).html) */}
      <section className="bg-[#006B39] text-white rounded-[16px] p-6 lg:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold">
              How can we help you?
            </h1>
          </div>
          <p className="text-[14px] text-[#EFFAF3] mt-1">
            Support for orders, refunds, payments, and delivery.
            {supportMeta.responseTime ? ` • ${supportMeta.responseTime}` : ''}
          </p>
          {(supportMeta.email || supportMeta.phone || supportMeta.hours) && (
            <p className="text-[12px] text-[#EFFAF3]/85 mt-1">
              {[supportMeta.hours, supportMeta.phone, supportMeta.email].filter(Boolean).join(' • ')}
            </p>
          )}
        </div>
        <div className="w-full md:w-96 relative">
          <Search
            size={18}
            className="text-[#737373] absolute left-3.5 top-1/2 -translate-y-1/2"
          />
          <input
            type="search"
            value={faqQuery}
            onChange={(e) => setFaqQuery(e.target.value)}
            placeholder="Search FAQs, refund policy, delivery…"
            className="w-full pl-11 pr-4 py-2.5 bg-white text-[#161616] rounded-[10px] border-0 text-[14px] focus:outline-none focus:ring-2 focus:ring-[#FFD600]"
          />
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Categories & FAQs */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          <section className="bg-white border border-[#E8E8E8] rounded-[12px] p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[16px] font-semibold text-[#161616]">Support Categories</h2>
              {activeCategory !== 'All' && (
                <button
                  type="button"
                  onClick={() => setActiveCategory('All')}
                  className="text-[12px] font-semibold text-[#008749] hover:underline cursor-pointer"
                >
                  Show All
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {categories.map((cat) => {
                const selected = activeCategory === cat.label;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setActiveCategory(selected ? 'All' : cat.label);
                      setTicketCategory(cat.label);
                    }}
                    className={`p-3 rounded-[12px] border text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                      selected
                        ? 'border-[#008749] bg-[#EFFAF3]'
                        : 'border-[#E8E8E8] hover:border-[#008749]'
                    }`}
                  >
                    <CategoryIcon icon={cat.icon} />
                    <span className="text-[14px] font-semibold text-[#161616] truncate">
                      {cat.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col gap-3">
            <h2 className="text-[16px] font-semibold text-[#161616]">
              Frequently Asked Questions
            </h2>
            {faqs.length === 0 ? (
              <p className="text-[13px] text-[#737373] py-4">No FAQs match your filter.</p>
            ) : (
              faqs.map((faq, i) => (
                <details
                  key={faq.id}
                  open={i === 0}
                  className="p-3.5 rounded-[12px] bg-[#F7F8FA] border border-[#E8E8E8] group"
                >
                  <summary className="text-[14px] font-semibold text-[#161616] cursor-pointer flex items-center justify-between gap-2 list-none">
                    <span>{faq.question}</span>
                    <ChevronDown
                      size={16}
                      className="text-[#737373] shrink-0 group-open:rotate-180 transition-transform"
                    />
                  </summary>
                  <p className="text-[14px] text-[#525252] mt-2 leading-relaxed">{faq.answer}</p>
                </details>
              ))
            )}
          </section>
        </div>

        {/* Right: Raise Ticket & Ticket History */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <form
            onSubmit={handleSubmitTicket}
            className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[#161616]">Raise a Support Ticket</h2>
              <Link href="/profile" className="text-[12px] font-semibold text-[#008749] hover:underline">
                My Account
              </Link>
            </div>

            <select
              value={selectedOrderId}
              onChange={(e) => {
                setSelectedOrderId(e.target.value);
                setSelectedItemId('');
              }}
              className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
            >
              <option value="">General Inquiry (No specific order)</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  Order #{o.orderNumber} ({o.status.replace(/_/g, ' ')})
                </option>
              ))}
            </select>

            {selectedOrder && (
              <select
                value={selectedItemId}
                onChange={(e) => setSelectedItemId(e.target.value)}
                className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
              >
                <option value="">Entire Order / Not item-specific</option>
                {selectedOrder.items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.productName} × {it.quantity}
                  </option>
                ))}
              </select>
            )}

            <select
              value={ticketCategory}
              onChange={(e) => setTicketCategory(e.target.value)}
              className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
            >
              {(categories.length
                ? categories.map((c) => c.label)
                : ['Order Issues', 'Delivery Delay', 'Payment Issues', 'Damaged Item', 'Returns & Refunds', 'Coupons']
              ).map((lbl) => (
                <option key={lbl} value={lbl}>
                  {lbl}
                </option>
              ))}
            </select>

            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Short subject (e.g., Missing item in order)"
              className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
            />

            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe your issue…"
              className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
            />

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] border border-dashed border-[#008749] text-[#006B39] text-[12px] font-semibold cursor-pointer hover:bg-[#EFFAF3]">
                <Upload size={14} />
                {uploading ? 'Uploading…' : 'Attach Photo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handleUploadAttachment(e)}
                />
              </label>
              {attachments.map((url, idx) => (
                <img
                  key={idx}
                  src={getMediaUrl(url)}
                  alt="Attachment"
                  className="w-10 h-10 rounded-[6px] object-cover border border-[#E8E8E8]"
                />
              ))}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="py-2.5 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] text-[14px] font-semibold cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Submitting…' : 'Submit Ticket'}
            </button>
          </form>

          <section className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col gap-3">
            <h2 className="text-[16px] font-semibold text-[#161616]">Support History</h2>
            {tickets.length === 0 ? (
              <p className="text-[13px] text-[#737373]">You have not raised any support tickets yet.</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {tickets.map((t) => {
                  const open = expandedTicketId === t.id;
                  return (
                    <div
                      key={t.id}
                      className="rounded-[12px] bg-[#F7F8FA] border border-[#E8E8E8] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedTicketId(open ? null : t.id)}
                        className="w-full p-3 text-left flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold text-[#161616] tabular-nums truncate">
                            {t.ticketNumber} • {t.subject}
                          </p>
                          <p className="text-[12px] text-[#737373]">
                            {t.category}
                            {t.orderNumber ? ` • #${t.orderNumber}` : ''} •{' '}
                            {new Date(t.createdAt).toLocaleDateString('en-IN')}
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#EFFAF3] text-[#006B39] text-[11px] font-bold shrink-0">
                          {t.status.replace(/_/g, ' ')}
                        </span>
                      </button>

                      {open && (
                        <div className="border-t border-[#E8E8E8] p-3 bg-white flex flex-col gap-2.5">
                          <p className="text-[13px] text-[#525252]">{t.description}</p>
                          {t.messages.map((m) => (
                            <div
                              key={m.id}
                              className={`p-2.5 rounded-[10px] text-[13px] ${
                                m.senderRole === 'CUSTOMER'
                                  ? 'bg-[#EFFAF3] text-[#161616] ml-6'
                                  : 'bg-[#F7F8FA] text-[#161616] mr-6 border border-[#E8E8E8]'
                              }`}
                            >
                              <p className="text-[11px] font-bold text-[#006B39]">
                                {m.senderRole === 'CUSTOMER' ? 'You' : `${m.senderName} (Support)`}
                              </p>
                              <p className="mt-0.5">{m.message}</p>
                            </div>
                          ))}
                          {t.status !== 'CLOSED' && (
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Write a follow-up message…"
                                className="flex-1 px-3 py-1.5 border border-[#E8E8E8] rounded-[10px] text-[13px]"
                              />
                              <button
                                type="button"
                                disabled={sendingReply || !replyText.trim()}
                                onClick={() => void handleSendReply(t.id)}
                                className="px-3 py-1.5 bg-[#008749] text-white rounded-[10px] text-[13px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Send size={13} /> Send
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

export default function SupportPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-[1320px] mx-auto px-4 py-8 text-sm text-[#737373]">
          Loading Help &amp; Support…
        </div>
      }
    >
      <SupportContent />
    </Suspense>
  );
}
