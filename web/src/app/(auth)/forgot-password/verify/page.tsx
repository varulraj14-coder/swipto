'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthShell } from '@/components/auth/AuthShell';
import { OtpInputGrid } from '@/components/auth/AuthInputs';
import { customerApi } from '@/lib/api';
import { readAuthFlow, writeAuthFlow } from '@/lib/auth-flow';

export default function ForgotPasswordVerifyPage() {
  const router = useRouter();
  const [contactType, setContactType] = useState<'mobile' | 'email'>('mobile');
  const [contact, setContact] = useState('');
  const [masked, setMasked] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [countdown, setCountdown] = useState(30);

  useEffect(() => {
    const flow = readAuthFlow();
    if (!flow?.contact) {
      router.replace('/forgot-password');
      return;
    }
    setContactType(flow.contactType);
    setContact(flow.contact);
    setMasked(flow.maskedContact || flow.contact);
  }, [router]);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [countdown]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length < 6) {
      setError('Please enter all 6 digits of your reset code.');
      return;
    }
    setError(null);
    setVerifying(true);
    try {
      const res = await customerApi.post<{ success: true; resetToken: string }>(
        '/auth/forgot-password/verify',
        { identifier: contact, contactType, code },
      );
      writeAuthFlow({ resetToken: res.resetToken });
      router.push('/reset-password');
    } catch (err) {
      setError((err as Error).message || 'Invalid or expired reset code.');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (countdown > 0) return;
    try {
      const res = await customerApi.post<{ success: true; resendCooldownSeconds?: number }>(
        '/auth/otp/resend',
        { identifier: contact, contactType, purpose: 'PASSWORD_RESET' },
      );
      setCode('');
      setError(null);
      setCountdown(res.resendCooldownSeconds ?? 30);
      toast.success('If an eligible account exists, a new code has been sent.');
    } catch (err) {
      setError((err as Error).message || 'Could not resend OTP.');
    }
  };

  return (
    <AuthShell backHref="/forgot-password">
      <div className="flex items-center gap-2 text-[#006B39]">
        <ShieldAlert size={19} />
        <span className="text-[12px] font-bold uppercase tracking-wider">Password Recovery</span>
      </div>

      <div>
        <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
          Verify Your Identity
        </h1>
        <p className="text-[14px] text-[#525252] mt-1">
          Enter the 6-digit reset code sent to{' '}
          <strong className="text-[#161616] tabular-nums">{masked}</strong>{' '}
          <Link href="/forgot-password" className="text-[#006B39] font-semibold hover:underline">
            Change
          </Link>
        </p>
      </div>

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
          <span>{verifying ? 'Verifying…' : 'Verify OTP'}</span>
          <ArrowRight size={18} />
        </button>
      </form>
    </AuthShell>
  );
}
