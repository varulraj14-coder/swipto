'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  ChevronDown,
  Clock,
  Heart,
  HelpCircle,
  LogOut,
  MapPin,
  Package,
  RotateCcw,
  Search,
  ShoppingCart,
  User,
} from 'lucide-react';
import type { ProductDto } from '@/shared/types';
import { customerApi, getProductImageUrl } from '@/lib/api';
import { useStore } from '@/providers/StoreProvider';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    isAuthenticated,
    cartCount,
    cartSubtotal,
    selectedLocation,
    setSelectedLocation,
    logout,
  } = useStore();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ProductDto[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const preferred =
    user?.addresses?.find((a) => a.isDefault) ?? user?.addresses?.[0];
  const fallback = preferred ? preferred.city + ', ' + preferred.pincode : '';
  const [cityInput, setCityInput] = useState(
    selectedLocation?.label || fallback,
  );
  const searchRef = useRef<HTMLDivElement | null>(null);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowResults(false);
      }
      if (
        profileRef.current &&
        !profileRef.current.contains(e.target as Node)
      ) {
        setShowProfileMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowResults(false);
        setShowProfileMenu(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (query.trim().length > 1) {
        try {
          const res = await customerApi.get<{
            success: true;
            products: ProductDto[];
          }>(
            `/products/autocomplete?query=${encodeURIComponent(query.trim())}`,
          );
          setResults(res.products);
          setShowResults(true);
        } catch {
          setResults([]);
        }
      } else {
        setResults([]);
        setShowResults(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  if (pathname === '/login' || pathname === '/register') return null;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setShowResults(false);
    router.push(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-card-border">
      <div className="max-w-[1352px] mx-auto px-4">
        <div className="flex flex-wrap md:flex-nowrap items-center justify-between min-h-[64px] md:min-h-[72px] gap-3 md:gap-6 py-2">
          {/* Brand + Delivery Location */}
          <div className="flex items-center gap-3 md:gap-5 shrink-0">
            <Link
              href="/"
              className="flex flex-col items-start focus-visible:outline-2"
              aria-label="Swipto Home"
            >
              <img
                src="/images/brand/swipto-logo.png"
                alt="swipto"
                className="h-7 sm:h-8 w-auto object-contain block"
              />
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-brand-secondary tracking-wider uppercase mt-0.5 leading-none">
                <Clock size={10} aria-hidden="true" />
                10 min delivery
              </span>
            </Link>

            <button
              type="button"
              onClick={() => {
                setCityInput(selectedLocation?.label || fallback);
                setShowLocationModal(true);
              }}
              aria-label="Change delivery location"
              className="hidden lg:flex items-center gap-2 bg-main-bg hover:bg-surface-subtle px-3.5 py-2 rounded-xl border border-card-border transition-colors min-h-[44px] cursor-pointer"
            >
              <MapPin
                size={15}
                className="text-brand-primary shrink-0"
                aria-hidden="true"
              />
              <span className="text-xs font-semibold text-text-primary max-w-[165px] truncate">
                {selectedLocation?.label || fallback || 'Select location'}
              </span>
              <ChevronDown
                size={14}
                className="text-text-secondary shrink-0"
                aria-hidden="true"
              />
            </button>
          </div>

          <Link
            className="hidden xl:inline-flex bg-[#fff6cf] text-[#006b39] px-3 py-2 rounded-lg text-sm font-bold"
            href="/offers"
          >
            Offers
          </Link>
          {/* Search Bar */}
          <div
            ref={searchRef}
            className="order-last basis-full md:order-none md:flex-1 md:max-w-xl relative"
          >
            <form
              onSubmit={handleSearchSubmit}
              role="search"
              className="relative"
            >
              <Search
                size={17}
                aria-hidden="true"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary pointer-events-none"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search milk, bread, snacks, fruits..."
                aria-label="Search groceries and daily essentials"
                className="w-full pl-10 pr-4 py-2.5 min-h-[44px] bg-main-bg border border-card-border rounded-xl text-sm text-text-primary placeholder:text-text-secondary/75 focus:bg-white focus:outline-none focus:border-brand-primary transition-colors"
              />
            </form>

            {showResults && results.length > 0 && (
              <div
                role="listbox"
                aria-label="Search suggestions"
                className="absolute left-0 right-0 mt-1.5 bg-white rounded-2xl shadow-lg border border-card-border overflow-hidden z-50 divide-y divide-surface-subtle/60"
              >
                {results.map((p) => (
                  <Link
                    key={p.id}
                    href={`/product/${p.id}`}
                    onClick={() => setShowResults(false)}
                    className="flex items-center gap-3 px-4 py-2.5 hover:bg-main-bg transition-colors min-h-[44px]"
                  >
                    <img
                      src={getProductImageUrl(p.images[0])}
                      alt=""
                      className="w-10 h-10 rounded-lg object-cover bg-surface-muted shrink-0"
                      onError={(e) => {
                        e.currentTarget.src = '/placeholder-product.svg';
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-text-primary truncate">
                        {p.name}
                      </p>
                      <p className="text-xs text-text-secondary">
                        {p.weight} {p.unit}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-brand-primary tabular-nums">
                      ₹{p.price}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-2 md:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setShowLocationModal(true)}
              aria-label="Select delivery location"
              className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl border border-card-border bg-main-bg flex items-center justify-center text-brand-primary hover:bg-surface-subtle transition-colors"
            >
              <MapPin size={18} aria-hidden="true" />
            </button>

            {isAuthenticated && (
              <Link
                href="/wishlist"
                aria-label="Wishlist"
                className="hidden sm:flex min-w-[44px] min-h-[44px] rounded-xl items-center justify-center text-text-secondary hover:bg-main-bg hover:text-brand-primary transition-colors"
              >
                <Heart size={20} aria-hidden="true" />
              </Link>
            )}

            <Link
              href="/cart"
              aria-label={`View cart, ${cartCount} items`}
              className="hidden sm:inline-flex items-center gap-2.5 bg-brand-primary hover:bg-brand-primary-hover text-white px-4 py-2 min-h-[44px] rounded-xl font-bold text-xs transition-colors"
            >
              <ShoppingCart size={17} aria-hidden="true" />
              {cartCount > 0 ? (
                <span className="flex items-center gap-1.5 tabular-nums">
                  <span>{cartCount} items</span>
                  <span aria-hidden="true" className="opacity-60">
                    •
                  </span>
                  <span>₹{cartSubtotal}</span>
                </span>
              ) : (
                <span>Cart</span>
              )}
            </Link>

            {!isAuthenticated ? (
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] rounded-xl border border-card-border bg-white text-xs font-bold text-text-primary hover:bg-main-bg transition-colors whitespace-nowrap"
              >
                <User size={16} aria-hidden="true" />
                <span className="hidden sm:inline">Login / Sign Up</span>
              </Link>
            ) : (
              <div ref={profileRef} className="relative">
                <button
                  type="button"
                  onClick={() => setShowProfileMenu((v) => !v)}
                  aria-expanded={showProfileMenu}
                  aria-haspopup="menu"
                  aria-label="Account menu"
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 min-h-[44px] rounded-xl border border-card-border bg-main-bg hover:bg-surface-subtle text-text-primary font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span className="w-7 h-7 rounded-lg bg-brand-primary text-white flex items-center justify-center font-extrabold text-xs">
                    {user?.name?.charAt(0).toUpperCase() || 'U'}
                  </span>
                  <span className="hidden md:inline max-w-[108px] truncate">
                    {user?.name?.split(' ')[0] || 'My Account'}
                  </span>
                  <ChevronDown
                    size={14}
                    className="text-text-secondary hidden md:inline"
                  />
                </button>

                {showProfileMenu && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-1.5 w-56 bg-white rounded-2xl shadow-lg border border-card-border py-1.5 z-50"
                  >
                    <div className="px-4 py-2 border-b border-card-border">
                      <p className="text-xs font-bold text-text-primary truncate">
                        {user?.name || 'My Account'}
                      </p>
                      <p className="text-[11px] text-text-secondary truncate">
                        {user?.phone || user?.email || ''}
                      </p>
                    </div>
                    {[
                      { href: '/profile', label: 'My Profile', Icon: User },
                      { href: '/orders', label: 'My Orders', Icon: Package },
                      { href: '/account/addresses', label: 'Saved Addresses', Icon: MapPin },
                      { href: '/wishlist', label: 'Wishlist', Icon: Heart },
                      { href: '/account/notifications', label: 'Notifications', Icon: Bell },
                      { href: '/account/returns', label: 'Returns & Refunds', Icon: RotateCcw },
                      { href: '/account/support', label: 'Help & Support', Icon: HelpCircle },
                    ].map(({ href, label, Icon }) => (
                      <Link
                        key={href}
                        role="menuitem"
                        href={href}
                        onClick={() => setShowProfileMenu(false)}
                        className="flex items-center gap-2.5 px-4 py-2 text-sm font-medium text-text-primary hover:bg-main-bg transition-colors"
                      >
                        <Icon size={16} className="text-text-secondary" />
                        <span>{label}</span>
                      </Link>
                    ))}
                    <div className="my-1 border-t border-card-border" />
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        void logout().then(() => router.replace('/'));
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-sm font-semibold text-[#C62828] hover:bg-[#FDECEC] cursor-pointer"
                    >
                      <LogOut size={16} />
                      <span>Logout</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <Dialog
        open={showLocationModal}
        onClose={() => setShowLocationModal(false)}
        title="Delivery Location"
        description="Choose a shopping area. Confirm the delivery address at checkout."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSelectedLocation({ label: cityInput.trim() || fallback });
            setShowLocationModal(false);
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="delivery-location-input"
              className="block text-xs font-bold text-text-secondary mb-1.5"
            >
              Area / Pincode
            </label>
            <input
              id="delivery-location-input"
              type="text"
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              className="input-field"
              placeholder="e.g. Velachery, Chennai 600042"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowLocationModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Save Location</Button>
          </div>
        </form>
      </Dialog>
    </header>
  );
}
