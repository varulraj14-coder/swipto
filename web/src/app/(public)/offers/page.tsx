'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { customerApi } from '@/lib/api';
import { ProductCard } from '@/components/ProductCard';
import type { ProductDto } from '@/shared/types';
import toast from 'react-hot-toast';
type Deal = {
  code: string;
  discountType: string;
  discountValue: number;
  minOrderPaise: number;
  maxDiscountPaise?: number;
  expiresAt: string;
};
export default function Deals() {
  const [coupons, setCoupons] = useState<Deal[]>([]),
    [products, setProducts] = useState<ProductDto[]>([]),
    [tab, setTab] = useState('All offers'),
    [ready, setReady] = useState(false);
  useEffect(() => {
    void Promise.allSettled([
      customerApi
        .get<{ coupons: Deal[] }>('/storefront/offers')
        .then((r) => setCoupons(r.coupons || [])),
      customerApi
        .getProducts({ limit: 100, inStock: true })
        .then((r) => setProducts(r.products)),
    ]).then(() => setReady(true));
  }, []);
  const rows = products.filter((p) =>
    tab === 'Under ₹99' ? p.price < 99 : p.mrp > p.price,
  );
  return (
    <div className="shop-page">
      <div className="shop-accent">
        <strong className="text-[#ffd600] text-xs tracking-widest">
          SWIPTO SAVINGS
        </strong>
        <h1>Offers & Deals</h1>
        <p>Find a deal for your basket or shop essentials under ₹99.</p>
        <Link
          href="/cart"
          className="bg-[#ffd600] text-black font-bold rounded-xl py-3 px-5 w-fit"
        >
          Go to cart →
        </Link>
      </div>
      <div className="flex flex-wrap gap-2">
        {['All offers', 'Coupons', 'Price drops', 'Under ₹99'].map((t) => (
          <button
            className="shop-pill"
            key={t}
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {!ready ? (
        <p>Loading offers…</p>
      ) : (
        <>
          {['Coupons', 'All offers'].includes(tab) && (
            <div className="grid md:grid-cols-2 gap-4">
              {coupons.length === 0 && (
                <small>No public coupons available right now.</small>
              )}
              {coupons.map((c) => (
                <article key={c.code} className="shop-box">
                  <h2>
                    {c.discountType === 'FIXED'
                      ? '₹' + c.discountValue
                      : c.discountValue + '%'}{' '}
                    off
                  </h2>
                  <small>
                    Minimum ₹{c.minOrderPaise / 100}{' '}
                    {c.maxDiscountPaise
                      ? '· Up to ₹' + c.maxDiscountPaise / 100
                      : ''}{' '}
                    · Ends {new Date(c.expiresAt).toLocaleDateString('en-IN')}
                  </small>
                  <button
                    className="border-dashed border border-emerald-500 p-3 text-emerald-800 rounded-lg flex justify-between"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(c.code);
                        toast.success(
                          'Copied. Paste at checkout in your cart.',
                        );
                      } catch {
                        toast.error('Copy the code manually');
                      }
                    }}
                  >
                    <b>{c.code}</b> Copy code
                  </button>
                </article>
              ))}
            </div>
          )}
          {tab !== 'Coupons' && (
            <>
              <h2>{tab === 'Under ₹99' ? tab : 'Price drops'}</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {rows.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
                {!rows.length && <p>No matching products.</p>}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
