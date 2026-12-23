'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { API_URL, customerApi, getProductImageUrl, webTokenStorage } from '@/lib/api';
import { useStore } from '@/providers/StoreProvider';
import { formatFullAddress } from '@/components/checkout/AddressDrawer';
import type { OrderDto, ReorderCheckResultDto } from '@/shared/types';

const ACTIVE_SET = new Set([
  'PLACED',
  'PAYMENT_VERIFIED',
  'PACKING',
  'PACKED',
  'BROADCASTING',
  'ASSIGNED',
  'PICKED_UP',
  'ON_THE_WAY',
  'ASSIGNMENT_FAILED',
]);

export default function OrderDetailsPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const router = useRouter();
  const { addToCart } = useStore();
  const [order, setOrder] = useState<OrderDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [reordering, setReordering] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    customerApi
      .get<{ success: true; order: OrderDto }>(`/orders/${orderId}`)
      .then((res) => {
        if (!cancelled) setOrder(res.order);
      })
      .catch((err) => {
        if (!cancelled) toast.error((err as Error).message || 'Order not found');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  const handleDownloadInvoice = async () => {
    if (!order) return;
    setDownloading(true);
    try {
      const token = webTokenStorage.getAccessToken();
      const resp = await fetch(`${API_URL}/orders/${order.id}/invoice`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!resp.ok) {
        const text = await resp.text().catch(() => '');
        throw new Error(text || 'Failed to download invoice');
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `INV-${order.orderNumber.replace(/^SWP-?/i, '')}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Invoice downloaded');
    } catch (err) {
      toast.error((err as Error).message || 'Could not download invoice');
    } finally {
      setDownloading(false);
    }
  };

  const handleReorderAll = async () => {
    if (!order) return;
    setReordering(true);
    try {
      const res = await customerApi.post<{ success: true } & ReorderCheckResultDto>(
        `/orders/${order.id}/reorder-check`,
        {},
      );
      const eligible = res.items.filter((i) => i.available && i.eligibleQty > 0);
      if (eligible.length === 0) {
        toast.error('None of these items are currently in stock.');
        return;
      }
      for (const it of eligible) {
        for (let c = 0; c < it.eligibleQty; c++) {
          addToCart({
            productId: it.productId,
            variantId: it.variantId ?? null,
            variantLabel: it.variantLabel ?? null,
            name: it.productName,
            price: it.currentUnitPricePaise / 100,
            pricePaise: it.currentUnitPricePaise,
            mrp: it.currentUnitPricePaise / 100,
            image: it.image || undefined,
            quantity: 1,
            stock: it.eligibleQty,
          });
        }
      }
      toast.success(
        res.unavailableCount > 0 || res.priceChangedCount > 0
          ? `Added available items (${res.unavailableCount} unavailable, ${res.priceChangedCount} price change)`
          : 'All items added to cart',
      );
      router.push('/cart');
    } catch (err) {
      toast.error((err as Error).message || 'Reorder failed');
    } finally {
      setReordering(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1320px] mx-auto px-4 lg:px-6 py-8">
        <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-8 h-64 animate-pulse" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-[1320px] mx-auto px-4 lg:px-6 py-12 text-center">
        <p className="text-[16px] font-semibold text-[#161616]">Order not found</p>
        <Link href="/orders" className="inline-block mt-3 text-sm font-semibold text-[#008749] hover:underline">
          Back to My Orders
        </Link>
      </div>
    );
  }

  const isActive = ACTIVE_SET.has(order.status);
  const deliveredDurationMin =
    order.deliveredAt && order.createdAt
      ? Math.max(
          1,
          Math.round(
            (new Date(order.deliveredAt).getTime() - new Date(order.createdAt).getTime()) / 60000,
          ),
        )
      : null;

  const payMethodLabel =
    order.payment?.method === 'COD'
      ? 'Cash on Delivery'
      : order.payment?.method === 'WALLET'
        ? 'Wallet'
        : 'Online Payment';
  const safeRef = order.payment?.gatewayPaymentId
    ? `••••${order.payment.gatewayPaymentId.slice(-8)}`
    : null;

  const badgeText =
    order.status === 'DELIVERED'
      ? deliveredDurationMin
        ? `Delivered in ${deliveredDurationMin} mins`
        : 'Delivered'
      : order.status === 'CANCELLED'
        ? 'Cancelled'
        : order.status.replace(/_/g, ' ');

  const badgeCls =
    order.status === 'DELIVERED'
      ? 'bg-[#EFFAF3] text-[#006B39]'
      : order.status === 'CANCELLED'
        ? 'bg-[#FEF2F2] text-[#DC2626]'
        : 'bg-[#FFD600] text-[#161616]';

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
      {/* Sub-header matching code(7).html */}
      <div className="sticky top-0 z-30 bg-white border-b border-[#E8E8E8]">
        <div className="max-w-[1320px] mx-auto px-4 lg:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/orders"
              aria-label="Back to orders"
              className="w-9 h-9 rounded-[10px] border border-[#E8E8E8] flex items-center justify-center text-[#161616] hover:bg-[#F7F8FA] shrink-0"
            >
              <ArrowLeft size={18} />
            </Link>
            <span className="text-[16px] font-semibold text-[#161616] tabular-nums truncate">
              Order #{order.orderNumber}
            </span>
          </div>
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadInvoice()}
            className="px-4 py-2 border border-[#008749] text-[#006B39] rounded-[10px] text-[14px] font-semibold hover:bg-[#EFFAF3] flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
          >
            <Download size={15} />
            <span>{downloading ? 'Preparing…' : 'Download Invoice'}</span>
          </button>
        </div>
      </div>

      {/* Main 8/4 Split */}
      <main className="flex-1 max-w-[1320px] w-full mx-auto px-4 lg:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 flex flex-col gap-4">
          {/* Status Summary Card */}
          <section className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className={`inline-block px-2.5 py-1 rounded-full text-[12px] font-bold ${badgeCls}`}>
                {badgeText}
              </span>
              <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616] mt-1.5 tabular-nums">
                Order #{order.orderNumber}
              </h1>
              <p className="text-[12px] text-[#737373] mt-0.5">
                Placed on{' '}
                {new Date(order.createdAt).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
                {order.deliveredAt
                  ? ` • Delivered at ${new Date(order.deliveredAt).toLocaleTimeString('en-IN', {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}`
                  : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              {isActive && (
                <Link
                  href={`/track/${order.id}`}
                  className="px-5 py-2.5 bg-[#FFD600] text-[#161616] rounded-[10px] text-[14px] font-semibold hover:brightness-95"
                >
                  Track Order
                </Link>
              )}
              <button
                type="button"
                disabled={reordering}
                onClick={() => void handleReorderAll()}
                className="px-5 py-2.5 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] text-[14px] font-semibold cursor-pointer disabled:opacity-60"
              >
                {reordering ? 'Checking…' : 'Reorder All'}
              </button>
            </div>
          </section>

          {/* Ordered Items */}
          <section className="bg-white border border-[#E8E8E8] rounded-[12px] p-5">
            <h2 className="text-[16px] font-semibold text-[#161616] mb-3">
              Ordered Items ({order.items.length})
            </h2>
            <div className="divide-y divide-[#E8E8E8]">
              {order.items.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={getProductImageUrl(item.productImage)}
                      alt={item.productName}
                      className="w-12 h-12 rounded-[6px] object-cover bg-[#F7F8FA] border border-[#E8E8E8] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#161616] truncate">
                        {item.productName}
                      </p>
                      <p className="text-[12px] text-[#737373] tabular-nums">
                        {item.variantLabel ? `${item.variantLabel} × ` : 'Qty '}
                        {item.quantity} • ₹{item.unitPrice.toFixed(item.unitPrice % 1 === 0 ? 0 : 2)} each
                      </p>
                    </div>
                  </div>
                  <span className="text-[14px] font-semibold text-[#161616] tabular-nums shrink-0">
                    ₹{(item.lineTotalPaise / 100).toFixed((item.lineTotalPaise / 100) % 1 === 0 ? 0 : 2)}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Action Links */}
          <section className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-wrap gap-3">
            {order.status === 'DELIVERED' && (
              <Link
                href={`/account/returns?orderId=${encodeURIComponent(order.id)}`}
                className="px-4 py-2 border border-[#E8E8E8] hover:border-[#008749] rounded-[10px] text-[14px] font-semibold text-[#161616]"
              >
                Request Refund / Return
              </Link>
            )}
            <Link
              href={`/account/support?orderId=${encodeURIComponent(order.id)}`}
              className="px-4 py-2 border border-[#E8E8E8] hover:border-[#008749] rounded-[10px] text-[14px] font-semibold text-[#161616]"
            >
              Report an Issue
            </Link>
          </section>
        </div>

        {/* Right Sidebar */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-5">
            <h2 className="text-[16px] font-semibold text-[#161616] mb-2">Delivery Address</h2>
            <p className="text-[14px] font-semibold text-[#161616]">
              {order.addressSnapshot.recipientName || order.customer?.name || 'Customer'}
              {order.addressSnapshot.phone ? ` • ${order.addressSnapshot.phone}` : ''}
            </p>
            <p className="text-[14px] text-[#525252] mt-1 leading-relaxed">
              {formatFullAddress({ ...order.addressSnapshot, label: order.addressSnapshot.label ?? undefined })}
            </p>
            {(order.deliveryInstructions?.length || order.deliveryNote) && (
              <div className="mt-3 pt-3 border-t border-[#E8E8E8]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#737373]">
                  Delivery Instructions
                </p>
                {order.deliveryInstructions && order.deliveryInstructions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {order.deliveryInstructions.map((ins) => (
                      <span
                        key={ins}
                        className="px-2 py-0.5 rounded-[6px] bg-[#EFFAF3] text-[#006B39] text-[11px] font-semibold"
                      >
                        {ins}
                      </span>
                    ))}
                  </div>
                )}
                {order.deliveryNote && (
                  <p className="text-[12px] text-[#525252] mt-1.5 italic">
                    &ldquo;{order.deliveryNote}&rdquo;
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col gap-2 text-[14px]">
            <h2 className="text-[16px] font-semibold text-[#161616] mb-1">Payment Summary</h2>
            <div className="flex justify-between text-[#525252]">
              <span>Item Total</span>
              <span className="tabular-nums">₹{order.subtotal.toFixed(order.subtotal % 1 === 0 ? 0 : 2)}</span>
            </div>
            {(order.productDiscountAmount ?? 0) > 0 && (
              <div className="flex justify-between text-[#006B39]">
                <span>Product Discount</span>
                <span className="tabular-nums">− ₹{order.productDiscountAmount!.toFixed(2)}</span>
              </div>
            )}
            {order.discountAmount > 0 && (
              <div className="flex justify-between text-[#006B39]">
                <span>Coupon Discount{order.couponCode ? ` (${order.couponCode})` : ''}</span>
                <span className="tabular-nums">− ₹{order.discountAmount.toFixed(2)}</span>
              </div>
            )}
            {(order.handlingFee ?? 0) > 0 && (
              <div className="flex justify-between text-[#525252]">
                <span>Handling Charge</span>
                <span className="tabular-nums">₹{order.handlingFee!.toFixed(2)}</span>
              </div>
            )}
            {(order.platformFee ?? 0) > 0 && (
              <div className="flex justify-between text-[#525252]">
                <span>Platform Fee</span>
                <span className="tabular-nums">₹{order.platformFee!.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#525252]">
              <span>Delivery Fee</span>
              {order.deliveryCharge === 0 ? (
                <span className="text-[#008749] font-semibold">FREE</span>
              ) : (
                <span className="tabular-nums">₹{order.deliveryCharge.toFixed(2)}</span>
              )}
            </div>
            {order.taxAmount > 0 && (
              <div className="flex justify-between text-[#525252]">
                <span>Taxes</span>
                <span className="tabular-nums">₹{order.taxAmount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between pt-2.5 mt-1 border-t border-[#E8E8E8] text-[16px] font-semibold text-[#161616]">
              <span>Grand Total</span>
              <span className="tabular-nums">₹{order.totalAmount.toFixed(order.totalAmount % 1 === 0 ? 0 : 2)}</span>
            </div>
            <p className="text-[12px] text-[#737373] mt-1">
              {payMethodLabel} • {order.payment?.status || 'PENDING'}
              {safeRef ? ` (Ref: ${safeRef})` : ''}
            </p>
            {order.refundStatus && order.refundStatus !== 'NOT_APPLICABLE' && (
              <div className="mt-2 p-2.5 rounded-[10px] bg-[#FFF3E6] text-[#FF6B00] text-[12px] font-semibold">
                Refund status: {order.refundStatus.replace(/_/g, ' ')}
                {order.refundReference ? ` • Ref: ${order.refundReference}` : ''}
              </div>
            )}
          </div>
        </aside>
      </main>
    </div>
  );
}
