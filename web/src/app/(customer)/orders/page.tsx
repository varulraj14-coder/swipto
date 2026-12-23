'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Package, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { customerApi, getProductImageUrl } from '@/lib/api';
import { useStore } from '@/providers/StoreProvider';
import type { OrderDto, ReorderCheckResultDto } from '@/shared/types';

type OrderFilterTab = 'All' | 'Active' | 'Delivered' | 'Cancelled' | 'Refunded';
const TABS: OrderFilterTab[] = ['All', 'Active', 'Delivered', 'Cancelled', 'Refunded'];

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

function getStatusDisplay(order: OrderDto & { hasRefund?: boolean }) {
  if (order.hasRefund || order.refundStatus === 'INITIATED' || order.refundStatus === 'COMPLETED') {
    return { label: 'Refunded', cls: 'bg-[#FFF3E6] text-[#FF6B00]' };
  }
  if (order.status === 'DELIVERED') {
    return { label: 'Delivered', cls: 'bg-[#EFFAF3] text-[#006B39]' };
  }
  if (order.status === 'CANCELLED') {
    return { label: 'Cancelled', cls: 'bg-[#F7F8FA] text-[#DC2626]' };
  }
  return { label: 'Active', cls: 'bg-[#FFD600] text-[#161616]' };
}

