'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Banknote,
  BarChart2,
  Bell,
  ChevronRight,
  CreditCard,
  ExternalLink,
  Eye,
  Footprints,
  History,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LayoutList,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageSquareText,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PanelTop,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  TrendingUp,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useAdmin } from '@/providers/AdminProvider';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { title: 'Dashboard', href: '/admin', icon: BarChart2 },
      { title: 'Analytics', href: '/admin/analytics', icon: TrendingUp },
      { title: 'Orders', href: '/admin/orders', icon: ShoppingCart },
      { title: 'Live Delivery Map', href: '/admin/live-map', icon: MapPin },
      { title: 'Customers', href: '/admin/customers', icon: Users },
      { title: 'Notifications', href: '/admin/notifications', icon: Bell },
      { title: 'Support & Returns', href: '/admin/requests', icon: MessageSquareText },
      { title: 'Auth Settings', href: '/admin/auth-settings', icon: Settings },
      { title: 'Business Settings', href: '/admin/business-settings', icon: Settings },
    ],
  },
  {
    label: 'STOREFRONT MANAGEMENT',
    items: [
      { title: 'Homepage Overview', href: '/admin/storefront', icon: Sparkles },
      { title: 'Header Settings', href: '/admin/storefront/header', icon: PanelTop },
      { title: 'Main Hero Banners', href: '/admin/storefront/hero-banners', icon: ImageIcon },
      { title: 'Secondary Banners', href: '/admin/storefront/secondary-banners', icon: LayoutGrid },
      { title: 'Homepage Categories', href: '/admin/storefront/categories', icon: Layers },
      { title: 'Category Page Settings', href: '/admin/storefront/category-settings', icon: SlidersHorizontal },
      { title: 'Product Sections', href: '/admin/storefront/sections', icon: LayoutList },
      { title: 'Promotional Banners', href: '/admin/storefront/promotions', icon: Megaphone },
      { title: 'Footer Settings', href: '/admin/storefront/footer', icon: Footprints },
      { title: 'Homepage Layout', href: '/admin/storefront/layout', icon: SlidersHorizontal },
      { title: 'Live Preview', href: '/admin/storefront/preview', icon: Eye },
    ],
  },
  {
    label: 'Catalog Management',
    items: [
      { title: 'Main Categories', href: '/admin/categories', icon: Layers },
      { title: 'Subcategories', href: '/admin/subcategories', icon: LayoutGrid },
      { title: 'Products', href: '/admin/products', icon: Package },
      { title: 'Banners', href: '/admin/banners', icon: ImageIcon },
      { title: 'Coupons', href: '/admin/coupons', icon: Ticket },
    ],
  },
  {
    label: 'Dispatch & Finance',
    items: [
      { title: 'Delivery Settings', href: '/admin/delivery-settings', icon: SlidersHorizontal },
      { title: 'Delivery Partners', href: '/admin/delivery-partners', icon: Truck },
      { title: 'Daily Closing', href: '/admin/daily-closing', icon: Banknote },
      { title: 'Settlement History', href: '/admin/daily-closing/history', icon: History },
      { title: 'Payments', href: '/admin/payments', icon: CreditCard },
    ],
  },
] as const;

