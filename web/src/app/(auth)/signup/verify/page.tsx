'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthShell } from '@/components/auth/AuthShell';
import { OtpInputGrid } from '@/components/auth/AuthInputs';
import { customerApi } from '@/lib/api';
import { readAuthFlow, writeAuthFlow } from '@/lib/auth-flow';

export default function SignupVerifyPage() {
  const router = useRouter();
  const [contactType, setContactType] = useState<'mobile' | 'email'>('mobile');
  const [contact, setContact] = useState('');
  const [masked, setMasked] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [existingNotice, setExistingNotice] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [countdown, setCountdown] = useState(30);

  useEffect(() => {
    const flow = readAuthFlow();
    if (!flow?.contact) {
      router.replace('/signup');
      return;
    }
    setContactType(flow.contactType);
    setContact(flow.contact);
    setMasked(flow.maskedContact || flow.contact);
    setMarketingConsent(Boolean(flow.marketingConsent));
  }, [router]);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [countdown]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length < 6) {
      setError('Please enter all 6 digits of your OTP.');
      return;
    }
    setError(null);
    setVerifying(true);
    try {
      const res = await customerApi.post<{
        success: true;
        existingAccount: boolean;
        registrationToken?: string;
        maskedContact?: string;
      }>('/auth/register/verify-otp', {
        identifier: contact,
        contactType,
        code,
        marketingConsent,
      });

      if (res.existingAccount) {
        setExistingNotice(true);
        return;
      }
      if (res.registrationToken) {
        writeAuthFlow({
          registrationToken: res.registrationToken,
          maskedContact: res.maskedContact || masked,
          flow: 'new',
        });
        router.push('/signup/profile');
      }
    } catch (err) {
      setError((err as Error).message || 'Invalid or expired OTP.');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (countdown > 0) return;
    try {
      const res = await customerApi.post<{ success: true; resendCooldownSeconds?: number }>(
        '/auth/otp/resend',
        { identifier: contact, contactType, purpose: 'SIGNUP' },
      );
      setCode('');
      setError(null);
      setCountdown(res.resendCooldownSeconds ?? 30);
      toast.success('New verification code sent.');
    } catch (err) {
      setError((err as Error).message || 'Could not resend OTP.');
    }
  };

  return (
    <AuthShell backHref="/signup">
      {/* Compact 2-Step Progress Indicator */}
      <div className="grid grid-cols-2 gap-2">
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#EFFAF3] border border-[#008749]/30 text-[#006B39]">
          <span className="w-5 h-5 rounded-full bg-[#008749] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
            1
          </span>
          <span className="text-[12px] font-semibold truncate">Step 1 – Verification</span>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#F7F8FA] border border-[#E8E8E8] text-[#525252]">
          <span className="w-5 h-5 rounded-full bg-[#E8E8E8] text-[#161616] text-[11px] font-bold flex items-center justify-center shrink-0">
            2
          </span>
          <span className="text-[12px] font-medium truncate">Step 2 – Profile Details</span>
        </div>
      </div>

      <div>
        <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
          Verify Your Account
        </h1>
        <p className="text-[14px] text-[#525252] mt-1">
          Enter the 6-digit code sent to{' '}
          <strong className="text-[#161616] tabular-nums">{masked}</strong>{' '}
          <Link href="/signup" className="text-[#006B39] font-semibold hover:underline">
            Change
          </Link>
        </p>
      </div>

      {existingNotice ? (
        <div className="p-4 rounded-xl bg-[#EFFAF3] border border-[#008749]/40 flex flex-col gap-3">
          <p className="text-[14px] font-semibold text-[#161616]">
            An account already exists with this contact.
          </p>
          <p className="text-[12px] text-[#525252]">
            Please continue to login to access your existing Swipto profile and orders.
          </p>
          <Link
            href="/login/method"
            className="h-11 rounded-xl bg-[#008749] text-white text-[14px] font-semibold flex items-center justify-center"
          >
            Login to Existing Account
          </Link>
        </div>
      ) : (
        <form onSubmit={handleVerify} className="flex flex-col gap-4">
          <OtpInputGrid
            value={code}
            onChange={(v) => {
              setCode(v);
              setError(null);
            }}
            hasError={Boolean(error)}
          />
          {error && <p className="text-[12px] text-[#DC2626]">{error}</p>}

          <div className="flex items-center justify-between text-[12px]">
            {countdown > 0 ? (
              <span className="text-[#525252] tabular-nums">
                Resend OTP in 00:{String(countdown).padStart(2, '0')}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void handleResend()}
                className="text-[#006B39] font-semibold hover:underline cursor-pointer"
              >
                Didn&apos;t receive the code? Resend OTP
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={verifying || code.length < 6}
            className="h-[52px] w-full rounded-xl bg-[#008749] hover:bg-[#006B39] disabled:bg-[#E8E8E8] disabled:text-[#525252] disabled:cursor-not-allowed text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>{verifying ? 'Verifying…' : 'Verify & Continue'}</span>
            <ArrowRight size={18} />
          </button>
        </form>
      )}
    </AuthShell>
  );
}
