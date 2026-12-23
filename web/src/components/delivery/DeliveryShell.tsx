'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bike, ClipboardList, IndianRupee, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '@/providers/AuthProvider';

const NAV_ITEMS = [
  { title: 'Operations', href: '/delivery', icon: Bike },
  { title: 'My Deliveries', href: '/delivery/orders', icon: ClipboardList },
  { title: 'Earnings & Settlements', href: '/delivery/earnings', icon: IndianRupee },
] as const;

export function DeliveryShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    <div className="min-h-screen bg-[#111417] text-white flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-[#1B2026] border-r border-[#303843] shrink-0">
        <div className="h-16 px-4 border-b border-[#303843] flex items-center gap-2.5">
          <img
            src="/images/brand/swipto-icon.png"
            alt="swipto"
            className="w-8 h-8 object-contain shrink-0 block"
          />
          <div className="flex flex-col">
            <span className="font-display text-lg font-extrabold leading-none text-white tracking-tight">
              swipto
            </span>
            <span className="text-[10px] font-bold tracking-[0.16em] text-[#A1ACB8] mt-0.5">
              DELIVERY PARTNER
            </span>
          </div>
        </div>

        <nav aria-label="Delivery navigation" className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/delivery'
                ? pathname === '/delivery'
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold min-h-[48px] transition-colors ${
                  active
                    ? 'bg-brand-primary text-white'
                    : 'text-[#A1ACB8] hover:bg-[#242A32] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.title}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#303843]">
          <div className="px-3 py-2 mb-2">
            <p className="text-xs font-semibold text-white truncate">{user?.name}</p>
            <p className="text-[11px] text-[#A1ACB8] truncate">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-[#A1ACB8] hover:bg-[#242A32] hover:text-white min-h-[48px] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="md:hidden h-16 px-4 bg-[#1B2026] border-b border-[#303843] flex items-center justify-between">
        <Link href="/delivery" className="flex items-center gap-2">
          <img
            src="/images/brand/swipto-icon.png"
            alt="swipto"
            className="w-8 h-8 object-contain shrink-0 block"
          />
          <span className="font-display text-lg font-extrabold text-white tracking-tight">
            swipto rider
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle delivery navigation"
          className="w-11 h-11 rounded-xl bg-[#242A32] flex items-center justify-center text-white"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {mobileOpen && (
        <div className="md:hidden bg-[#1B2026] border-b border-[#303843] p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/delivery'
                ? pathname === '/delivery'
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold min-h-[48px] ${
                  active ? 'bg-brand-primary text-white' : 'text-[#A1ACB8] hover:bg-[#242A32]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.title}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-semibold text-[#A1ACB8] hover:bg-[#242A32] min-h-[48px]"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">{children}</main>
    </div>
  );
}
