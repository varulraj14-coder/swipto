'use client';
import { useState, useRef } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import type { BannerDto, CategoryDto, ProductDto } from '@/shared/types';
import { getProductImageUrl } from '@/lib/api';
import { destination, placement } from '@/lib/placements';
import { ProductCard } from './ProductCard';
type Section = { title: string; url: string; items: ProductDto[] };
function Shelf({ row }: { row: Section }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <section>
      <div className="flex items-center gap-2 mb-4">
        <h2 className="text-lg md:text-2xl font-bold mr-auto">{row.title}</h2>
        {row.url && (
          <Link className="text-sm font-bold text-brand-primary" href={row.url}>
            See all
          </Link>
        )}
        {[-1, 1].map((n) => (
          <button
            key={n}
            aria-label={(n === 1 ? 'Next ' : 'Previous ') + row.title}
            className="border border-card-border rounded-full p-2"
            onClick={() =>
              ref.current?.scrollBy({
                left: n * ref.current.clientWidth * 0.85,
                behavior: 'smooth',
              })
            }
          >
            {n === 1 ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        ))}
      </div>
      <div ref={ref} className="flex gap-3 overflow-x-auto snap-x py-1">
        {row.items.map((product) => (
          <div
            key={product.id}
            className="snap-start shrink-0 w-[155px] md:w-[calc((100%-36px)/4)] lg:w-[calc((100%-60px)/6)]"
          >
            <ProductCard product={product} />
          </div>
        ))}
      </div>
    </section>
  );
}
export function HomeClient({
  categories,
  banners,
  sections,
}: {
  categories: CategoryDto[];
  banners: BannerDto[];
  sections: Section[];
}) {
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const live = banners.filter((b) => b.isActive !== false);
  const slides = live.filter((b) => placement(b.sortOrder) === 'Main carousel');
  const hero = slides[index] || slides[0];
  const promo = live.find((b) => b.sortOrder === 900004);
  const strip = promo ? (
    <a
      className="block overflow-hidden rounded-2xl bg-[#006b39]"
      href={destination(promo.link)}
    >
      <img
        className="w-full"
        src={getProductImageUrl(promo.image)}
        alt={promo.title}
      />
    </a>
  ) : null;
  const colors = ['#ffeded', '#e3f7dc', '#e6f4ff', '#fff0d8', '#fff6cc'];
  return (
    <div className="mx-auto max-w-[1352px] px-4 py-5 space-y-8">
      <section aria-label="Promotions">
        {hero ? (
          <a
            className="block rounded-2xl overflow-hidden bg-emerald-50"
            href={destination(hero.link)}
          >
            <img
              className="w-full max-h-[420px] object-contain"
              src={getProductImageUrl(hero.image)}
              alt={hero.title}
            />
          </a>
        ) : (
          <div className="grid grid-cols-[58%_42%] rounded-2xl overflow-hidden bg-[#e6f6e9]">
            <div className="p-4 md:p-10 self-center">
              <span className="inline-block text-xs font-bold bg-[#ffd600] px-3 py-1 rounded-full">
                10 MIN DELIVERY
              </span>
              <h1 className="text-xl md:text-4xl font-extrabold mt-3">
                Farm Fresh, Delivered Fast
              </h1>
              <p className="hidden sm:block my-3 text-sm">
                Handpicked fruits, crisp vegetables and daily groceries
                delivered to your doorstep.
              </p>
              <Link
                className="inline-flex items-center mt-3 gap-2 rounded-xl bg-brand-primary text-white text-sm font-bold px-4 py-3"
                href="/category/all"
              >
                Shop Now <ArrowRight size={16} />
              </Link>
            </div>
            <img
              className="h-full max-h-[280px] w-full object-cover"
              alt="Fresh produce"
              src="/stitch/image_1.png"
            />
          </div>
        )}
        {slides.length > 1 && (
          <div className="flex justify-center">
            {slides.map((b, i) => (
              <button
                aria-label={b.title}
                aria-pressed={index === i}
                key={b.id}
                onClick={() => setIndex(i)}
                className="p-2"
              >
                <span
                  className={
                    'block rounded-full h-2 ' +
                    (i === index ? 'bg-brand-primary w-6' : 'bg-gray-300 w-2')
                  }
                />
              </button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-3 gap-2 md:gap-4 mt-4">
          {[
            'Snacks & Munchies',
            'Breakfast Essentials',
            'Ice Cream & Desserts',
          ].map((title, i) => {
            const b = live.find((item) => item.sortOrder === 900001 + i);
            const cat = categories.find((c) =>
              [/snack/i, /breakfast|dairy|bakery/i, /dessert|ice cream/i][
                i
              ].test(c.name),
            );
            return (
              <a
                key={title}
                href={
                  b
                    ? destination(b.link)
                    : cat
                      ? '/category/' + cat.slug
                      : '/search?q=' + ['snacks', 'breakfast', 'ice%20cream'][i]
                }
                style={{ background: ['#ffead6', '#fff4cd', '#ffe5ed'][i] }}
                className="rounded-xl overflow-hidden flex items-center"
              >
                {b ? (
                  <img
                    className="w-full object-contain"
                    src={getProductImageUrl(b.image)}
                    alt={b.title}
                  />
                ) : (
                  <div className="w-full flex flex-col md:flex-row justify-between gap-2 p-2 sm:p-5 items-center">
                    <div className="font-bold text-xs md:text-base text-center md:text-left">
                      {title}
                      <ArrowRight
                        className="hidden md:block mt-3 rounded-full bg-white p-2"
                        size={32}
                      />
                    </div>
                    <img
                      alt=""
                      className="rounded-xl object-cover w-full h-16 md:h-24 md:w-2/5"
                      src={'/stitch/image_' + [3, 2, 4][i] + '.png'}
                    />
                  </div>
                )}
              </a>
            );
          })}
        </div>
      </section>
      {categories.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg md:text-2xl font-bold">Shop by Category</h2>
            {categories.length > 20 ? (
              <button
                className="text-brand-primary font-bold"
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? 'Show less' : 'See all'}
              </button>
            ) : (
              <Link
                href="/category/all"
                className="text-brand-primary font-bold text-sm"
              >
                See all
              </Link>
            )}
          </div>
          <div className="grid grid-cols-5 lg:grid-cols-10 gap-x-2 sm:gap-x-5 gap-y-5">
            {categories.slice(0, expanded ? undefined : 20).map((c, i) => (
              <Link
                key={c.id}
                href={'/category/' + (c.slug || c.id)}
                className="text-center text-[11px] sm:text-sm font-semibold break-words"
              >
                <span
                  style={{ background: colors[i % 5] }}
                  className="mx-auto mb-2 rounded-full overflow-hidden aspect-square max-w-24 flex items-center justify-center text-2xl"
                >
                  {c.image ? (
                    <img
                      alt=""
                      src={getProductImageUrl(c.image)}
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    c.icon || c.name[0]
                  )}
                </span>
                {c.name}
              </Link>
            ))}
          </div>
        </section>
      )}
      {sections.map((row, i) => (
        <div className="space-y-8" key={row.title + i}>
          <Shelf row={row} />
          {i === Math.min(1, sections.length - 1) && strip}
        </div>
      ))}
      {!sections.length && (
        <p className="py-8 text-center">
          No products available right now.{' '}
          <a className="text-brand-primary underline" href="/">
            Refresh
          </a>
        </p>
      )}
      <footer className="border-t border-card-border py-8 flex gap-6 flex-wrap text-sm">
        <strong className="text-brand-primary mr-auto">Swipto</strong>
        <Link href="/category/all">Shop all</Link>
        <Link href="/wishlist">Wishlist</Link>
        <Link href="/orders">My orders</Link>
        <Link href="/offers">Offers & deals</Link>
        <Link href="/account/support">Help</Link>
        <Link href="/profile">My profile</Link>
      </footer>
    </div>
  );
}
