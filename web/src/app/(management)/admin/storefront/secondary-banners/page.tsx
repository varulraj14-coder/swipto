'use client';

import React from 'react';
import { AdminShell } from '@/components/admin/AdminShell';
import { BannerSlotManager } from '@/components/admin/BannerSlotManager';

export default function SecondaryBannersPage() {
  return (
    <AdminShell>
      <BannerSlotManager initialView="secondary" />
    </AdminShell>
  );
}