const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label })));

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading, logout } = useAdmin();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  if (loading) {
    return (
      <div className="swipto-store swipto-admin min-h-screen flex items-center justify-center bg-[#F7F8FA]">
        <div
          role="status"
          aria-label="Loading Swipto Admin"
          className="w-10 h-10 border-4 border-[#008749] border-t-transparent rounded-full animate-spin"
        />
      </div>
    );
  }

  if (!user) return null;

  const activeMeta =
    ALL_ITEMS.find((m) => (m.href === '/admin' ? pathname === '/admin' : pathname === m.href)) ??
    ALL_ITEMS.find((m) => m.href !== '/admin' && pathname.startsWith(m.href)) ?? {
      title: 'Admin Console',
      group: 'Overview',
    };

  const renderNav = (isMobile: boolean) => (
    <>
      <div className="px-4 py-3.5 border-b border-[#E8E8E8] flex items-center justify-between gap-2 min-h-[72px]">
        <Link href="/admin" className="flex items-center gap-2.5 min-w-0" aria-label="Swipto Admin">
          {collapsed && !isMobile ? (
            <img
              src="/images/brand/swipto-icon.png"
              alt="swipto"
              className="w-9 h-9 object-contain shrink-0 block"
            />
          ) : (
            <span className="flex flex-col min-w-0">
              <img
                src="/images/brand/swipto-logo.png"
                alt="swipto"
                className="h-7 w-auto object-contain block"
              />
              <span className="text-[10px] font-bold text-[#006B39] tracking-[0.12em] uppercase mt-1 truncate">
                Admin Console
              </span>
            </span>
          )}
        </Link>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#525252] hover:bg-[#F7F8FA] hover:text-[#161616] cursor-pointer"
          >
            <X size={18} />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#737373] hover:bg-[#F7F8FA] hover:text-[#008749] cursor-pointer shrink-0 transition-colors"
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        )}
      </div>

      <nav aria-label="Admin navigation" className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {(!collapsed || isMobile) && (
              <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#737373]">
                {group.label}
              </p>
            )}
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === '/admin' || item.href === '/admin/storefront'
                    ? pathname === item.href
                    : pathname === item.href ||
                      (item.href !== '/admin/daily-closing' && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={collapsed && !isMobile ? item.title : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 px-3 py-2.5 min-h-[42px] rounded-xl text-sm transition-colors ${
                      active
                        ? 'bg-[#EFFAF3] text-[#006B39] font-bold border border-[#D4EFE0]'
                        : 'text-[#525252] font-medium hover:bg-[#F7F8FA] hover:text-[#161616] border border-transparent'
                    } ${collapsed && !isMobile ? 'justify-center px-0' : ''}`}
                  >
                    <Icon
                      size={18}
                      aria-hidden="true"
                      className={`shrink-0 ${active ? 'text-[#008749]' : 'text-[#737373]'}`}
                    />
                    {(!collapsed || isMobile) && <span className="truncate">{item.title}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-[#E8E8E8] space-y-1">
        <Link
          href="/"
          title={collapsed && !isMobile ? 'View Storefront' : undefined}
          className={`flex items-center gap-3 px-3 py-2.5 min-h-[42px] w-full text-sm font-semibold text-[#006B39] bg-[#EFFAF3] hover:bg-[#DDF3E6] rounded-xl transition-colors ${
            collapsed && !isMobile ? 'justify-center px-0' : ''
          }`}
        >
          <ExternalLink size={17} aria-hidden="true" className="shrink-0" />
          {(!collapsed || isMobile) && <span>View Storefront</span>}
        </Link>
        <button
          type="button"
          onClick={() => void logout()}
          title={collapsed && !isMobile ? 'Sign Out' : undefined}
          className={`flex items-center gap-3 px-3 py-2.5 min-h-[42px] w-full text-sm font-semibold text-[#525252] hover:text-[#DC2626] rounded-xl hover:bg-[#FEF2F2] transition-colors cursor-pointer ${
            collapsed && !isMobile ? 'justify-center px-0' : ''
          }`}
        >
          <LogOut size={17} aria-hidden="true" className="shrink-0" />
          {(!collapsed || isMobile) && <span>Sign Out</span>}
        </button>
      </div>
    </>
  );

  return (
    <div className="swipto-store swipto-admin flex min-h-screen bg-[#F7F8FA] text-[#161616]">
      {/* Desktop Collapsible White Sidebar */}
      <aside
        className={`hidden lg:flex bg-white text-[#161616] flex-col shrink-0 border-r border-[#E8E8E8] sticky top-0 h-screen transition-all duration-200 ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        {renderNav(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex bg-black/40"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] bg-white text-[#161616] flex flex-col h-full border-r border-[#E8E8E8]"
            onClick={(e) => e.stopPropagation()}
          >
            {renderNav(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#F7F8FA]">
        <header className="sticky top-0 z-30 bg-white border-b border-[#E8E8E8] min-h-[72px] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-w-[42px] min-h-[42px] rounded-xl border border-[#E8E8E8] bg-[#F7F8FA] flex items-center justify-center text-[#161616] hover:bg-[#EFFAF3] hover:text-[#008749] cursor-pointer"
            >
              <Menu size={19} />
            </button>
            <div className="min-w-0">
              <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-[#737373]">
                <span>Swipto Admin</span>
                <ChevronRight size={12} aria-hidden="true" />
                <span>{activeMeta.group}</span>
              </div>
              <h1 className="text-base sm:text-xl font-extrabold text-[#161616] truncate leading-tight tracking-tight">
                {activeMeta.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFFBE6] text-[#161616] border border-[#F5E066] text-xs font-bold hover:bg-[#FFF4B8] transition-colors"
            >
              <img src="/images/brand/swipto-icon.png" alt="" className="w-4 h-4 object-contain shrink-0" />
              <span>Storefront</span>
            </Link>
            <div className="h-6 w-px bg-[#E8E8E8] hidden sm:block" />
            <div className="text-right hidden sm:block">
              <p className="text-[10px] font-bold text-[#008749] uppercase tracking-wider">
                Admin
              </p>
              <p className="text-sm font-bold text-[#161616] leading-tight">{user.name}</p>
            </div>
            <div
              aria-hidden="true"
              className="w-10 h-10 rounded-xl bg-[#EFFAF3] text-[#006B39] font-extrabold flex items-center justify-center border border-[#CFEBD9]"
            >
              {user.name.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1352px] w-full mx-auto overflow-x-hidden">
          {children}
        </main>
      </div>
    </div>
  );
}
