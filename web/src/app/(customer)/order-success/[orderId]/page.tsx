'use client';

import { use } from 'react';
import { OrderTrackingView } from '@/components/tracking/OrderTrackingView';

export default function OrderSuccessPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = use(params);
  return <OrderTrackingView orderId={orderId} />;
}
