'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Heart } from 'lucide-react';
import type { ProductDto } from '@/shared/types';
import { customerApi } from '@/lib/api';
import { useStore } from '@/providers/StoreProvider';
import { ProductCard } from '@/components/ProductCard';

export default function WishlistPage() {
  const router = useRouter();
  const { user, isAuthenticated, authLoading } = useStore();
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace('/login');
    }
  }, [authLoading, isAuthenticated, router]);

  useEffect(() => {
    if (!isAuthenticated) return;
    customerApi
      .get<{ success: true; wishlist: ProductDto[] }>('/wishlist')
      .then((res) => setProducts(res.wishlist))
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, [isAuthenticated, user?.wishlistProductIds?.length]);

  if (loading)
    return (
      <div className="max-w-7xl mx-auto p-8 text-sm">Loading wishlist...</div>
    );

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-2xl md:text-3xl font-black text-text-primary flex items-center gap-2 mb-8">
        <span>My Wishlist ({products.length})</span>
        <Heart className="text-red-500 fill-red-500" size={24} />
      </h1>

      {products.length === 0 ? (
        <div className="bg-white rounded-3xl p-14 text-center border border-card-border">
          <p className="font-bold text-text-primary mb-2">
            Your wishlist is empty
          </p>
          <p className="text-sm text-text-secondary mb-6">
            Save products you love to find them easily later.
          </p>
          <Link href="/category/all" className="btn-primary text-xs">
            Start Shopping
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 gap-4">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </main>
  );
}
