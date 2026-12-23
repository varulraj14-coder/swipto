'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Heart, Share2, X, ZoomIn } from 'lucide-react';
import { getProductImageUrl } from '@/lib/api';

export function ProductGallery({
  images,
  activeImageOverride,
  productName,
  discountPercent,
  isWishlisted,
  onToggleWishlist,
  onShare,
}: {
  images: string[];
  activeImageOverride?: string | null;
  productName: string;
  discountPercent: number;
  isWishlisted: boolean;
  onToggleWishlist: () => void;
  onShare: () => void;
}) {
  const safeImages = images.length > 0 ? images : ['/placeholder-product.svg'];
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (!activeImageOverride) return;
    const foundIdx = safeImages.findIndex((u) => u === activeImageOverride);
    if (foundIdx >= 0) setSelectedIdx(foundIdx);
  }, [activeImageOverride]);

  useEffect(() => {
    if (!zoomOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
      if (e.key === 'ArrowRight') setSelectedIdx((i) => (i + 1) % safeImages.length);
      if (e.key === 'ArrowLeft') setSelectedIdx((i) => (i - 1 + safeImages.length) % safeImages.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomOpen, safeImages.length]);

  const displayedRaw =
    activeImageOverride && !safeImages.includes(activeImageOverride)
      ? activeImageOverride
      : safeImages[Math.min(selectedIdx, safeImages.length - 1)];
  const mainSrc = getProductImageUrl(displayedRaw);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || safeImages.length <= 1) return;
    const delta = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
    if (delta < -40) setSelectedIdx((i) => (i + 1) % safeImages.length);
    if (delta > 40) setSelectedIdx((i) => (i - 1 + safeImages.length) % safeImages.length);
    touchStartX.current = null;
  };

  return (
    <>
      <section className="lg:col-span-5 bg-white border border-[#E8E8E8] rounded-[12px] p-4 lg:p-6 flex flex-col gap-4 lg:sticky lg:top-24">
        <div className="flex items-center justify-between gap-2">
          {discountPercent > 0 ? (
            <span className="px-2.5 py-1 rounded-[6px] bg-[#FF6B00] text-[#313131] text-[12px] leading-[14px] font-bold tracking-[0.2px] tabular-nums">
              {discountPercent}% OFF
            </span>
          ) : (
            <span className="px-2.5 py-1 rounded-[6px] bg-[#EFFAF3] text-[#006B39] text-[12px] leading-[14px] font-bold tracking-[0.2px]">
              FRESH
            </span>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleWishlist}
              aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
              aria-pressed={isWishlisted}
              className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                isWishlisted
                  ? 'border-[#DC2626] text-[#DC2626] bg-[#FEF2F2]'
                  : 'border-[#E8E8E8] text-[#737373] hover:text-[#DC2626]'
              }`}
            >
              <Heart size={18} fill={isWishlisted ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              onClick={onShare}
              aria-label="Share product"
              className="w-9 h-9 rounded-full border border-[#E8E8E8] flex items-center justify-center text-[#737373] hover:text-[#008749] transition-colors cursor-pointer"
            >
              <Share2 size={18} />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setZoomOpen(true)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          aria-label="Open fullscreen image preview"
          className="relative group w-full h-72 sm:h-96 bg-[#F7F8FA] rounded-[12px] overflow-hidden flex items-center justify-center cursor-zoom-in"
        >
          <img
            src={mainSrc}
            alt={productName}
            onError={(e) => {
              e.currentTarget.src = '/placeholder-product.svg';
            }}
            className="w-full h-full object-contain p-3 transition-transform duration-200 group-hover:scale-[1.03]"
          />
          <span className="absolute bottom-3 right-3 w-8 h-8 rounded-full bg-white/90 border border-[#E8E8E8] flex items-center justify-center text-[#525252] opacity-80 group-hover:opacity-100">
            <ZoomIn size={16} />
          </span>
        </button>

        {safeImages.length > 1 && (
          <div className="grid grid-cols-4 gap-2.5">
            {safeImages.map((src, idx) => (
              <button
                key={src + idx}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                aria-label={`View image ${idx + 1}`}
                className={`h-16 rounded-[6px] border-2 overflow-hidden bg-[#F7F8FA] transition-colors cursor-pointer ${
                  idx === selectedIdx && !activeImageOverride
                    ? 'border-[#008749]'
                    : idx === selectedIdx
                      ? 'border-[#008749]'
                      : 'border-[#E8E8E8] hover:border-[#008749]/50'
                }`}
              >
                <img
                  src={getProductImageUrl(src)}
                  alt={`${productName} thumbnail ${idx + 1}`}
                  onError={(e) => {
                    e.currentTarget.src = '/placeholder-product.svg';
                  }}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </section>

      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#161616]/85 flex items-center justify-center p-4"
          onClick={() => setZoomOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Product image zoom preview"
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="Close fullscreen preview"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white text-[#161616] flex items-center justify-center cursor-pointer"
          >
            <X size={20} />
          </button>

          {safeImages.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedIdx((i) => (i - 1 + safeImages.length) % safeImages.length);
              }}
              aria-label="Previous image"
              className="absolute left-4 w-10 h-10 rounded-full bg-white/95 text-[#161616] flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft size={22} />
            </button>
          )}

          <img
            src={mainSrc}
            alt={productName}
            onClick={(e) => e.stopPropagation()}
            onError={(e) => {
              e.currentTarget.src = '/placeholder-product.svg';
            }}
            className="max-w-full max-h-[85vh] rounded-[12px] bg-white p-2 object-contain"
          />

          {safeImages.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedIdx((i) => (i + 1) % safeImages.length);
              }}
              aria-label="Next image"
              className="absolute right-4 w-10 h-10 rounded-full bg-white/95 text-[#161616] flex items-center justify-center cursor-pointer"
            >
              <ChevronRight size={22} />
            </button>
          )}
        </div>
      )}
    </>
  );
}
