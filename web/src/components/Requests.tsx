'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { customerApi } from '@/lib/api';
import type { OrderDto } from '@/shared/types';
import toast from 'react-hot-toast';
export type Ticket = {
  id: string;
  orderId?: string;
  customerId: string;
  kind: string;
  subject: string;
  message: string;
  status: string;
  reply: string;
  updatedAt: string;
  itemId?: string;
};
const faq = [
  [
    'Where is my delivery?',
    'Open My orders, select the order and choose Track. The timeline updates as the order progresses.',
  ],
  [
    'Can I cancel an order?',
    'My orders shows a Cancel button while the order is eligible.',
  ],
  [
    'An item is damaged or missing',
    'Open Returns & refunds and select the delivered order and affected product.',
  ],
  [
    'My payment is pending',
    'Check My orders before paying again. If you were charged without an order, contact support with the time and amount. Never send an OTP or card number.',
  ],
  [
    'How do I change my address?',
    'Open Saved addresses and add the new address before ordering. Existing orders keep the original delivery details.',
  ],
];
export function Requests({
  returns = false,
  admin = false,
}: {
  returns?: boolean;
  admin?: boolean;
}) {
  const [orders, setOrders] = useState<OrderDto[]>([]),
    [tickets, setTickets] = useState<Ticket[]>([]),
    [id, setId] = useState(''),
    [q, setQ] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false),
    [rev, setRev] = useState(0);
  const kind = returns ? 'Return' : 'Help';
  useEffect(() => {
    let active = true;
    setError(false);
    if (!admin)
      customerApi
        .getMyOrders()
        .then((r) => {
          if (active)
            setOrders(
              r.orders.filter((o) => !returns || o.status === 'DELIVERED'),
            );
        })
        .catch(() => {
          if (active) setError(true);
        });
    customerApi
      .get<{ requests: Ticket[] }>(
        '/storefront/' + (admin ? 'inbox' : 'requests'),
      )
      .then((r) => {
        if (active)
          setTickets(r.requests.filter((t) => admin || t.kind === kind));
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [rev, admin, returns, kind]);
  const order = orders.find((o) => o.id === id);
  async function send(e: React.FormEvent<HTMLFormElement>, ticket?: Ticket) {
    e.preventDefault();
    const form = e.currentTarget,
      values = Object.fromEntries(new FormData(form));
    setBusy(true);
    try {
      if (ticket)
        await customerApi.patch('/storefront/inbox/' + ticket.id, values);
      else
        await customerApi.post('/storefront/requests', {
          ...values,
          kind,
          orderId: id || undefined,
        });
      toast.success(ticket ? 'Reply saved' : 'Request received');
      if (!ticket) {
        form.reset();
        setId('');
      }
      setRev((v) => v + 1);
    } catch (err) {
      toast.error((err as Error).message || 'Unable to save');
    } finally {
      setBusy(false);
    }
  }
  const matches = faq.filter((pair) =>
    pair.join(' ').toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <div className="shop-page">
      <div className="shop-accent">
        <h1>
          {admin
            ? 'Customer requests'
            : returns
              ? 'Returns & refunds'
              : 'How can we help?'}
        </h1>
        {!admin &&
          (returns ? (
            <p>
              Choose a delivered item for review. Your request does not
              automatically issue a refund.
            </p>
          ) : (
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search delivery, payment or returns"
              aria-label="Search help"
            />
          ))}
      </div>
      {error && (
        <div role="alert">
          Some records could not load.{' '}
          <button className="shop-pill" onClick={() => setRev((v) => v + 1)}>
            Retry
          </button>
        </div>
      )}
      {!admin && (
        <div className="grid md:grid-cols-2 gap-4">
          {!returns && (
            <section className="shop-box">
              <h2>Frequently asked questions</h2>
              {matches.map(([title, text]) => (
                <details key={title}>
                  <summary>{title}</summary>
                  {text}
                </details>
              ))}
              {!matches.length && (
                <small>No matching answers. Send a request for help.</small>
              )}
              <Link href="/account/returns" className="shop-pill">
                Returns & refunds →
              </Link>
            </section>
          )}
          <form className="shop-box" onSubmit={(e) => send(e)}>
            <h2>{returns ? 'Request a review' : 'Raise a ticket'}</h2>
            <label>
              Order
              <select
                required={returns}
                value={id}
                onChange={(e) => setId(e.target.value)}
              >
                <option value="">
                  {returns ? 'Select delivered order' : 'General enquiry'}
                </option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderNumber} · ₹{o.totalAmount}
                  </option>
                ))}
              </select>
            </label>
            {returns && order && (
              <label>
                Product
                <select key={id} name="itemId" required>
                  <option value="">Choose an item</option>
                  {order.items.map((i) => (
                    <option value={i.id} key={i.id}>
                      {i.productName} × {i.quantity}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Issue
              <select name="subject" required>
                <option value="">Select a reason</option>
                {(returns
                  ? [
                      'Missing item',
                      'Damaged item',
                      'Wrong product',
                      'Expired product',
                      'Quality issue',
                    ]
                  : [
                      'Order update',
                      'Delivery',
                      'Payment',
                      'Account',
                      'Coupons',
                      'Other',
                    ]
                ).map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              Details
              <textarea
                name="message"
                rows={4}
                required
                minLength={5}
                maxLength={2000}
                placeholder="Tell us what happened. Do not include payment credentials."
              />
            </label>
            <button
              disabled={busy || (returns && !order)}
              className="btn-primary disabled:opacity-50"
            >
              Submit request
            </button>
          </form>
          {returns && (
            <div className="shop-box">
              <h2>What happens next?</h2>
              <p>1. Select the order and item.</p>
              <p>2. Explain the issue and the quantity affected.</p>
              <p>3. Check the staff response below for next steps.</p>
              <Link href="/orders" className="shop-pill">
                View my orders
              </Link>
            </div>
          )}
        </div>
      )}
      <div className="flex justify-between items-center">
        <h2>Request history</h2>
        <button className="shop-pill" onClick={() => setRev((v) => v + 1)}>
          Refresh
        </button>
      </div>
      {!tickets.length && !error && <small>No requests to display.</small>}
      {tickets.map((t) => (
        <article className="shop-box" key={t.id + t.updatedAt}>
          <div className="flex flex-wrap justify-between gap-2">
            <b>
              {t.kind} · {t.subject}
            </b>
            <span className="shop-pill">{t.status}</span>
          </div>
          <small>
            #{t.id.slice(-8)} · {new Date(t.updatedAt).toLocaleString('en-IN')}{' '}
            {admin && ' · Customer ' + t.customerId}{' '}
            {t.orderId &&
              ' · Order ' +
                (orders.find((o) => o.id === t.orderId)?.orderNumber ||
                  t.orderId)}{' '}
            {admin && t.itemId && ' · Item ' + t.itemId}
          </small>
          <p>{t.message}</p>
          {admin ? (
            <form onSubmit={(e) => send(e, t)} className="grid gap-3">
              <select
                aria-label="Review status"
                name="status"
                defaultValue={t.status}
              >
                {['Received', 'In review', 'Resolved', 'Declined'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <textarea
                aria-label="Reply to customer"
                name="reply"
                minLength={2}
                maxLength={2000}
                defaultValue={t.reply}
                placeholder="Reply to customer"
                required
              />
              <button className="btn-primary" disabled={busy}>
                Save response
              </button>
            </form>
          ) : (
            t.reply && <p className="bg-emerald-50 p-4 rounded-xl">{t.reply}</p>
          )}
        </article>
      ))}
    </div>
  );
}
