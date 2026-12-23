'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Heart,
  LifeBuoy,
  LogOut,
  MapPin,
  Package,
  RotateCcw,
  UserRound,
} from 'lucide-react';
import { useStore } from '@/providers/StoreProvider';
import { customerApi } from '@/lib/api';
import { SOCKET_EVENTS } from '@/shared/types';
import { LogoutConfirmModal } from '@/components/account/LogoutConfirmModal';

const SIDEBAR_ITEMS = [
  { href: '/profile', label: 'My Profile', Icon: UserRound },
  { href: '/orders', label: 'My Orders', Icon: Package },
  { href: '/account/addresses', label: 'Saved Addresses', Icon: MapPin },
  { href: '/wishlist', label: 'Wishlist', Icon: Heart },
  { href: '/account/notifications', label: 'Notifications', Icon: Bell },
  { href: '/account/returns', label: 'Returns & Refunds', Icon: RotateCcw },
  { href: '/account/support', label: 'Help & Support', Icon: LifeBuoy },
] as const;

export function AccountFrame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout, socket } = useStore();
  const [unreadCount, setUnreadCount] = useState(0);
  const [showLogout, setShowLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Full-width layout on /orders/[orderId] (code(7).html) and /account/support (code(10).html)
  const isSidebarRoute =
    path === '/profile' ||
    path === '/orders' ||
    path === '/account/addresses' ||
    path === '/wishlist' ||
    path === '/account/notifications' ||
    path === '/account/returns';

  useEffect(() => {
    if (!isAuthenticated || !isSidebarRoute) return;
    let cancelled = false;
    customerApi
      .get<{ success: true; unreadCount?: number }>('/notifications')
      .then((res) => {
        if (!cancelled) setUnreadCount(res.unreadCount ?? 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, isSidebarRoute, path]);

  useEffect(() => {
    if (!socket) return;
    const onNotif = () => setUnreadCount((c) => c + 1);
    socket.on(SOCKET_EVENTS.ORDER_NOTIFICATION, onNotif);
    return () => {
      socket.off(SOCKET_EVENTS.ORDER_NOTIFICATION, onNotif);
    };
  }, [socket]);

  const handleConfirmLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setShowLogout(false);
      router.push('/');
    } finally {
      setLoggingOut(false);
    }
  };

  if (!isSidebarRoute) {
    return <div className="bg-[#F7F8FA] min-h-[calc(100vh-64px)]">{children}</div>;
  }

  return (
    <div className="bg-[#F7F8FA] min-h-[calc(100vh-64px)]">
      <div className="max-w-[1320px] mx-auto px-4 lg:px-6 py-6 flex flex-col lg:flex-row gap-6 items-start">
        <aside className="w-full lg:w-[260px] shrink-0 bg-white border border-[#E8E8E8] rounded-[12px] p-3 lg:sticky lg:top-20">
          {user && (
            <div className="hidden lg:flex items-center gap-3 px-2.5 pb-3.5 mb-2 border-b border-[#E8E8E8]">
              <div className="w-10 h-10 rounded-full bg-[#FFD600] text-[#161616] font-extrabold text-base flex items-center justify-center shrink-0">
                {user.name?.charAt(0)?.toUpperCase() || 'U'}
              </div>
              <div className="min-w-0">
                <p className="text-[14px] font-bold text-[#161616] truncate">{user.name}</p>
                <p className="text-[12px] text-[#737373] truncate">{user.email}</p>
              </div>
            </div>
          )}

          <nav
            aria-label="Account navigation"
            className="flex lg:flex-col overflow-x-auto gap-1 no-scrollbar"
          >
            {SIDEBAR_ITEMS.map(({ href, label, Icon }) => {
              const active = path === href;
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-[10px] text-[14px] whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#EFFAF3] text-[#006B39] font-semibold'
                      : 'text-[#525252] font-medium hover:bg-[#F7F8FA] hover:text-[#161616]'
                  }`}
                >
                  <Icon size={19} className={active ? 'text-[#006B39]' : 'text-[#737373]'} />
                  <span className="flex-1">{label}</span>
                  {href === '/account/notifications' && unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#008749] text-white text-[11px] font-bold tabular-nums">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setShowLogout(true)}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-[10px] text-[14px] font-medium text-[#DC2626] hover:bg-[#FEF2F2] whitespace-nowrap shrink-0 text-left cursor-pointer"
            >
              <LogOut size={19} />
              <span>Logout</span>
            </button>
          </nav>
        </aside>

        <main className="flex-1 w-full min-w-0">{children}</main>
      </div>

      <LogoutConfirmModal
        open={showLogout}
        onClose={() => setShowLogout(false)}
        onConfirm={() => void handleConfirmLogout()}
        loading={loggingOut}
      />
    </div>
  );
}
