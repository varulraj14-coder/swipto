'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, LayoutGrid, ShoppingBag, User } from 'lucide-react';
import { useStore } from '@/providers/StoreProvider';

export function BottomNav() {
  const pathname = usePathname();
  const { cartCount } = useStore();

  const shouldRender =
    pathname === '/' ||
    pathname.startsWith('/category') ||
    pathname.startsWith('/search') ||
    pathname === '/profile' ||
    pathname === '/orders';
  if (!shouldRender) return null;

  const items = [
    { name: 'Home', href: '/', icon: Home, match: (p: string) => p === '/' },
    {
      name: 'Categories',
      href: '/category/all',
      icon: LayoutGrid,
      match: (p: string) => p.startsWith('/category') || p.startsWith('/search'),
    },
    { name: 'Cart', href: '/cart', icon: ShoppingBag, badge: cartCount, match: (p: string) => p === '/cart' },
    {
      name: 'Account',
      href: '/profile',
      icon: User,
      match: (p: string) => p === '/profile' || p === '/orders',
    },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-card-border z-50 px-2 h-16 flex items-center justify-around"
    >
      {items.map((item) => {
        const active = item.match(pathname);
        const Icon = item.icon;
        return (
          <Link
            key={item.name}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`min-w-[60px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold rounded-xl px-2 transition-colors ${
              active ? 'text-brand-primary' : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <div className="relative">
              <Icon size={20} strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
              {item.badge && item.badge > 0 ? (
                <span className="absolute -top-1.5 -right-2.5 bg-brand-primary text-white text-[9px] font-extrabold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center tabular-nums">
                  {item.badge}
                </span>
              ) : null}
            </div>
            <span>{item.name}</span>
          </Link>
        );
      })}
    </nav>
  );
}
