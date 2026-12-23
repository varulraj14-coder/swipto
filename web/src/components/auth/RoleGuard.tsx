'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldAlert, ArrowRight, LogOut } from 'lucide-react';
import type { UserRoleType } from '@/shared/constants';
import { getDefaultRouteForRole, useAuth } from '@/providers/AuthProvider';

interface RoleGuardProps {
  allowedRoles: UserRoleType[];
  children: React.ReactNode;
}

export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, authLoading, logout } = useAuth();

  useEffect(() => {
    if (!authLoading && !user) {
      const target = pathname ? `?redirect=${encodeURIComponent(pathname)}` : '';
      router.replace(`/login${target}`);
    }
  }, [authLoading, user, pathname, router]);

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-main-bg">
        <div
          role="status"
          aria-label="Verifying access"
          className="w-10 h-10 border-4 border-brand-primary border-t-transparent rounded-full animate-spin"
        />
      </div>
    );
  }

  if (!allowedRoles.includes(user.role)) {
    const portalHref = getDefaultRouteForRole(user.role);
    return (
      <div className="min-h-screen flex items-center justify-center bg-main-bg px-4 py-12">
        <div className="max-w-md w-full bg-white border border-card-border rounded-2xl p-6 sm:p-8 shadow-sm text-center">
          <div className="w-12 h-12 rounded-xl bg-[#FDECEC] text-[#C62828] flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-extrabold text-text-primary">
            Access Denied
          </h1>
          <p className="text-sm text-text-secondary mt-2">
            Your account ({user.email}) is signed in as{' '}
            <span className="font-semibold text-text-primary">{user.role}</span> and does not
            have permission to view this area.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href={portalHref}
              className="btn-primary text-sm inline-flex items-center justify-center gap-2"
            >
              Go to your portal
              <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={() => void logout()}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-card-border bg-white text-sm font-semibold text-text-primary hover:bg-surface-muted inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
