'use client';

import React from 'react';
import { USER_ROLES } from '@/shared/constants';
import { RoleGuard } from '@/components/auth/RoleGuard';
import { DeliveryShell } from '@/components/delivery/DeliveryShell';

export default function DeliveryLayout({ children }: { children: React.ReactNode }) {
  return (
    <RoleGuard allowedRoles={[USER_ROLES.DELIVERY_PARTNER]}>
      <DeliveryShell>{children}</DeliveryShell>
    </RoleGuard>
  );
}
