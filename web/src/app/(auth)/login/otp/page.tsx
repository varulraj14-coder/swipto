'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthShell } from '@/components/auth/AuthShell';
import { OtpInputGrid } from '@/components/auth/AuthInputs';
import { customerApi } from '@/lib/api';
import { readAuthFlow, writeAuthFlow } from '@/lib/auth-flow';
import { useAuth } from '@/providers/AuthProvider';
import type { UserDto } from '@/shared/types';

export default function LoginOtpPage() {
  const router = useRouter();
  const { setSession } = useAuth();

  const [contactType, setContactType] = useState<'mobile' | 'email'>('mobile');
  const [contact, setContact] = useState('');
  const [masked, setMasked] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [countdown, setCountdown] = useState(30);

  useEffect(() => {
    const flow = readAuthFlow();
    if (!flow?.contact) {
      router.replace('/login');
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
    if (code.replace(/\D/g, '').length !== 6) {
      setError('Please enter all 6 digits of your OTP.');
      return;
    }
    setError(null);
    setVerifying(true);
    try {
      const res = await customerApi.post<{
        success: true;
        needsRegistration: boolean;
        registrationToken?: string;
        accessToken?: string;
        refreshToken?: string;
        user?: UserDto;
        maskedContact?: string;
      }>('/auth/otp/verify', {
        identifier: contact,
        contactType,
        code,
        rememberMe: true,
      });

      if (res.needsRegistration && res.registrationToken) {
        writeAuthFlow({
          registrationToken: res.registrationToken,
          maskedContact: res.maskedContact || masked,
          flow: 'new',
          authOperation: 'signup',
        });
        toast.success('Contact verified! Complete your profile to create your account.');
        router.push('/signup/profile');
        return;
      }

      if (res.accessToken && res.refreshToken && res.user) {
        const flow = readAuthFlow();
        setSession(res.user, res.accessToken, res.refreshToken);
        writeAuthFlow({
          flow:
            flow?.redirect?.startsWith('/checkout') || flow?.redirect?.startsWith('/payment')
              ? 'checkout'
              : 'existing',
          authOperation: 'login',
          userName: res.user.name,
        });
        router.replace('/auth/success');
      }
    } catch (err) {
      setError((err as Error).message || 'Invalid or expired OTP.');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!contact || countdown > 0) return;
    setResending(true);
    setError(null);
    try {
      const res = await customerApi.post<{
        success: true;
        resendCooldownSeconds?: number;
      }>('/auth/otp/resend', {
        identifier: contact,
        contactType,
        purpose: 'LOGIN',
      });
      setCode('');
      setCountdown(res.resendCooldownSeconds ?? 30);
      toast.success('A new verification code has been sent.');
    } catch (err) {
      setError((err as Error).message || 'Unable to resend OTP right now.');
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell backHref="/login/method">
      <div className="flex items-center gap-2 text-[#006B39]">
        <ShieldCheck size={19} />
        <span className="text-[12px] font-bold uppercase tracking-wider">Secure Verification</span>
      </div>

      <div>
        <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
          Verify your OTP
        </h1>
        <p className="text-[14px] text-[#525252] mt-1">
          Enter the 6-digit code sent to{' '}
          <strong className="text-[#161616] tabular-nums">{masked}</strong>{' '}
          <Link href="/login" className="text-[#006B39] font-semibold hover:underline">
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
              disabled={resending}
              onClick={() => void handleResend()}
              className="text-[#006B39] font-semibold hover:underline cursor-pointer disabled:opacity-60"
            >
              {resending ? 'Sending…' : "Didn't receive the code? Resend OTP"}
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={verifying || code.length < 6}
          className="h-[52px] w-full rounded-xl bg-[#008749] hover:bg-[#006B39] disabled:bg-[#E8E8E8] disabled:text-[#525252] disabled:cursor-not-allowed text-white text-[14px] font-semibold flex items-center justify-center transition-colors cursor-pointer"
        >
          {verifying ? 'Verifying…' : 'Verify & Login'}
        </button>
      </form>

      <div className="text-center pt-1">
        <Link href="/login/password" className="text-[14px] font-semibold text-[#006B39] hover:underline">
          Login with Password Instead
        </Link>
      </div>
    </AuthShell>
  );
}
