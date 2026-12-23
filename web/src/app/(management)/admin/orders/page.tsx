'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { MapPin, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { ORDER_STATUSES, formatInrFromPaise } from '@/shared/constants';
import type { OrderDto, UserDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminApi, getProductImageUrl } from '@/lib/api';

function formatAddr(a: OrderDto['addressSnapshot']) {
  const parts = [
    a.houseNo,
    a.buildingName,
    a.street,
    a.area,
    a.landmark ? `Near ${a.landmark}` : null,
    a.city,
    a.state,
  ]
    .map((x) => (x ?? '').trim())
    .filter(Boolean);
  return `${parts.join(', ')}${a.pincode ? ` - ${a.pincode}` : ''}`;
}

function statusClass(status: string) {
  if (status === 'CANCELLED') return 'bg-[#FEF2F2] text-[#DC2626]';
  if (status === 'DELIVERED') return 'bg-[#EFFAF3] text-[#006B39]';
  if (status === 'PLACED' || status === 'ASSIGNMENT_FAILED') return 'bg-[#FFFBE6] text-[#8A6D00]';
  return 'bg-[#EAF4FF] text-[#0369A1]';
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [partners, setPartners] = useState<UserDto[]>([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [assignPartnerMap, setAssignPartnerMap] = useState<Record<string, string>>({});
  const [selectedOrder, setSelectedOrder] = useState<OrderDto | null>(null);
  const [etaInput, setEtaInput] = useState('15');
  const [exceptionReason, setExceptionReason] = useState('');
  const [refundStatusInput, setRefundStatusInput] = useState('INITIATED');
  const [refundRefInput, setRefundRefInput] = useState('');

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const [ordRes, partRes] = await Promise.all([
        adminApi.get<{ success: true; orders: OrderDto[] }>(
          `/admin/orders?status=${encodeURIComponent(statusFilter)}&limit=50`,
        ),
        adminApi.get<{ success: true; partners: UserDto[] }>('/admin/delivery-partners'),
      ]);
      setOrders(ordRes.orders);
      setPartners(partRes.partners);
    } catch {
      toast.error('Failed to fetch orders');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  const handleStartPacking = async (orderId: string) => {
    try {
      await adminApi.patch(`/admin/orders/${orderId}/start-packing`, {});
      toast.success('Order marked as Packing');
      void fetchOrders();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to start packing');
    }
  };

  const handlePack = async (orderId: string) => {
    try {
      await adminApi.patch(`/admin/orders/${orderId}/pack`, {});
      toast.success('Order packed and broadcasting to partners');
      void fetchOrders();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to pack order');
    }
  };

  const handleAssign = async (orderId: string) => {
    const partnerId = assignPartnerMap[orderId];
    if (!partnerId) {
      toast.error('Select a delivery partner first');
      return;
    }
    try {
      await adminApi.patch(`/admin/orders/${orderId}/assign`, { partnerId });
      toast.success('Partner assigned');
      void fetchOrders();
    } catch (err) {
      toast.error((err as Error).message || 'Assignment failed');
    }
  };

  return (
    <AdminShell>
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616] tracking-tight">
            Order Management
          </h2>
          <p className="text-xs sm:text-sm text-[#525252] mt-0.5">
            Track status, pack orders, and dispatch delivery partners.
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="admin-input !w-auto min-w-[180px] bg-white font-semibold text-xs"
        >
          <option value="All">All Statuses</option>
          {Object.values(ORDER_STATUSES).map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </div>

      <div className="admin-card overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead className="bg-[#F7F8FA] border-b border-[#E8E8E8] text-[11px] font-bold uppercase tracking-wider text-[#525252]">
            <tr>
              <th className="p-4">Order</th>
              <th className="p-4">Customer</th>
              <th className="p-4">Amount</th>
              <th className="p-4">Status</th>
              <th className="p-4">Partner / Pickup OTP</th>
              <th className="p-4">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E8E8]">
            {loading ? (
              <tr>
                <td colSpan={6} className="p-10 text-center text-[#737373]">
                  Loading orders...
                </td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-10 text-center text-[#737373]">
                  No orders found
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr key={order.id} className="hover:bg-[#F7F8FA]/70">
                  <td className="p-4">
                    <p className="font-bold text-[#161616]">{order.orderNumber}</p>
                    <p className="text-xs text-[#737373] tabular-nums">
                      {new Date(order.createdAt).toLocaleString('en-IN')}
                    </p>
                  </td>
                  <td className="p-4">
                    <p className="font-bold text-[#161616]">{order.customer?.name ?? 'Customer'}</p>
                    <p className="text-xs text-[#525252] tabular-nums">{order.customer?.phone}</p>
                  </td>
                  <td className="p-4 tabular-nums">
                    <span className="font-extrabold text-[#161616]">₹{order.totalAmount}</span>
                    <span className="block text-[11px] font-medium text-[#737373]">
                      {order.payment?.method} ({order.payment?.status})
                    </span>
                  </td>
                  <td className="p-4">
                    <span
                      className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-bold uppercase whitespace-nowrap ${statusClass(
                        order.status,
                      )}`}
                    >
                      {order.status.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="p-4 text-xs">
                    {order.deliveryPartner ? (
                      <div>
                        <p className="font-bold text-[#161616]">{order.deliveryPartner.name}</p>
                        {order.pickupOtp && (
                          <p className="text-[#008749] font-extrabold mt-0.5 tabular-nums">
                            Pickup OTP: {order.pickupOtp}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <select
                          value={assignPartnerMap[order.id] ?? ''}
                          onChange={(e) =>
                            setAssignPartnerMap((prev) => ({
                              ...prev,
                              [order.id]: e.target.value,
                            }))
                          }
                          className="border border-[#E8E8E8] bg-[#F7F8FA] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#008749]"
                        >
                          <option value="">Select partner</option>
                          {partners.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} {p.deliveryProfile?.isOnline ? '(Online)' : '(Offline)'}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleAssign(order.id)}
                          className="px-3 py-1.5 bg-[#006B39] hover:bg-[#004D29] text-white rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Assign
                        </button>
                      </div>
                    )}
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(order)}
                        className="px-3 py-2 bg-[#F7F8FA] hover:bg-[#EFFAF3] text-[#006B39] border border-[#E8E8E8] rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        Details
                      </button>
                      {(order.status === 'PLACED' || order.status === 'PAYMENT_VERIFIED') && (
                        <button
                          type="button"
                          onClick={() => void handleStartPacking(order.id)}
                          className="px-3 py-2 bg-[#FFFBE6] hover:bg-[#FFF4B8] text-[#8A6D00] border border-[#F5E066] rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          Start Packing
                        </button>
                      )}
                      {(order.status === 'PLACED' ||
                        order.status === 'PAYMENT_VERIFIED' ||
                        order.status === 'PACKING') && (
                        <button
                          type="button"
                          onClick={() => void handlePack(order.id)}
                          className="px-3.5 py-2 bg-[#008749] hover:bg-[#006B39] text-white rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          Mark Packed
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex justify-end"
          onClick={() => setSelectedOrder(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Order Details"
        >
          <div
            className="w-full max-w-lg bg-white h-full border-l border-[#E8E8E8] p-5 overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#E8E8E8] pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-[#161616]">{selectedOrder.orderNumber}</h3>
                <p className="text-xs text-[#737373]">
                  {new Date(selectedOrder.createdAt).toLocaleString('en-IN')} ·{' '}
                  {selectedOrder.status.replace(/_/g, ' ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                aria-label="Close order details"
                className="w-8 h-8 rounded-full hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Customer & Delivery Address */}
            <div className="rounded-xl border border-[#E8E8E8] p-3.5 space-y-1.5 text-xs">
              <p className="font-bold text-[#161616] uppercase tracking-wider text-[10px]">
                Customer &amp; Delivery Address Snapshot
              </p>
              <p className="text-sm font-bold text-[#161616]">
                {selectedOrder.addressSnapshot.recipientName || selectedOrder.customer?.name || 'Customer'}{' '}
                <span className="font-normal text-[#525252]">
                  ({selectedOrder.addressSnapshot.phone || selectedOrder.customer?.phone})
                </span>
              </p>
              <p className="text-[#525252] flex items-start gap-1.5">
                <MapPin size={14} className="text-[#008749] shrink-0 mt-0.5" />
                <span>
                  {selectedOrder.addressSnapshot.label ? `[${selectedOrder.addressSnapshot.label}] ` : ''}
                  {formatAddr(selectedOrder.addressSnapshot)}
                </span>
              </p>
              {selectedOrder.addressSnapshot.lat !== null &&
                selectedOrder.addressSnapshot.lat !== undefined &&
                selectedOrder.addressSnapshot.lng !== null &&
                selectedOrder.addressSnapshot.lng !== undefined && (
                  <a
                    href={`https://maps.google.com/?q=${selectedOrder.addressSnapshot.lat},${selectedOrder.addressSnapshot.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-[#008749] font-semibold hover:underline"
                  >
                    Open Map ({selectedOrder.addressSnapshot.lat.toFixed(5)},{' '}
                    {selectedOrder.addressSnapshot.lng.toFixed(5)}) →
                  </a>
                )}
              {selectedOrder.estimatedDeliveryMinutes && (
                <p className="text-[#006B39] font-semibold pt-1">
                  ETA: {selectedOrder.estimatedDeliveryMinutes} mins
                  {selectedOrder.estimatedArrivalAt
                    ? ` (by ${new Date(selectedOrder.estimatedArrivalAt).toLocaleTimeString('en-IN', {
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      })})`
                    : ''}
                  {selectedOrder.deliveryZoneName ? ` · ${selectedOrder.deliveryZoneName}` : ''}
                </p>
              )}
            </div>

            {/* Instructions & Custom Note */}
            {((selectedOrder.deliveryInstructions?.length ?? 0) > 0 || selectedOrder.deliveryNote) && (
              <div className="rounded-xl border border-[#CFEBD9] bg-[#EFFAF3] p-3.5 space-y-1.5 text-xs">
                <p className="font-bold text-[#006B39] uppercase tracking-wider text-[10px]">
                  Delivery Instructions
                </p>
                {(selectedOrder.deliveryInstructions?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedOrder.deliveryInstructions!.map((ins) => (
                      <span
                        key={ins}
                        className="px-2 py-0.5 rounded-full bg-white border border-[#CFEBD9] text-[#006B39] font-semibold"
                      >
                        {ins}
                      </span>
                    ))}
                  </div>
                )}
                {selectedOrder.deliveryNote && (
                  <p className="text-[#161616] italic">&ldquo;{selectedOrder.deliveryNote}&rdquo;</p>
                )}
              </div>
            )}

            {/* Items */}
            <div className="rounded-xl border border-[#E8E8E8] p-3.5 space-y-2">
              <p className="font-bold text-[#161616] uppercase tracking-wider text-[10px]">
                Ordered Items ({selectedOrder.items.length})
              </p>
              <div className="divide-y divide-[#E8E8E8]">
                {selectedOrder.items.map((item) => (
                  <div key={item.id} className="py-2 flex items-center gap-3 text-xs">
                    <img
                      src={getProductImageUrl(item.productImage)}
                      alt={item.productName}
                      className="w-10 h-10 object-contain rounded border border-[#E8E8E8] bg-[#F7F8FA]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-[#161616] truncate">{item.productName}</p>
                      <p className="text-[#737373]">
                        {item.variantLabel ? `${item.variantLabel} · ` : ''}
                        {item.quantity} × {formatInrFromPaise(item.unitPricePaise)}
                      </p>
                    </div>
                    <span className="font-bold text-[#161616] tabular-nums">
                      {formatInrFromPaise(item.lineTotalPaise)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Fee Breakdown */}
            <div className="rounded-xl border border-[#E8E8E8] p-3.5 space-y-1.5 text-xs">
              <p className="font-bold text-[#161616] uppercase tracking-wider text-[10px] mb-1">
                Bill Breakdown ({selectedOrder.payment?.method} · {selectedOrder.payment?.status})
              </p>
              <div className="flex justify-between">
                <span className="text-[#525252]">Item Subtotal</span>
                <span className="tabular-nums">{formatInrFromPaise(selectedOrder.subtotalPaise)}</span>
              </div>
              {(selectedOrder.productDiscountPaise ?? 0) > 0 && (
                <div className="flex justify-between text-[#008749]">
                  <span>Product Discount (MRP savings)</span>
                  <span className="tabular-nums">
                    -{formatInrFromPaise(selectedOrder.productDiscountPaise ?? 0)}
                  </span>
                </div>
              )}
              {selectedOrder.discountPaise > 0 && (
                <div className="flex justify-between text-[#008749]">
                  <span>Coupon ({selectedOrder.couponCode})</span>
                  <span className="tabular-nums">
                    -{formatInrFromPaise(selectedOrder.discountPaise)}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[#525252]">Delivery Fee</span>
                <span className="tabular-nums">
                  {selectedOrder.deliveryChargePaise === 0
                    ? 'FREE'
                    : formatInrFromPaise(selectedOrder.deliveryChargePaise)}
                </span>
              </div>
              {(selectedOrder.distanceFeePaise ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#525252]">Distance Charge</span>
                  <span className="tabular-nums">
                    {formatInrFromPaise(selectedOrder.distanceFeePaise ?? 0)}
                  </span>
                </div>
              )}
              {(selectedOrder.handlingFeePaise ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#525252]">Handling Fee</span>
                  <span className="tabular-nums">
                    {formatInrFromPaise(selectedOrder.handlingFeePaise ?? 0)}
                  </span>
                </div>
              )}
              {(selectedOrder.platformFeePaise ?? 0) > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#525252]">Platform Fee</span>
                  <span className="tabular-nums">
                    {formatInrFromPaise(selectedOrder.platformFeePaise ?? 0)}
                  </span>
                </div>
              )}
              {selectedOrder.taxPaise > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#525252]">Taxes</span>
                  <span className="tabular-nums">{formatInrFromPaise(selectedOrder.taxPaise)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[#E8E8E8] text-sm font-extrabold text-[#161616]">
                <span>Final Payable</span>
                <span className="tabular-nums">{formatInrFromPaise(selectedOrder.totalPaise)}</span>
              </div>
              {selectedOrder.deliveryPartner && (
                <p className="pt-1 text-[#525252]">
                  Assigned Partner:{' '}
                  <strong className="text-[#161616]">{selectedOrder.deliveryPartner.name}</strong> (
                  {selectedOrder.deliveryPartner.phone})
                </p>
              )}
            </div>

            {/* Admin Tracking Controls */}
            {selectedOrder.status !== 'DELIVERED' && selectedOrder.status !== 'CANCELLED' && (
              <div className="rounded-xl border border-[#E8E8E8] p-3.5 space-y-3 text-xs">
                <p className="font-bold text-[#161616] uppercase tracking-wider text-[10px]">
                  Tracking &amp; Exception Controls
                </p>
                <div className="flex gap-2 items-center">
                  <input
                    type="number"
                    min="1"
                    max="300"
                    value={etaInput}
                    onChange={(e) => setEtaInput(e.target.value)}
                    className="admin-input !w-24 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await adminApi.patch(`/admin/orders/${selectedOrder.id}/eta`, {
                          estimatedDeliveryMinutes: Number(etaInput),
                        });
                        toast.success('ETA updated');
                        void fetchOrders();
                      } catch (err) {
                        toast.error((err as Error).message);
                      }
                    }}
                    className="px-3 py-2 rounded-lg bg-[#EFFAF3] text-[#006B39] font-bold cursor-pointer"
                  >
                    Update ETA (mins)
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await adminApi.post(
                          `/admin/orders/${selectedOrder.id}/regenerate-delivery-otp`,
                          {},
                        );
                        toast.success('Fresh delivery OTP generated');
                        void fetchOrders();
                      } catch (err) {
                        toast.error((err as Error).message);
                      }
                    }}
                    className="px-3 py-2 rounded-lg border border-[#E8E8E8] font-bold cursor-pointer"
                  >
                    Regen OTP
                  </button>
                </div>

                <div className="flex gap-2 items-center pt-2 border-t border-[#E8E8E8]">
                  <input
                    type="text"
                    placeholder="Mandatory reason for exception completion..."
                    value={exceptionReason}
                    onChange={(e) => setExceptionReason(e.target.value)}
                    className="admin-input flex-1"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (exceptionReason.trim().length < 5) {
                        toast.error('Enter at least 5 characters reason');
                        return;
                      }
                      try {
                        await adminApi.patch(
                          `/admin/orders/${selectedOrder.id}/complete-exception`,
                          { reason: exceptionReason.trim() },
                        );
                        toast.success('Order completed via admin exception');
                        setExceptionReason('');
                        setSelectedOrder(null);
                        void fetchOrders();
                      } catch (err) {
                        toast.error((err as Error).message);
                      }
                    }}
                    className="px-3 py-2 rounded-lg bg-[#008749] text-white font-bold whitespace-nowrap cursor-pointer"
                  >
                    Complete
                  </button>
                </div>
              </div>
            )}

            {/* Refund Update for Cancelled Prepaid */}
            {selectedOrder.status === 'CANCELLED' &&
              selectedOrder.refundStatus &&
              selectedOrder.refundStatus !== 'NOT_APPLICABLE' && (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 space-y-2 text-xs">
                  <p className="font-bold text-[#DC2626] uppercase tracking-wider text-[10px]">
                    Refund Management ({selectedOrder.refundStatus.replace(/_/g, ' ')})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={refundStatusInput}
                      onChange={(e) => setRefundStatusInput(e.target.value)}
                      className="admin-input !w-auto"
                    >
                      <option value="PENDING_INITIATION">Pending Initiation</option>
                      <option value="INITIATED">Initiated</option>
                      <option value="COMPLETED">Completed</option>
                      <option value="FAILED">Failed</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Refund Reference ID"
                      value={refundRefInput}
                      onChange={(e) => setRefundRefInput(e.target.value)}
                      className="admin-input flex-1 min-w-[140px]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await adminApi.patch(`/admin/orders/${selectedOrder.id}/refund`, {
                            refundStatus: refundStatusInput,
                            refundReference: refundRefInput.trim() || null,
                          });
                          toast.success('Refund status updated');
                          void fetchOrders();
                        } catch (err) {
                          toast.error((err as Error).message);
                        }
                      }}
                      className="px-3 py-2 rounded-lg bg-[#DC2626] text-white font-bold cursor-pointer"
                    >
                      Save Refund
                    </button>
                  </div>
                </div>
              )}

            {/* Customer Rating */}
            {selectedOrder.rating && (
              <div className="rounded-xl border border-[#F5E066] bg-[#FFFBE6] p-3.5 text-xs space-y-1">
                <p className="font-bold text-[#8A6D00] uppercase tracking-wider text-[10px]">
                  Customer Delivery Rating
                </p>
                <p className="font-extrabold text-[#161616]">
                  {'★'.repeat(selectedOrder.rating.stars)} ({selectedOrder.rating.stars}/5)
                </p>
                {selectedOrder.rating.tags.length > 0 && (
                  <p className="text-[#525252]">{selectedOrder.rating.tags.join(' · ')}</p>
                )}
                {selectedOrder.rating.comment && (
                  <p className="italic text-[#161616]">&ldquo;{selectedOrder.rating.comment}&rdquo;</p>
                )}
              </div>
            )}

            {/* Order Status History */}
            {selectedOrder.statusHistory?.length > 0 && (
              <div className="rounded-xl border border-[#E8E8E8] p-3.5 space-y-2 text-xs">
                <p className="font-bold text-[#161616] uppercase tracking-wider text-[10px]">
                  Status History
                </p>
                <ol className="space-y-1.5">
                  {selectedOrder.statusHistory.map((h) => (
                    <li key={h.id} className="flex justify-between gap-2 border-l-2 border-[#008749] pl-2.5">
                      <span>
                        <strong>{h.status.replace(/_/g, ' ')}</strong>
                        {h.reason ? ` — ${h.reason}` : h.note ? ` — ${h.note}` : ''}
                      </span>
                      <span className="text-[#737373] tabular-nums shrink-0">
                        {new Date(h.createdAt).toLocaleTimeString('en-IN')}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>
      )}
    </AdminShell>
  );
}
