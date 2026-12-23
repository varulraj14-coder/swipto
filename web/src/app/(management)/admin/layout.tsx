'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { USER_ROLES } from '@/shared/constants';
import { RoleGuard } from '@/components/auth/RoleGuard';
import { AdminProvider } from '@/providers/AdminProvider';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (pathname === '/admin/login') {
    return <>{children}</>;
  }

  return (
    <RoleGuard allowedRoles={[USER_ROLES.ADMIN]}>
      <AdminProvider>{children}</AdminProvider>
    </RoleGuard>
  );
}
