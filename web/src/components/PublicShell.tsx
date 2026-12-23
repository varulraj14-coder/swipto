'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Navbar } from '@/components/Navbar';
import { StickyCartBar } from '@/components/StickyCartBar';
import { BottomNav } from '@/components/BottomNav';

export function PublicShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (
    pathname === '/' ||
    pathname.startsWith('/category/') ||
    pathname.startsWith('/product/')
  ) {
    return <>{children}</>;
  }

  return (
    <div className="swipto-store min-h-screen pb-24 md:pb-0">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <Navbar />
      <main id="main-content">{children}</main>
      <StickyCartBar />
      <BottomNav />
    </div>
  );
}
