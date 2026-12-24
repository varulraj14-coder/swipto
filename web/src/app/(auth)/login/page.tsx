'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { AuthShell } from '@/components/auth/AuthShell';
import { ContactTabs, EmailInput, MobileInput } from '@/components/auth/AuthInputs';
import { customerApi } from '@/lib/api';
import {
  isValidEmail,
  isValidIndianMobile,
  maskIdentifierLocal,
  readAuthFlow,
  sanitizeInternalRedirect,
  writeAuthFlow,
} from '@/lib/auth-flow';
import type { AuthSettingsDto } from '@/shared/types';

function LoginEntryContent() {
  const router = useRouter();
  const sp = useSearchParams();
  const redirectParam = sp.get('redirect');

  const [mode, setMode] = useState<'mobile' | 'email'>('mobile');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [cfg, setCfg] = useState<Partial<AuthSettingsDto>>({
    enableMobileOtp: true,
    enableEmailOtp: true,
    enableMobilePassword: true,
    enableEmailPassword: true,
    enableRegistration: true,
  });

  useEffect(() => {
    const existing = readAuthFlow();
    if (redirectParam) {
      writeAuthFlow({ redirect: sanitizeInternalRedirect(redirectParam) });
    } else {
      // Clear stale redirect from any aborted checkout login so normal sign-in goes to '/'
      writeAuthFlow({ redirect: '/', flow: 'existing', authOperation: 'login' });
      if (existing?.contact) {
        if (existing.contactType === 'email') setEmail(existing.contact);
        else setMobile(existing.contact.replace(/^\+91/, '').replace(/\D/g, '').slice(0, 10));
      }
    }

    customerApi
      .get<{ success: true; config: Partial<AuthSettingsDto> }>('/auth/config')
      .then((res) => {
        if (!res.config) return;
        setCfg(res.config);
        const mobileOn = res.config.enableMobileOtp || res.config.enableMobilePassword;
        const emailOn = res.config.enableEmailOtp || res.config.enableEmailPassword;
        if (!mobileOn && emailOn) setMode('email');
      })
      .catch(() => {});
  }, [redirectParam]);

  const mobileAllowed = Boolean(cfg.enableMobileOtp || cfg.enableMobilePassword);
  const emailAllowed = Boolean(cfg.enableEmailOtp || cfg.enableEmailPassword);

  const valid = mode === 'mobile' ? isValidIndianMobile(mobile) : isValidEmail(email);
  const mobileErr =
    mobile.length > 0 && !isValidIndianMobile(mobile)
      ? 'Please enter a valid 10-digit Indian mobile number.'
      : null;
  const emailErr =
    email.trim().length > 0 && !isValidEmail(email)
      ? 'Please enter a valid email address.'
      : null;

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const contact = mode === 'mobile' ? mobile.replace(/\D/g, '').slice(0, 10) : email.trim().toLowerCase();
    writeAuthFlow({
      contactType: mode,
      contact,
      maskedContact: maskIdentifierLocal(mode, contact),
      redirect: sanitizeInternalRedirect(redirectParam ?? readAuthFlow()?.redirect),
    });
    router.push('/login/method');
  };

  return (
    <AuthShell
      eyebrow="Customer Sign In"
      footer={
        <p className="text-balance">
          By continuing, you agree to our{' '}
          <Link href="/account/support" className="text-[#006B39] underline">
            Terms of Service
          </Link>{' '}
          and{' '}
          <Link href="/account/support" className="text-[#006B39] underline">
            Privacy Policy
          </Link>
          .
        </p>
      }
    >
      <div>
        <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
          Login or Sign Up
        </h1>
        <p className="text-[14px] text-[#525252] mt-1">
          Get your daily essentials delivered in minutes.
        </p>
      </div>

      <ContactTabs
        mode={mode}
        onChange={setMode}
        showMobile={mobileAllowed}
        showEmail={emailAllowed}
      />

      <form onSubmit={handleContinue} className="flex flex-col gap-4">
        {mode === 'mobile' ? (
          <MobileInput value={mobile} onChange={setMobile} error={mobileErr} />
        ) : (
          <EmailInput value={email} onChange={setEmail} error={emailErr} />
        )}

        <button
          type="submit"
          disabled={!valid}
          className="h-[52px] w-full rounded-xl bg-[#008749] hover:bg-[#006B39] disabled:bg-[#E8E8E8] disabled:text-[#525252] disabled:cursor-not-allowed text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <span>Continue</span>
          <ArrowRight size={18} />
        </button>
      </form>

      {cfg.enableRegistration !== false && (
        <p className="text-[14px] text-[#525252] text-center pt-1">
          New to Swipto?{' '}
          <Link
            href={
              redirectParam
                ? `/signup?redirect=${encodeURIComponent(sanitizeInternalRedirect(redirectParam))}`
                : '/signup'
            }
            className="text-[#006B39] font-semibold hover:underline"
          >
            Create Account
          </Link>
        </p>
      )}
    </AuthShell>
  );
}

export default function LoginEntryPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F8FA]" />}>
      <LoginEntryContent />
    </Suspense>
  );
}
