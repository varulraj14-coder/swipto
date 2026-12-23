'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Pause, Play } from 'lucide-react';
import type { CarouselConfigDto, CmsBannerItemDto } from '@/shared/storefront-types';
import { getMediaUrl } from '@/lib/api';
import { destination } from '@/lib/placements';

function resolveBannerImg(src: string | null | undefined): string {
  const trimmed = src?.trim() || '';
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  return getMediaUrl(trimmed);
}

function isExternalHttps(url: string): boolean {
  return /^https:\/\/[^\s\\]+$/i.test(url);
}

export function HeroCarousel({
  slides,
  config,
  forceMobile = false,
}: {
  slides: CmsBannerItemDto[];
  config: CarouselConfigDto;
  forceMobile?: boolean;
}) {
  const [failedIds, setFailedIds] = useState<Set<string>>(() => new Set());
  const validSlides = useMemo(
    () =>
      slides
        .filter((s) => Boolean(s.image?.trim()) && !failedIds.has(s.id))
        .slice(0, 4),
    [slides, failedIds],
  );

  const count = validSlides.length;
  const [trackIndex, setTrackIndex] = useState(0);
  const [animate, setAnimate] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Clone first slide at the end for seamless forward infinite looping
  const renderedSlides = useMemo(
    () => (count > 1 && !reducedMotion ? [...validSlides, validSlides[0]] : validSlides),
    [validSlides, count, reducedMotion],
  );

  const activeDot = count > 0 ? trackIndex % count : 0;
  const isPaused = userPaused || hovered || focused || reducedMotion || !config.autoplay || count <= 1;

  const goNext = useCallback(() => {
    if (count <= 1) return;
    setAnimate(!reducedMotion);
    setTrackIndex((prev) => {
      if (reducedMotion) return (prev + 1) % count;
      return prev + 1;
    });
  }, [count, reducedMotion]);

  const goPrev = useCallback(() => {
    if (count <= 1) return;
    setAnimate(!reducedMotion);
    setTrackIndex((prev) => {
      if (prev <= 0) return count - 1;
      return prev - 1;
    });
  }, [count, reducedMotion]);

  useEffect(() => {
    if (isPaused) return;
    const ms = Math.max(2000, config.durationMs || 4000);
    const timer = setInterval(goNext, ms);
    return () => clearInterval(timer);
  }, [isPaused, config.durationMs, goNext]);

  // Reset cleanly when clone slide finishes sliding in
  useEffect(() => {
    if (count > 1 && !reducedMotion && trackIndex === count) {
      const t = setTimeout(() => {
        setAnimate(false);
        setTrackIndex(0);
      }, 520);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [trackIndex, count, reducedMotion]);

  useEffect(() => {
    if (!animate) {
      const raf = requestAnimationFrame(() => setAnimate(true));
      return () => cancelAnimationFrame(raf);
    }
    return undefined;
  }, [animate]);

  useEffect(() => {
    if (trackIndex > count) {
      setAnimate(false);
      setTrackIndex(0);
    }
  }, [count, trackIndex]);

  if (count === 0) return null;

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || count <= 1) return;
    const delta = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
    if (delta < -40) goNext();
    else if (delta > 40) goPrev();
    touchStartX.current = null;
  };

  const markFailed = (id: string) => {
    setFailedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  const aspectClass = forceMobile
    ? 'aspect-[2/1]'
    : 'aspect-[2/1] md:aspect-[1320/280]';

  return (
    <section
      aria-label="Featured Promotions"
      aria-roledescription="carousel"
      className="relative w-full rounded-[16px] overflow-hidden"
      onMouseEnter={() => config.pauseOnHover && setHovered(true)}
      onMouseLeave={() => config.pauseOnHover && setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div
        className={`flex w-full ${
          animate && !reducedMotion ? 'transition-transform duration-500 ease-in-out' : ''
        }`}
        style={{ transform: `translateX(-${trackIndex * 100}%)` }}
      >
        {renderedSlides.map((slide, idx) => {
          const isClone = count > 1 && !reducedMotion && idx === count;
          const href = destination(slide.link);
          const desktopSrc = resolveBannerImg(slide.image);
          const mobileSrc = resolveBannerImg(slide.mobileImage || slide.image);
          const alt = slide.altText?.trim() || slide.internalName?.trim() || 'Promotional banner';
          const external = isExternalHttps(href);

          const media = (
            <picture className={`block w-full ${aspectClass}`}>
              {!forceMobile && mobileSrc && mobileSrc !== desktopSrc && (
                <source media="(max-width: 767px)" srcSet={mobileSrc} />
              )}
              <img
                src={forceMobile ? mobileSrc : desktopSrc}
                alt={alt}
                loading={idx === 0 ? 'eager' : 'lazy'}
                decoding={idx === 0 ? 'sync' : 'async'}
                onError={() => markFailed(slide.id)}
                className="w-full h-full object-cover block select-none"
                draggable={false}
              />
            </picture>
          );

          if (external) {
            return (
              <a
                key={isClone ? `${slide.id}-clone` : `${slide.id}-${idx}`}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={alt}
                aria-hidden={isClone ? true : undefined}
                tabIndex={isClone ? -1 : undefined}
                className="w-full shrink-0 block leading-none focus-visible:outline-2 focus-visible:outline-[#008749] focus-visible:outline-offset-[-2px]"
              >
                {media}
              </a>
            );
          }

          return (
            <Link
              key={isClone ? `${slide.id}-clone` : `${slide.id}-${idx}`}
              href={href}
              aria-label={alt}
              aria-hidden={isClone ? true : undefined}
              tabIndex={isClone ? -1 : undefined}
              className="w-full shrink-0 block leading-none focus-visible:outline-2 focus-visible:outline-[#008749] focus-visible:outline-offset-[-2px]"
            >
              {media}
            </Link>
          );
        })}
      </div>

      {count > 1 && config.showIndicators && (
        <div
          className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 z-10"
          role="tablist"
          aria-label="Choose slide"
        >
          {validSlides.map((s, i) => {
            const active = activeDot === i;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Slide ${i + 1} of ${count}`}
                onClick={() => {
                  setAnimate(!reducedMotion);
                  setTrackIndex(i);
                }}
                className={`h-2 rounded-full transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-white ${
                  active ? 'w-5 bg-[#008749] ring-1 ring-white/80' : 'w-2 bg-white/80 hover:bg-white'
                }`}
              />
            );
          })}
        </div>
      )}

      {count > 1 && config.autoplay && !reducedMotion && (
        <button
          type="button"
          onClick={() => setUserPaused((p) => !p)}
          aria-pressed={userPaused}
          aria-label={userPaused ? 'Resume banner slideshow' : 'Pause banner slideshow'}
          className="absolute bottom-2.5 right-3 z-10 w-7 h-7 rounded-full bg-[#161616]/50 hover:bg-[#161616]/75 text-white flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
        >
          {userPaused ? <Play size={13} fill="currentColor" /> : <Pause size={13} fill="currentColor" />}
        </button>
      )}
    </section>
  );
}
