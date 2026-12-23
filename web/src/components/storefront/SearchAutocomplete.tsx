'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';
import type { ProductDto } from '@/shared/types';
import { customerApi, getProductImageUrl } from '@/lib/api';

export function SearchAutocomplete({
  placeholders,
  recentKeywords,
  trendingKeywords,
  mobile = false,
}: {
  placeholders: string[];
  recentKeywords: string[];
  trendingKeywords: string[];
  mobile?: boolean;
}) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [phIdx, setPhIdx] = useState(0);
  const [matches, setMatches] = useState<ProductDto[]>([]);

  const phList = placeholders.length ? placeholders : ['Search "Amul Milk"'];

  useEffect(() => {
    if (phList.length <= 1 || mobile) return;
    const t = setInterval(() => {
      if (document.activeElement !== inputRef.current) {
        setPhIdx((i) => (i + 1) % phList.length);
      }
    }, 2800);
    return () => clearInterval(t);
  }, [phList.length, mobile]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    if (!query.trim()) {
      setMatches([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await customerApi.get<{ success: true; products: ProductDto[] }>(
          `/products/autocomplete?query=${encodeURIComponent(query.trim())}`,
        );
        setMatches(res.products || []);
      } catch {
        setMatches([]);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <div ref={wrapRef} className={mobile ? 'w-full relative' : 'flex-1 max-w-xl relative'}>
      <form onSubmit={submit} role="search" className="relative flex items-center">
        <Search
          size={19}
          aria-hidden="true"
          className="text-[#737373] absolute left-3.5 pointer-events-none"
        />
        <input
          ref={inputRef}
          type="search"
          autoComplete="off"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={mobile ? 'Search "milk, bread, atta, chips..."' : phList[phIdx]}
          aria-label="Search groceries and daily essentials"
          className="w-full pl-11 pr-10 py-2.5 bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] text-[14px] text-[#161616] placeholder:text-[#737373] focus:bg-white focus:border-[#008749] focus:outline-none focus:ring-1 focus:ring-[#008749] transition-colors"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setMatches([]);
            }}
            className="absolute right-3 text-[#737373] hover:text-[#161616] cursor-pointer"
            aria-label="Clear search"
          >
            <X size={17} />
          </button>
        )}
      </form>

      {open && !mobile && (
        <div className="absolute left-0 right-0 top-full mt-2 bg-white border border-[#E8E8E8] rounded-[12px] shadow-lg z-50 p-4 max-h-[420px] overflow-y-auto">
          {!query.trim() ? (
            <div className="flex flex-col gap-4">
              {recentKeywords.length > 0 && (
                <div>
                  <p className="text-[12px] text-[#737373] mb-2">Recent Searches</p>
                  <div className="flex flex-wrap gap-2">
                    {recentKeywords.map((t) => (
                      <Link
                        key={t}
                        href={`/search?q=${encodeURIComponent(t)}`}
                        onClick={() => setOpen(false)}
                        className="px-3 py-1 rounded-full bg-[#F7F8FA] border border-[#E8E8E8] text-[12px] text-[#161616] hover:border-[#008749]"
                      >
                        {t}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
              {trendingKeywords.length > 0 && (
                <div>
                  <p className="text-[12px] text-[#737373] mb-2">Trending Now</p>
                  <div className="flex flex-wrap gap-2">
                    {trendingKeywords.map((t) => (
                      <Link
                        key={t}
                        href={`/search?q=${encodeURIComponent(t)}`}
                        onClick={() => setOpen(false)}
                        className="px-3 py-1 rounded-full bg-[#EFFAF3] text-[#006B39] text-[12px] font-medium hover:bg-[#DCF2E5]"
                      >
                        {t}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : matches.length > 0 ? (
            <div className="flex flex-col gap-2">
              {matches.map((m) => (
                <Link
                  key={m.id}
                  href={`/product/${m.id}`}
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between p-2 rounded-[10px] hover:bg-[#F7F8FA]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={getProductImageUrl(m.images[0])}
                      alt={m.name}
                      onError={(e) => {
                        e.currentTarget.src = '/placeholder-product.svg';
                      }}
                      className="w-10 h-10 rounded-[6px] object-cover bg-[#F7F8FA] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#161616] truncate">{m.name}</p>
                      <p className="text-[12px] text-[#737373]">
                        {m.weight || ''} {m.unit || ''}
                      </p>
                    </div>
                  </div>
                  <span className="text-[14px] font-semibold text-[#008749] tabular-nums shrink-0 ml-2">
                    ₹{m.price}
                  </span>
                </Link>
              ))}
              <Link
                href={`/search?q=${encodeURIComponent(query.trim())}`}
                onClick={() => setOpen(false)}
                className="mt-1 py-2 text-center bg-[#EFFAF3] text-[#006B39] rounded-[10px] text-[14px] font-semibold"
              >
                View all results for &ldquo;{query.trim()}&rdquo; →
              </Link>
            </div>
          ) : (
            <p className="text-[14px] text-[#737373] py-3">
              No instant matches.{' '}
              <Link
                href={`/search?q=${encodeURIComponent(query.trim())}`}
                onClick={() => setOpen(false)}
                className="text-[#008749] font-semibold"
              >
                Search all products →
              </Link>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
