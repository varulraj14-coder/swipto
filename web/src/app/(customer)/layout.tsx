'use client';

import { AccountFrame } from '@/components/AccountFrame';
import React from 'react';
import { usePathname } from 'next/navigation';
import { Navbar } from '@/components/Navbar';
import { StickyCartBar } from '@/components/StickyCartBar';
import { BottomNav } from '@/components/BottomNav';
import { RoleGuard } from '@/components/auth/RoleGuard';
import { CheckoutHeader } from '@/components/checkout/CheckoutHeader';
import { TrackingHeader } from '@/components/tracking/TrackingHeader';
import { USER_ROLES } from '@/shared/constants';

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const buying = ['/checkout', '/payment'].includes(pathname);
  const tracking =
    pathname.startsWith('/order-success/') || pathname.startsWith('/track/');
  const focused = buying || tracking;
  const isPublicCart = pathname === '/cart';

  return (
    <div
      className={`swipto-store min-h-screen ${
        focused ? 'bg-[#F7F8FA] flex flex-col' : 'pb-24 md:pb-0'
      }`}
    >
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      {buying ? (
        <CheckoutHeader step={pathname === '/payment' ? 'payment' : 'checkout'} />
      ) : tracking ? (
        <TrackingHeader />
      ) : (
        <Navbar />
      )}
      <div id="main-content" className={focused ? 'flex-1 flex flex-col' : undefined}>
        {isPublicCart ? (
          children
        ) : (
          <RoleGuard allowedRoles={[USER_ROLES.CUSTOMER]}>
            {focused ? children : <AccountFrame>{children}</AccountFrame>}
          </RoleGuard>
        )}
      </div>
      {!focused && (
        <>
          <StickyCartBar />
          <BottomNav />
        </>
      )}
    </div>
  );
}
