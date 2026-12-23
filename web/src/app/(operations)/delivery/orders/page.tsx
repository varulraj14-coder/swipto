'use client';

import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { deliveryApi } from '@/lib/api';
import { formatInr } from '@/shared/constants';
import type { OrderDto } from '@/shared/types';

export default function DeliveryOrdersPage() {
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await deliveryApi.get<{ success: true; orders: OrderDto[] }>('/delivery/orders');
        setOrders(res.orders);
      } catch (err) {
        toast.error((err as Error).message || 'Failed to load deliveries');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
          My Deliveries
        </h1>
        <p className="text-sm text-[#A1ACB8] mt-1">
          Orders assigned to and completed by you.
        </p>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-4 border-brand-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-[#1B2026] border border-[#303843] rounded-2xl p-8 text-center text-sm text-[#A1ACB8]">
          No delivery orders found yet.
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <div
              key={order.id}
              className="bg-[#1B2026] border border-[#303843] rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div>
                <p className="text-sm font-bold text-white">Order #{order.orderNumber}</p>
                <p className="text-xs text-[#A1ACB8] mt-1">
                  {order.addressSnapshot.street}, {order.addressSnapshot.city} -{' '}
                  {order.addressSnapshot.pincode}
                </p>
                <p className="text-xs text-[#A1ACB8] mt-0.5">
                  {new Date(order.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="text-right">
                <span className="inline-flex px-3 py-1 rounded-full text-xs font-bold bg-[#242A32] text-white">
                  {order.status}
                </span>
                <p className="text-sm font-extrabold text-white tabular-nums mt-1.5">
                  {formatInr(order.totalAmount)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
