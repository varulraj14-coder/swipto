'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { AuthShell } from '@/components/auth/AuthShell';

export default function ResetPasswordSuccessPage() {
  return (
    <AuthShell
      eyebrow="Account Security"
      footer={
        <span>
          Need help?{' '}
          <Link href="/account/support" className="text-[#006B39] underline">
            Contact Swipto Support
          </Link>
        </span>
      }
    >
      <div className="flex flex-col items-center text-center gap-5 py-2">
        <div className="w-20 h-20 rounded-full bg-[#EFFAF3] border-2 border-[#008749] flex items-center justify-center">
          <span className="w-14 h-14 rounded-full bg-[#008749] flex items-center justify-center text-white">
            <Check size={32} strokeWidth={3} />
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
            Password Reset Successful!
          </h1>
          <p className="text-[14px] text-[#525252]">
            Your password has been updated and existing sessions were signed out. Sign in with your
            new password to continue.
          </p>
        </div>

        <Link
          href="/login"
          className="h-[52px] w-full rounded-xl bg-[#008749] hover:bg-[#006B39] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors mt-1"
        >
          <span>Back to Login</span>
          <ArrowRight size={18} />
        </Link>
      </div>
    </AuthShell>
  );
}
