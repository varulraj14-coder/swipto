'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { AuthShell } from '@/components/auth/AuthShell';
import { PasswordInput } from '@/components/auth/AuthInputs';
import { customerApi } from '@/lib/api';
import { readAuthFlow, writeAuthFlow } from '@/lib/auth-flow';
import { useAuth } from '@/providers/AuthProvider';
import type { AuthTokensDto } from '@/shared/types';

export default function LoginPasswordPage() {
  const router = useRouter();
  const { setSession } = useAuth();

  const [contactType, setContactType] = useState<'mobile' | 'email'>('mobile');
  const [contact, setContact] = useState('');
  const [masked, setMasked] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await customerApi.post<{ success: true } & AuthTokensDto>(
        '/auth/login/password',
        {
          identifier: contact,
          password,
          rememberMe,
        },
      );
      setSession(res.user, res.accessToken, res.refreshToken);
      const flow = readAuthFlow();
      if (res.user.role === 'ADMIN') {
        router.replace('/admin');
        return;
      }
      if (res.user.role === 'DELIVERY_PARTNER') {
        router.replace('/delivery');
        return;
      }
      writeAuthFlow({
        flow:
          flow?.redirect?.startsWith('/checkout') || flow?.redirect?.startsWith('/payment')
            ? 'checkout'
            : 'existing',
        authOperation: 'login',
        userName: res.user.name,
      });
      router.replace('/auth/success');
    } catch (err) {
      setError((err as Error).message || 'Incorrect credentials. Please try again or use OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleSwitchOtp = async () => {
    try {
      const res = await customerApi.post<{ success: true; maskedContact: string }>(
        '/auth/otp/request',
        { identifier: contact, contactType, purpose: 'LOGIN' },
      );
      writeAuthFlow({ maskedContact: res.maskedContact });
      router.push('/login/otp');
    } catch (err) {
      toast.error((err as Error).message || 'Could not send OTP.');
    }
  };

  const [signupHref, setSignupHref] = useState('/signup');
  useEffect(() => {
    const flow = readAuthFlow();
    if (flow?.redirect && (flow.redirect.startsWith('/checkout') || flow.redirect.startsWith('/payment'))) {
      setSignupHref(`/signup?redirect=${encodeURIComponent(flow.redirect)}`);
    }
  }, []);

  return (
    <AuthShell backHref="/login/method">
      <div>
        <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
          Welcome Back!
        </h1>
        <p className="text-[14px] text-[#525252] mt-1">Enter your password to continue.</p>
        {masked && (
          <div className="mt-2.5 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F7F8FA] border border-[#E8E8E8]">
            <span className="text-[14px] font-semibold text-[#161616] tabular-nums">{masked}</span>
            <Link href="/login" className="text-[12px] text-[#006B39] font-semibold hover:underline">
              Edit
            </Link>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <PasswordInput
          id="pwd-input"
          label="Password"
          value={password}
          onChange={(v) => {
            setPassword(v);
            setError(null);
          }}
          error={error}
        />

        <div className="flex items-center justify-between text-[12px]">
          <label className="inline-flex items-center gap-2 text-[#525252] cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-[#E8E8E8] text-[#008749] focus:ring-[#008749]"
            />
            <span>Remember me</span>
          </label>
          <Link href="/forgot-password" className="text-[#006B39] font-semibold hover:underline">
            Forgot Password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="h-[52px] w-full rounded-xl bg-[#008749] hover:bg-[#006B39] text-white text-[14px] font-semibold transition-colors cursor-pointer disabled:opacity-60"
        >
          {loading ? 'Signing in…' : 'Login'}
        </button>
      </form>

      <div className="flex items-center gap-3">
        <span className="flex-1 h-px bg-[#E8E8E8]" />
        <span className="text-[12px] text-[#525252]">OR</span>
        <span className="flex-1 h-px bg-[#E8E8E8]" />
      </div>

      <button
        type="button"
        onClick={() => void handleSwitchOtp()}
        className="h-[52px] w-full rounded-xl border border-[#008749] text-[#006B39] hover:bg-[#EFFAF3] text-[14px] font-semibold flex items-center justify-center transition-colors cursor-pointer"
      >
        Login with OTP
      </button>

      <p className="text-[14px] text-[#525252] text-center">
        Don&apos;t have an account?{' '}
        <Link href={signupHref} className="text-[#006B39] font-semibold hover:underline">
          Sign Up
        </Link>
      </p>
    </AuthShell>
  );
}
