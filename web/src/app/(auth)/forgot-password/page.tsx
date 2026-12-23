'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, KeyRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthShell } from '@/components/auth/AuthShell';
import { ContactTabs, EmailInput, MobileInput } from '@/components/auth/AuthInputs';
import { customerApi } from '@/lib/api';
import {
  isValidEmail,
  isValidIndianMobile,
  maskIdentifierLocal,
  readAuthFlow,
  writeAuthFlow,
} from '@/lib/auth-flow';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'mobile' | 'email'>('mobile');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const flow = readAuthFlow();
    if (!flow?.contact) return;
    setMode(flow.contactType);
    if (flow.contactType === 'email') setEmail(flow.contact);
    else setMobile(flow.contact.replace(/^\+91/, '').replace(/\D/g, '').slice(0, 10));
  }, []);

  const valid = mode === 'mobile' ? isValidIndianMobile(mobile) : isValidEmail(email);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setSending(true);
    const contact =
      mode === 'mobile' ? mobile.replace(/\D/g, '').slice(0, 10) : email.trim().toLowerCase();
    try {
      const res = await customerApi.post<{ success: true; message: string; maskedContact: string }>(
        '/auth/forgot-password',
        { identifier: contact, contactType: mode },
      );
      writeAuthFlow({
        contactType: mode,
        contact,
        maskedContact: res.maskedContact || maskIdentifierLocal(mode, contact),
      });
      toast.success(
        res.message || 'If an eligible account exists, a verification code will be sent.',
      );
      router.push('/forgot-password/verify');
    } catch (err) {
      toast.error((err as Error).message || 'Could not process request.');
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthShell
      backHref="/login/password"
      footer={<span>We&apos;ll send a 6-digit verification code to reset your password.</span>}
    >
      <div className="w-12 h-12 rounded-full bg-[#EFFAF3] flex items-center justify-center text-[#006B39]">
        <KeyRound size={22} />
      </div>

      <div>
        <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
          Forgot Your Password?
        </h1>
        <p className="text-[14px] text-[#525252] mt-1">
          Enter your registered mobile number or email to receive a reset OTP.
        </p>
      </div>

      <ContactTabs mode={mode} onChange={setMode} />

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {mode === 'mobile' ? (
          <MobileInput
            value={mobile}
            onChange={setMobile}
            error={
              mobile.length > 0 && !isValidIndianMobile(mobile)
                ? 'Please enter a valid 10-digit Indian mobile number.'
                : null
            }
          />
        ) : (
          <EmailInput
            value={email}
            onChange={setEmail}
            error={
              email.trim().length > 0 && !isValidEmail(email)
                ? 'Please enter a valid email address.'
                : null
            }
          />
        )}

        <button
          type="submit"
          disabled={!valid || sending}
          className="h-[52px] w-full rounded-xl bg-[#008749] hover:bg-[#006B39] disabled:bg-[#E8E8E8] disabled:text-[#525252] disabled:cursor-not-allowed text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <span>{sending ? 'Sending…' : 'Send Reset OTP'}</span>
          <ArrowRight size={18} />
        </button>
      </form>

      <div className="text-center pt-1">
        <Link href="/login/password" className="text-[14px] font-semibold text-[#006B39] hover:underline">
          Back to Login
        </Link>
      </div>
    </AuthShell>
  );
}