export default function OrdersPage() {
  const router = useRouter();
  const { addToCart } = useStore();
  const [orders, setOrders] = useState<Array<OrderDto & { hasRefund?: boolean }>>([]);
  const [filter, setFilter] = useState<OrderFilterTab>('All');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reorderingId, setReorderingId] = useState<string | null>(null);

  const loadOrders = useCallback(
    async (nextPage: number, append: boolean, nextFilter: OrderFilterTab, q: string) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const params = new URLSearchParams({
          filter: nextFilter,
          page: String(nextPage),
          limit: '10',
        });
        if (q.trim()) params.set('q', q.trim());
        const res = await customerApi.get<{
          success: true;
          orders: Array<OrderDto & { hasRefund?: boolean }>;
          total: number;
          hasMore: boolean;
        }>(`/account/orders?${params.toString()}`);
        setOrders((prev) => (append ? [...prev, ...(res.orders ?? [])] : res.orders ?? []));
        setTotal(res.total ?? 0);
        setHasMore(Boolean(res.hasMore));
        setPage(nextPage);
      } catch (err) {
        toast.error((err as Error).message || 'Failed to load orders');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [],
  );

  useEffect(() => {
    const t = setTimeout(() => {
      void loadOrders(1, false, filter, search);
    }, 200);
    return () => clearTimeout(t);
  }, [filter, search, loadOrders]);

  const handleReorder = async (orderId: string) => {
    setReorderingId(orderId);
    try {
      const res = await customerApi.post<{ success: true } & ReorderCheckResultDto>(
        `/orders/${orderId}/reorder-check`,
        {},
      );
      const eligible = res.items.filter((i) => i.available && i.eligibleQty > 0);
      if (eligible.length === 0) {
        toast.error('None of the items in this order are currently available.');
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
      const notes: string[] = [];
      if (res.unavailableCount > 0) notes.push(`${res.unavailableCount} item(s) unavailable`);
      if (res.priceChangedCount > 0) notes.push(`${res.priceChangedCount} price change(s)`);
      if (res.deliveryServiceable === false) {
        notes.push(res.deliveryReason || 'Check delivery address availability');
      }
      toast.success(
        notes.length > 0
          ? `Added available items to cart (${notes.join(' • ')})`
          : 'Eligible items added to your cart',
      );
      router.push('/cart');
    } catch (err) {
      toast.error((err as Error).message || 'Unable to reorder right now');
    } finally {
      setReorderingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Title & Search Bar */}
      <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
            My Orders
          </h1>
          <p className="text-[12px] text-[#737373] mt-0.5 tabular-nums">
            {total} {total === 1 ? 'order' : 'orders'}
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search
            size={16}
            className="text-[#737373] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Order ID, product or brand…"
            className="w-full pl-9 pr-3.5 py-2 bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] text-[14px] focus:outline-none focus:border-[#008749]"
          />
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {TABS.map((t) => {
          const active = filter === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setFilter(t)}
              className={`px-4 py-2 rounded-full text-[14px] font-semibold shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-[#008749] text-white'
                  : 'bg-white border border-[#E8E8E8] text-[#525252] hover:border-[#008749]'
              }`}
            >
              {t === 'All' ? 'All Orders' : t}
            </button>
          );
        })}
      </div>

      {/* Order Cards */}
      {loading ? (
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 h-36 animate-pulse"
            />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-10 text-center flex flex-col items-center gap-2">
          <Package size={36} className="text-[#008749]/50" />
          <p className="text-[16px] font-semibold text-[#161616]">No matching orders found</p>
          <p className="text-[13px] text-[#737373]">
            {search ? 'Try clearing your search or switching tabs.' : 'Your placed orders will appear here.'}
          </p>
          {!search && (
            <Link
              href="/"
              className="mt-2 px-5 py-2.5 bg-[#008749] text-white rounded-[10px] text-[14px] font-semibold hover:bg-[#006B39]"
            >
              Start Shopping
            </Link>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {orders.map((order) => {
            const badge = getStatusDisplay(order);
            const isActive = ACTIVE_SET.has(order.status);
            const isRefunded = badge.label === 'Refunded';
            const totalItems = order.items.reduce((s, i) => s + i.quantity, 0);
            const namesSummary = order.items
              .slice(0, 3)
              .map((i) => i.productName)
              .join(', ');
            const thumbs = order.items.slice(0, 3);
            const payLabel =
              order.payment?.method === 'COD'
                ? 'Cash on Delivery'
                : order.payment?.method === 'WALLET'
                  ? 'Wallet'
                  : 'Online Payment';

            return (
              <article
                key={order.id}
                className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-col gap-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E8E8E8]">
                  <div>
                    <span className="text-[14px] font-semibold text-[#161616] tabular-nums">
                      #{order.orderNumber}
                    </span>
                    <span className="text-[12px] text-[#737373] ml-2">
                      {new Date(order.createdAt).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-[12px] font-bold ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex -space-x-2 shrink-0">
                      {thumbs.map((it) => (
                        <img
                          key={it.id}
                          src={getProductImageUrl(it.productImage)}
                          alt={it.productName}
                          className="w-12 h-12 rounded-[6px] object-cover border border-[#E8E8E8] bg-[#F7F8FA]"
                        />
                      ))}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#161616] truncate">
                        {namesSummary}
                        {order.items.length > 3 ? ` +${order.items.length - 3} more` : ''}
                      </p>
                      <p className="text-[12px] text-[#737373] tabular-nums mt-0.5">
                        {totalItems} {totalItems === 1 ? 'item' : 'items'} • ₹
                        {order.totalAmount.toFixed(order.totalAmount % 1 === 0 ? 0 : 2)} •{' '}
                        {payLabel}
                        {isActive && order.estimatedDeliveryMinutes
                          ? ` • Est. ${order.estimatedDeliveryMinutes} mins`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isActive && (
                      <Link
                        href={`/track/${order.id}`}
                        className="px-4 py-2 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] text-[14px] font-semibold"
                      >
                        Track Order
                      </Link>
                    )}
                    {!isActive && (order.status === 'DELIVERED' || order.status === 'CANCELLED') && (
                      <button
                        type="button"
                        disabled={reorderingId === order.id}
                        onClick={() => void handleReorder(order.id)}
                        className="px-4 py-2 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] text-[14px] font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {reorderingId === order.id ? 'Checking…' : 'Reorder'}
                      </button>
                    )}
                    {isRefunded && (
                      <Link
                        href="/account/returns"
                        className="px-4 py-2 border border-[#008749] text-[#006B39] rounded-[10px] text-[14px] font-semibold hover:bg-[#EFFAF3]"
                      >
                        Track Refund
                      </Link>
                    )}
                    <Link
                      href={`/orders/${order.id}`}
                      className="px-4 py-2 border border-[#E8E8E8] hover:border-[#008749] rounded-[10px] text-[14px] font-semibold text-[#161616]"
                    >
                      View Details
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}

          {hasMore && (
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void loadOrders(page + 1, true, filter, search)}
              className="self-center px-6 py-2.5 bg-white border border-[#008749] text-[#006B39] rounded-[10px] text-[14px] font-semibold hover:bg-[#EFFAF3] cursor-pointer disabled:opacity-60"
            >
              {loadingMore ? 'Loading…' : 'Load More Orders'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
