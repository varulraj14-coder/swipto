'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, User } from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthShell } from '@/components/auth/AuthShell';
import { EmailInput, MobileInput, PasswordInput } from '@/components/auth/AuthInputs';
import { customerApi } from '@/lib/api';
import {
  isValidEmail,
  isValidIndianMobile,
  readAuthFlow,
  sanitizeInternalRedirect,
  writeAuthFlow,
} from '@/lib/auth-flow';
import { useAuth } from '@/providers/AuthProvider';
import type { AuthTokensDto } from '@/shared/types';

function SignupContent() {
  const router = useRouter();
  const sp = useSearchParams();
  const redirectParam = sp.get('redirect');
  const { setSession } = useAuth();

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (redirectParam) {
      writeAuthFlow({
        redirect: sanitizeInternalRedirect(redirectParam),
        authOperation: 'signup',
        flow: 'new',
      });
    } else {
      const existing = readAuthFlow();
      const keptRedirect =
        existing?.redirect?.startsWith('/checkout') || existing?.redirect?.startsWith('/payment')
          ? existing.redirect
          : '/';
      writeAuthFlow({
        redirect: sanitizeInternalRedirect(keptRedirect),
        authOperation: 'signup',
        flow: 'new',
      });
    }
  }, [redirectParam]);

  const nameValid = fullName.trim().length >= 2;
  const mobileValid = isValidIndianMobile(mobile);
  const emailValid = email.trim() === '' || isValidEmail(email);
  const passwordValid =
    password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
  const confirmValid = confirmPassword.length > 0 && confirmPassword === password;

  const canSubmit = nameValid && mobileValid && emailValid && passwordValid && confirmValid;

  const loginHref = redirectParam
    ? `/login?redirect=${encodeURIComponent(sanitizeInternalRedirect(redirectParam))}`
    : '/login';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!nameValid) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!mobileValid) {
      setFormError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!emailValid) {
      setFormError('Please enter a valid email address or leave it blank.');
      return;
    }
    if (!passwordValid) {
      setFormError('Password must be at least 8 characters and include a letter and a number.');
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await customerApi.post<{ success: true } & AuthTokensDto>(
        '/auth/register/direct',
        {
          name: fullName.trim(),
          phone: mobile.replace(/\D/g, '').slice(0, 10),
          email: email.trim() ? email.trim().toLowerCase() : null,
          password,
          marketingConsent,
        },
      );

      setSession(res.user, res.accessToken, res.refreshToken);
      const flow = readAuthFlow();
      const safeDest = sanitizeInternalRedirect(redirectParam ?? flow?.redirect);
      const isCheckout =
        safeDest.startsWith('/checkout') || safeDest.startsWith('/payment');

      writeAuthFlow({
        redirect: safeDest,
        flow: isCheckout ? 'checkout' : 'new',
        authOperation: 'signup',
        userName: res.user.name,
        registrationToken: undefined,
      });

      router.replace('/auth/success');
    } catch (err) {
      const msg = (err as Error).message || 'Could not create your account. Please try again.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      backHref={loginHref}
      eyebrow="New Customer"
      footer={
        <p className="text-balance">
          By creating an account, you agree to our{' '}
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
          Create Your Swipto Account
        </h1>
        <p className="text-[14px] text-[#525252] mt-1">
          Get your daily essentials delivered in minutes.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5" noValidate>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="signup-full-name" className="text-[14px] font-semibold text-[#161616]">
            Full Name
          </label>
          <div className="h-[52px] flex items-center border border-[#E8E8E8] rounded-xl bg-[#F7F8FA] focus-within:bg-white focus-within:border-[#008749] focus-within:ring-2 focus-within:ring-[#008749]/20 transition-colors">
            <User size={17} className="text-[#525252] ml-3.5 shrink-0 pointer-events-none" />
            <input
              id="signup-full-name"
              type="text"
              autoComplete="name"
              required
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                setFormError(null);
              }}
              placeholder="Enter your full name"
              className="flex-1 min-w-0 h-full pl-2.5 pr-3.5 bg-transparent border-0 shadow-none text-[14px] text-[#161616] placeholder:text-[#737373] outline-none focus:outline-none focus-visible:outline-none focus:ring-0"
            />
          </div>
        </div>

        <MobileInput
          id="signup-mobile"
          label="Mobile Number"
          value={mobile}
          onChange={(v) => {
            setMobile(v);
            setFormError(null);
          }}
          error={
            mobile.length > 0 && !mobileValid
              ? 'Please enter a valid 10-digit Indian mobile number.'
              : null
          }
        />

        <EmailInput
          id="signup-email"
          label="Email Address"
          optional
          value={email}
          onChange={(v) => {
            setEmail(v);
            setFormError(null);
          }}
          error={email.trim().length > 0 && !emailValid ? 'Please enter a valid email address.' : null}
        />

        <PasswordInput
          id="signup-password"
          label="Create Password"
          autoComplete="new-password"
          placeholder="Min 8 chars with letter & number"
          value={password}
          onChange={(v) => {
            setPassword(v);
            setFormError(null);
          }}
          error={
            password.length > 0 && !passwordValid
              ? 'Use at least 8 characters with both a letter and a number.'
              : null
          }
        />

        <PasswordInput
          id="signup-confirm-password"
          label="Confirm Password"
          autoComplete="new-password"
          placeholder="Re-enter your password"
          value={confirmPassword}
          onChange={(v) => {
            setConfirmPassword(v);
            setFormError(null);
          }}
          error={confirmPassword.length > 0 && !confirmValid ? 'Passwords do not match.' : null}
        />

        <label className="flex items-start gap-2.5 cursor-pointer select-none pt-0.5">
          <input
            type="checkbox"
            checked={marketingConsent}
            onChange={(e) => setMarketingConsent(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded border-[#E8E8E8] text-[#008749] accent-[#008749] focus:ring-[#008749]"
          />
          <span className="text-[12px] text-[#525252] leading-relaxed">
            Send me order updates, instant deals, and grocery offers on WhatsApp &amp; Email (optional).
          </span>
        </label>

        {formError && (
          <p className="text-[12px] text-[#DC2626] font-medium" role="alert">
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={!canSubmit || submitting}
          className="h-[52px] w-full rounded-xl bg-[#008749] hover:bg-[#006B39] disabled:bg-[#E8E8E8] disabled:text-[#525252] disabled:cursor-not-allowed text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <span>{submitting ? 'Creating Account…' : 'Create Account'}</span>
          <ArrowRight size={18} />
        </button>
      </form>

      <p className="text-[14px] text-[#525252] text-center">
        Already have an account?{' '}
        <Link href={loginHref} className="text-[#006B39] font-semibold hover:underline">
          Login
        </Link>
      </p>
    </AuthShell>
  );
}

export default function SignupEntryPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F8FA]" />}>
      <SignupContent />
    </Suspense>
  );
}
