'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  Heart,
  ShoppingCart,
  Tag,
  User,
  Zap,
} from 'lucide-react';
import type { HeaderConfigDto } from '@/shared/storefront-types';
import { getMediaUrl } from '@/lib/api';
import { useStore } from '@/providers/StoreProvider';
import { SearchAutocomplete } from './SearchAutocomplete';
import { LocationSelector } from './LocationSelector';
import { QuickCartDrawer } from './QuickCartDrawer';

export function StorefrontHeader({
  config,
  onOpenCart,
  forceMobile = false,
}: {
  config: HeaderConfigDto;
  onOpenCart?: () => void;
  forceMobile?: boolean;
}) {
  const { user, isAuthenticated, cartCount, cartSubtotal, selectedLocation } = useStore();
  const [locOpen, setLocOpen] = useState(false);
  const [internalCartOpen, setInternalCartOpen] = useState(false);

  const openCart = onOpenCart ?? (() => setInternalCartOpen(true));
  const wishlistCount = user?.wishlistProductIds?.length ?? 0;

  const preferredAddr = user?.addresses?.find((a) => a.isDefault) ?? user?.addresses?.[0];
  const locText =
    selectedLocation?.label?.split(',').slice(0, 2).join(',') ||
    (preferredAddr ? `${preferredAddr.city} ${preferredAddr.pincode}` : 'Adyar, Chennai 600020');

  return (
    <>
      {config.showAnnouncement && config.announcementText && (
        <div
          style={{
            backgroundColor: config.announcementBgColor || '#006B39',
            color: config.announcementTextColor || '#FFFFFF',
          }}
          className="text-center text-[12px] font-semibold px-4 py-1.5"
        >
          {config.announcementText}
        </div>
      )}

      <header className="sticky top-0 z-40 bg-white border-b border-[#E8E8E8]">
        <div
          className={`max-w-[1320px] mx-auto px-4 ${forceMobile ? 'h-16' : 'lg:px-6 h-16 lg:h-[72px]'} flex items-center justify-between gap-3 ${forceMobile ? '' : 'lg:gap-6'}`}
        >
          {/* Brand + Location */}
          <div className={`flex items-center gap-3 ${forceMobile ? '' : 'lg:gap-4'} shrink-0`}>
            <Link href="/" className="flex items-center shrink-0" aria-label={config.brandName || 'Swipto Home'}>
              <img
                src={config.logoUrl ? getMediaUrl(config.logoUrl) : '/images/brand/swipto-logo.png'}
                alt={config.brandName || 'swipto'}
                className={`${forceMobile ? 'h-7' : 'h-7 sm:h-8 lg:h-9'} w-auto object-contain block`}
              />
            </Link>

            {!forceMobile && <div className="hidden sm:block w-px h-7 bg-[#E8E8E8]" />}

            <button
              type="button"
              onClick={() => setLocOpen(true)}
              className="flex flex-col items-start text-left hover:bg-[#F7F8FA] px-2 py-1 rounded-[10px] transition-colors cursor-pointer"
            >
              <span className="text-[12px] leading-[14px] tracking-[0.2px] text-[#008749] font-bold flex items-center gap-1">
                <Zap size={12} fill="currentColor" aria-hidden="true" />
                <span>{config.deliveryMessage || 'Delivery in 10 mins'}</span>
              </span>
              <span className="text-[12px] text-[#161616] font-medium flex items-center gap-0.5 max-w-[140px] sm:max-w-[210px] truncate">
                <span className="truncate">{locText}</span>
                <ChevronDown size={14} className="text-[#737373] shrink-0" />
              </span>
            </button>
          </div>

          {/* Desktop Search Bar */}
          {!forceMobile && (
            <div className="hidden md:flex flex-1 max-w-xl">
              <SearchAutocomplete
                placeholders={config.searchPlaceholders}
                recentKeywords={config.recentKeywords}
                trendingKeywords={config.trendingKeywords}
              />
            </div>
          )}

          {/* Right Actions */}
          <div className={`flex items-center gap-2 ${forceMobile ? '' : 'lg:gap-3'} shrink-0`}>
            {config.showOffersLink && !forceMobile && (
              <Link
                href="/offers"
                className="hidden xl:inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] text-[#525252] hover:bg-[#EFFAF3] hover:text-[#006B39] font-semibold text-[14px] transition-colors"
              >
                <Tag size={17} />
                <span>Offers</span>
              </Link>
            )}

            {config.showWishlist && !forceMobile && (
              <Link
                href="/wishlist"
                className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-[10px] border border-[#E8E8E8] hover:border-[#008749] text-[#161616] relative transition-colors"
                aria-label="Wishlist"
              >
                <Heart size={19} />
                {wishlistCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-[#FF6B00] text-[#313131] text-[11px] font-bold flex items-center justify-center tabular-nums">
                    {wishlistCount}
                  </span>
                )}
              </Link>
            )}

            <Link
              href={isAuthenticated ? '/profile' : '/login'}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[10px] border border-[#E8E8E8] hover:border-[#008749] text-[#161616] font-semibold text-[14px] transition-colors"
            >
              <User size={19} />
              <span className={forceMobile ? 'hidden' : 'hidden sm:inline'}>
                {isAuthenticated && user?.name ? user.name.split(' ')[0] : 'Login'}
              </span>
            </Link>

            {!forceMobile && (
              <button
                type="button"
                onClick={openCart}
                className="hidden lg:inline-flex items-center gap-2 px-4 py-2.5 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] font-semibold text-[14px] transition-colors cursor-pointer"
              >
                <ShoppingCart size={18} aria-hidden="true" />
                <span className="tabular-nums">
                  {cartCount > 0 ? `${cartCount} items • ₹${cartSubtotal}` : 'My Cart'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Full-Width Search Bar */}
        <div className={forceMobile ? 'px-4 pb-3' : 'md:hidden px-4 pb-3'}>
          <SearchAutocomplete
            mobile
            placeholders={config.searchPlaceholders}
            recentKeywords={config.recentKeywords}
            trendingKeywords={config.trendingKeywords}
          />
        </div>
      </header>

      <LocationSelector open={locOpen} onClose={() => setLocOpen(false)} />
      {!onOpenCart && (
        <QuickCartDrawer open={internalCartOpen} onClose={() => setInternalCartOpen(false)} />
      )}
    </>
  );
}
