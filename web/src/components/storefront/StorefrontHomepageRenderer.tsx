'use client';

import React, { useState } from 'react';
import type { StorefrontHomePayload } from '@/shared/storefront-types';
import { StorefrontHeader } from './StorefrontHeader';
import { HeroCarousel } from './HeroCarousel';
import { SecondaryBannerGrid } from './SecondaryBannerGrid';
import { CategorySection } from './CategorySection';
import { ProductCarousel } from './ProductCarousel';
import { PromotionalBanner } from './PromotionalBanner';
import { StorefrontFooter } from './StorefrontFooter';
import { FloatingCartBar } from './FloatingCartBar';
import { MobileBottomNavigation } from './MobileBottomNavigation';
import { QuickCartDrawer } from './QuickCartDrawer';

export function StorefrontHomepageRenderer({
  payload,
  viewport = 'desktop',
  inPreview = false,
}: {
  payload: StorefrontHomePayload;
  viewport?: 'desktop' | 'tablet' | 'mobile';
  inPreview?: boolean;
}) {
  const [cartOpen, setCartOpen] = useState(false);
  const forceMobile = viewport === 'mobile';

  return (
    <div
      className={`bg-[#F7F8FA] text-[#161616] min-h-screen flex flex-col ${
        inPreview ? 'relative' : 'pb-20 lg:pb-0'
      }`}
      style={{ fontFamily: "'Plus Jakarta Sans Variable', 'Plus Jakarta Sans', sans-serif" }}
    >
      <StorefrontHeader
        config={payload.header}
        onOpenCart={() => setCartOpen(true)}
        forceMobile={forceMobile}
      />

      <main
        className={`flex-1 max-w-[1320px] w-full mx-auto px-4 ${
          forceMobile ? '' : 'lg:px-6'
        } py-6 flex flex-col gap-8`}
      >
        {payload.sections.map((section) => {
          switch (section.type) {
            case 'HERO_CAROUSEL':
              return (
                <HeroCarousel
                  key={section.id}
                  slides={payload.heroBanners}
                  config={payload.carousel}
                  forceMobile={forceMobile}
                />
              );
            case 'SECONDARY_BANNERS':
              return (
                <SecondaryBannerGrid
                  key={section.id}
                  banners={payload.secondaryBanners}
                  forceMobile={forceMobile}
                />
              );
            case 'CATEGORIES':
              return (
                <CategorySection
                  key={section.id}
                  categories={payload.categories}
                  config={payload.categoriesConfig}
                  forceMobile={forceMobile}
                />
              );
            case 'PRODUCT_SECTION':
              return (
                <ProductCarousel
                  key={section.id}
                  section={section}
                  forceMobile={forceMobile}
                />
              );
            case 'PROMO_BANNER':
              return <PromotionalBanner key={section.id} section={section} />;
            default:
              return null;
          }
        })}
      </main>

      <StorefrontFooter config={payload.footer} forceMobile={forceMobile} />

      {!inPreview && (
        <>
          <FloatingCartBar forceMobile={forceMobile} />
          <MobileBottomNavigation onOpenCart={() => setCartOpen(true)} forceMobile={forceMobile} />
        </>
      )}
      {inPreview && forceMobile && (
        <MobileBottomNavigation onOpenCart={() => setCartOpen(true)} forceMobile />
      )}

      <QuickCartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    </div>
  );
}
