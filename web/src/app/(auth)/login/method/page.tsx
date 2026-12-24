'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, Lock, Smartphone } from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthShell } from '@/components/auth/AuthShell';
import { customerApi } from '@/lib/api';
import { readAuthFlow, writeAuthFlow } from '@/lib/auth-flow';
import type { AuthSettingsDto } from '@/shared/types';

export default function ChooseLoginMethodPage() {
  const router = useRouter();
  const [masked, setMasked] = useState('');
  const [contactType, setContactType] = useState<'mobile' | 'email'>('mobile');
  const [contact, setContact] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [cfg, setCfg] = useState<Partial<AuthSettingsDto>>({
    enableMobileOtp: true,
    enableEmailOtp: true,
    enableMobilePassword: true,
    enableEmailPassword: true,
    enableRegistration: true,
  });

  useEffect(() => {
    const flow = readAuthFlow();
    if (!flow?.contact) {
      router.replace('/login');
      return;
    }
    setContactType(flow.contactType);
    setContact(flow.contact);
    setMasked(flow.maskedContact || flow.contact);

    customerApi
      .get<{ success: true; config: Partial<AuthSettingsDto> }>('/auth/config')
      .then((res) => {
        if (res.config) setCfg(res.config);
      })
      .catch(() => {});
  }, [router]);

  const otpEnabled = contactType === 'mobile' ? cfg.enableMobileOtp !== false : cfg.enableEmailOtp !== false;
  const pwdEnabled =
    contactType === 'mobile' ? cfg.enableMobilePassword !== false : cfg.enableEmailPassword !== false;

  const handleChooseOtp = async () => {
    if (!contact) return;
    setSendingOtp(true);
    try {
      const res = await customerApi.post<{
        success: true;
        maskedContact: string;
      }>('/auth/otp/request', {
        identifier: contact,
        contactType,
        purpose: 'LOGIN',
      });
      writeAuthFlow({ maskedContact: res.maskedContact });
      router.push('/login/otp');
    } catch (err) {
      toast.error((err as Error).message || 'Unable to send OTP right now.');
    } finally {
      setSendingOtp(false);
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
    <AuthShell backHref="/login">
      <div>
        <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
          Choose how to log in
        </h1>
        {masked && (
          <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F7F8FA] border border-[#E8E8E8]">
            <span className="text-[14px] font-semibold text-[#161616] tabular-nums">{masked}</span>
            <Link href="/login" className="text-[12px] text-[#006B39] font-semibold hover:underline">
              Edit
            </Link>
          </div>
        )}
      </div>

      {otpEnabled && (
        <button
          type="button"
          disabled={sendingOtp}
          onClick={() => void handleChooseOtp()}
          className="group p-4 rounded-xl border-2 border-[#008749] bg-[#EFFAF3]/50 hover:bg-[#EFFAF3] flex items-center justify-between gap-3 transition-colors text-left cursor-pointer disabled:opacity-60"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-11 h-11 rounded-xl bg-[#008749] text-white flex items-center justify-center shrink-0">
              <Smartphone size={21} />
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[16px] font-semibold text-[#161616]">
                  {sendingOtp ? 'Sending OTP…' : 'Login with OTP'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#FFD600] text-[#161616] text-[11px] font-bold">
                  Recommended
                </span>
              </div>
              <p className="text-[12px] text-[#525252] mt-0.5">
                Receive a one-time verification code.
              </p>
            </div>
          </div>
          <ChevronRight
            size={21}
            className="text-[#006B39] group-hover:translate-x-0.5 transition-transform shrink-0"
          />
        </button>
      )}

      {pwdEnabled && (
        <Link
          href="/login/password"
          className="group p-4 rounded-xl border border-[#E8E8E8] bg-white hover:border-[#008749] flex items-center justify-between gap-3 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-11 h-11 rounded-xl bg-[#F7F8FA] border border-[#E8E8E8] text-[#161616] flex items-center justify-center shrink-0">
              <Lock size={20} />
            </span>
            <div>
              <span className="text-[16px] font-semibold text-[#161616] block">
                Login with Password
              </span>
              <p className="text-[12px] text-[#525252] mt-0.5">
                Use your existing account password.
              </p>
            </div>
          </div>
          <ChevronRight
            size={21}
            className="text-[#525252] group-hover:text-[#006B39] group-hover:translate-x-0.5 transition-transform shrink-0"
          />
        </Link>
      )}

      {cfg.enableRegistration !== false && (
        <p className="text-[14px] text-[#525252] text-center pt-2">
          New to Swipto?{' '}
          <Link href={signupHref} className="text-[#006B39] font-semibold hover:underline">
            Create Account
          </Link>
        </p>
      )}
    </AuthShell>
  );
}
