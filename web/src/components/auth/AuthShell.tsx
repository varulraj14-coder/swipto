'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck, Sparkles, X, Zap } from 'lucide-react';

interface AuthShellProps {
  children: React.ReactNode;
  backHref?: string;
  onBack?: () => void;
  eyebrow?: string;
  footer?: React.ReactNode;
  closeHref?: string;
}

export function AuthShell({
  children,
  backHref,
  onBack,
  eyebrow = 'Customer Sign In',
  footer,
  closeHref = '/',
}: AuthShellProps) {
  return (
    <div className="swipto-store min-h-screen w-full bg-[#F7F8FA] text-[#161616] flex items-center justify-center p-0 sm:p-6">
      <main className="w-full max-w-[1000px] min-h-screen sm:min-h-[640px] bg-white sm:border sm:border-[#E8E8E8] sm:rounded-[16px] overflow-hidden flex flex-col md:flex-row shadow-sm">
        {/* Left Brand Panel (45% Desktop) */}
        <aside className="hidden md:flex md:w-[45%] bg-[#EFFAF3] p-8 lg:p-10 flex-col justify-between gap-6 border-r border-[#E8E8E8] relative overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <Link href="/" className="flex items-center gap-2" aria-label="Swipto Home">
              <img
                src="/images/brand/swipto-logo.png"
                alt="swipto"
                className="h-8 w-auto object-contain block"
              />
            </Link>
            <span className="px-2.5 py-1 rounded-full bg-[#FFD600] text-[#161616] text-[11px] font-bold tracking-wide whitespace-nowrap">
              10-MIN DELIVERY
            </span>
          </div>

          <div>
            <div className="rounded-[16px] overflow-hidden border border-[#E8E8E8] bg-white p-2">
              <img
                src="/images/brand/auth-grocery-bag.jpg"
                alt="Swipto grocery shopping bag with rice, cooking oil, biscuits, vegetables, milk and daily essentials"
                className="w-full h-52 object-cover rounded-[12px] block"
              />
            </div>
            <div className="mt-5">
              <h2 className="text-[24px] leading-[32px] tracking-[-0.2px] font-bold text-[#161616]">
                Your daily essentials,
                <br />
                delivered in minutes.
              </h2>
              <p className="text-[14px] leading-[20px] text-[#525252] mt-2">
                Fresh groceries, everyday savings and fast delivery.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-4 border-t border-[#E8E8E8]">
            <div className="flex flex-col gap-1">
              <Zap size={19} className="text-[#006B39]" />
              <span className="text-[12px] font-semibold text-[#161616]">Fast Delivery</span>
            </div>
            <div className="flex flex-col gap-1">
              <ShieldCheck size={19} className="text-[#006B39]" />
              <span className="text-[12px] font-semibold text-[#161616]">Secure Payments</span>
            </div>
            <div className="flex flex-col gap-1">
              <Sparkles size={19} className="text-[#006B39]" />
              <span className="text-[12px] font-semibold text-[#161616]">Quality Products</span>
            </div>
          </div>
        </aside>

        {/* Right Authentication Panel (55% Desktop / 100% Mobile) */}
        <section className="w-full md:w-[55%] bg-white px-5 py-6 sm:p-8 lg:p-10 flex flex-col justify-between min-h-screen sm:min-h-0">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-2">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#525252] hover:text-[#161616] cursor-pointer"
              >
                <ArrowLeft size={19} />
                <span>Back</span>
              </button>
            ) : backHref ? (
              <Link
                href={backHref}
                className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#525252] hover:text-[#161616]"
              >
                <ArrowLeft size={19} />
                <span>Back</span>
              </Link>
            ) : (
              <>
                <Link href="/" className="flex md:hidden items-center" aria-label="Swipto Home">
                  <img
                    src="/images/brand/swipto-logo.png"
                    alt="swipto"
                    className="h-7 w-auto object-contain block"
                  />
                </Link>
                <span className="hidden md:inline-block text-[11px] font-bold text-[#525252] uppercase tracking-wider">
                  {eyebrow}
                </span>
              </>
            )}

            {(backHref || onBack) && (
              <Link href="/" className="flex md:hidden items-center" aria-label="Swipto Home">
                <img
                  src="/images/brand/swipto-logo.png"
                  alt="swipto"
                  className="h-6 w-auto object-contain block"
                />
              </Link>
            )}

            <Link
              href={closeHref}
              aria-label="Close authentication"
              className="w-9 h-9 rounded-full border border-[#E8E8E8] hover:border-[#161616] flex items-center justify-center text-[#525252] hover:text-[#161616] transition-colors shrink-0"
            >
              <X size={19} />
            </Link>
          </div>

          {/* Vertically Centered Form Slot */}
          <div className="max-w-[400px] w-full mx-auto my-auto py-6 flex flex-col gap-4">
            {children}
          </div>

          {/* Footer Slot */}
          <div className="max-w-[400px] w-full mx-auto text-center text-[12px] text-[#525252]">
            {footer ?? <span>Protected by Swipto Secure Auth</span>}
          </div>
        </section>
      </main>
    </div>
  );
}
