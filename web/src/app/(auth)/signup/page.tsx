'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthShell } from '@/components/auth/AuthShell';
import { ContactTabs, EmailInput, MobileInput } from '@/components/auth/AuthInputs';
import { customerApi } from '@/lib/api';
import { isValidEmail, isValidIndianMobile, writeAuthFlow } from '@/lib/auth-flow';

export default function SignupEntryPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'mobile' | 'email'>('mobile');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false); // Unchecked by default per spec!
  const [sending, setSending] = useState(false);

  const valid = mode === 'mobile' ? isValidIndianMobile(mobile) : isValidEmail(email);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setSending(true);
    const contact =
      mode === 'mobile' ? mobile.replace(/\D/g, '').slice(0, 10) : email.trim().toLowerCase();
    try {
      const res = await customerApi.post<{ success: true; maskedContact: string }>(
        '/auth/register/request-otp',
        { identifier: contact, contactType: mode },
      );
      writeAuthFlow({
        contactType: mode,
        contact,
        maskedContact: res.maskedContact,
        marketingConsent,
        flow: 'new',
      });
      router.push('/signup/verify');
    } catch (err) {
      toast.error((err as Error).message || 'Could not send verification code.');
    } finally {
      setSending(false);
    }
  };

  return (
    <AuthShell
      backHref="/login"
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
        <p className="text-[14px] text-[#525252] mt-1">Get groceries delivered in 10 minutes.</p>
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

        <label className="flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={marketingConsent}
            onChange={(e) => setMarketingConsent(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded border-[#E8E8E8] text-[#008749] focus:ring-[#008749]"
          />
          <span className="text-[12px] text-[#525252]">
            Send me order updates, instant deals, and grocery offers on WhatsApp &amp; Email (optional).
          </span>
        </label>

        <button
          type="submit"
          disabled={!valid || sending}
          className="h-[52px] w-full rounded-xl bg-[#008749] hover:bg-[#006B39] disabled:bg-[#E8E8E8] disabled:text-[#525252] disabled:cursor-not-allowed text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <span>{sending ? 'Sending OTP…' : 'Send OTP'}</span>
          <ArrowRight size={18} />
        </button>
      </form>

      <p className="text-[14px] text-[#525252] text-center">
        Already have an account?{' '}
        <Link href="/login" className="text-[#006B39] font-semibold hover:underline">
          Login
        </Link>
      </p>
    </AuthShell>
  );
}
