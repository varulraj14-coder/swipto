'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Clock, Zap } from 'lucide-react';
import { AuthShell } from '@/components/auth/AuthShell';
import { clearAuthFlow, readAuthFlow, sanitizeInternalRedirect } from '@/lib/auth-flow';
import { useAuth } from '@/providers/AuthProvider';

export default function AuthSuccessPage() {
  const router = useRouter();
  const { user } = useAuth();
  const redirectedRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [countdown, setCountdown] = useState(2);
  const [target, setTarget] = useState('/');
  const [authOperation, setAuthOperation] = useState<'login' | 'signup'>('login');
  const [isCheckout, setIsCheckout] = useState(false);
  const [displayName, setDisplayName] = useState('');

  useEffect(() => {
    const flow = readAuthFlow();
    const safeDest = sanitizeInternalRedirect(flow?.redirect);
    const isCheckoutFlow =
      safeDest.startsWith('/checkout') || safeDest.startsWith('/payment');
    const finalDest = isCheckoutFlow
      ? safeDest.startsWith('/payment')
        ? '/payment'
        : '/checkout'
      : safeDest;

    setTarget(finalDest);
    setIsCheckout(isCheckoutFlow);
    const op: 'login' | 'signup' =
      flow?.authOperation === 'signup' || flow?.flow === 'new' ? 'signup' : 'login';
    setAuthOperation(op);
    setDisplayName(user?.name || flow?.userName || '');
    setReady(true);
  }, [user]);

  useEffect(() => {
    if (!ready || countdown <= 0) return;
    const t = setTimeout(() => {
      setCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearTimeout(t);
  }, [ready, countdown]);

  useEffect(() => {
    if (!ready || countdown > 0 || redirectedRef.current) return;
    redirectedRef.current = true;
    clearAuthFlow();
    router.replace(target);
  }, [ready, countdown, router, target]);

  const firstName = displayName.trim().split(/\s+/)[0] || '';

  const title =
    authOperation === 'signup'
      ? firstName
        ? `Welcome to Swipto, ${firstName}!`
        : 'Welcome to Swipto!'
      : firstName
        ? `Welcome Back, ${firstName}!`
        : 'Welcome Back!';

  const subtitle = isCheckout
    ? "You're ready to complete your order right where you left off."
    : authOperation === 'signup'
      ? 'Your new Swipto account is ready for 10-minute grocery delivery.'
      : 'Your Swipto account is ready. Fresh groceries and daily essentials are just a tap away.';

  const ctaLabel = isCheckout
    ? 'Continue to Checkout'
    : target.startsWith('/cart')
      ? 'Return to Cart'
      : target.startsWith('/product/')
        ? 'Return to Product'
        : 'Continue Shopping';

  return (
    <AuthShell
      eyebrow={authOperation === 'signup' ? 'Account Created' : 'Signed In'}
      footer={
        <span>
          Fresh groceries delivered in minutes. Need help?{' '}
          <Link href="/account/support" className="text-[#006B39] underline">
            Support
          </Link>
          .
        </span>
      }
    >
      <div className="flex flex-col items-center text-center gap-4 py-2">
        <div className="relative">
          <div className="w-20 h-20 rounded-full bg-[#EFFAF3] border-2 border-[#008749] flex items-center justify-center">
            <span className="w-14 h-14 rounded-full bg-[#008749] flex items-center justify-center text-white">
              <Check size={32} strokeWidth={3} />
            </span>
          </div>
          <span className="absolute -top-1 -right-1 w-7 h-7 rounded-full bg-[#FFD600] text-[#161616] flex items-center justify-center border-2 border-white">
            <Zap size={14} fill="currentColor" />
          </span>
        </div>

        <span className="px-3 py-1 rounded-full bg-[#FFD600] text-[#161616] text-[12px] font-bold">
          10-MINUTE DELIVERY READY
        </span>

        <div className="flex flex-col gap-1.5">
          <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
            {title}
          </h1>
          <p className="text-[14px] text-[#525252]">{subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (redirectedRef.current) return;
            redirectedRef.current = true;
            clearAuthFlow();
            router.replace(target);
          }}
          className="h-[52px] w-full rounded-xl bg-[#008749] hover:bg-[#006B39] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors mt-2 cursor-pointer"
        >
          <span>{ctaLabel}</span>
          <ArrowRight size={18} />
        </button>

        <div className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#F7F8FA] border border-[#E8E8E8] text-[12px] text-[#525252]">
          <Clock size={15} className="text-[#006B39]" />
          <span>
            Redirecting in <strong className="text-[#161616] tabular-nums">{countdown}s</strong>…
          </span>
        </div>
      </div>
    </AuthShell>
  );
}
