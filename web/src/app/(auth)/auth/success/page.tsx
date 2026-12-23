'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Clock, Zap } from 'lucide-react';
import { AuthShell } from '@/components/auth/AuthShell';
import { clearAuthFlow, readAuthFlow, sanitizeInternalRedirect } from '@/lib/auth-flow';
import { useAuth } from '@/providers/AuthProvider';

export default function AuthSuccessPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [countdown, setCountdown] = useState(4);
  const [target, setTarget] = useState('/');
  const [flowKind, setFlowKind] = useState<'existing' | 'new' | 'checkout'>('existing');
  const [displayName, setDisplayName] = useState('');

  useEffect(() => {
    const flow = readAuthFlow();
    const safeDest = sanitizeInternalRedirect(flow?.redirect);
    setTarget(safeDest);
    const derivedFlow = safeDest.startsWith('/checkout')
      ? 'checkout'
      : flow?.flow === 'new'
        ? 'new'
        : 'existing';
    setFlowKind(derivedFlow);
    setDisplayName(user?.name || flow?.userName || '');
  }, [user]);

  useEffect(() => {
    const t = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(t);
          clearAuthFlow();
          router.replace(target);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [router, target]);

  const title =
    flowKind === 'new'
      ? 'Welcome to Swipto!'
      : displayName
        ? `Welcome Back, ${displayName}!`
        : 'Welcome Back!';

  const subtitle =
    flowKind === 'checkout'
      ? "You're ready to complete your order right where you left off."
      : flowKind === 'new'
        ? 'Your new account is verified and ready for 10-minute grocery delivery.'
        : 'Your Swipto account is ready. Fresh groceries and daily essentials are just a tap away.';

  const ctaLabel = target.startsWith('/checkout')
    ? 'Continue to Checkout'
    : target.startsWith('/cart')
      ? 'Return to Cart'
      : target.startsWith('/product/')
        ? 'Return to Product'
        : 'Continue Shopping';

  return (
    <AuthShell
      eyebrow="Signed In"
      footer={
        <span>
          Manage addresses &amp; preferences in{' '}
          <Link href="/profile" className="text-[#006B39] underline">
            My Account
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

        <Link
          href={target}
          onClick={() => clearAuthFlow()}
          className="h-[52px] w-full rounded-xl bg-[#008749] hover:bg-[#006B39] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors mt-2"
        >
          <span>{ctaLabel}</span>
          <ArrowRight size={18} />
        </Link>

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
