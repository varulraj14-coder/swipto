'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, ChevronDown, Lock, User } from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthShell } from '@/components/auth/AuthShell';
import {
  EmailInput,
  MobileInput,
  PasswordInput,
  PasswordStrengthMeter,
} from '@/components/auth/AuthInputs';
import { customerApi } from '@/lib/api';
import {
  isValidEmail,
  isValidIndianMobile,
  readAuthFlow,
  writeAuthFlow,
} from '@/lib/auth-flow';
import { useAuth } from '@/providers/AuthProvider';
import type { AuthTokensDto } from '@/shared/types';

export default function CompleteProfilePage() {
  const router = useRouter();
  const { setSession } = useAuth();

  const [contactType, setContactType] = useState<'mobile' | 'email'>('mobile');
  const [registrationToken, setRegistrationToken] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [pwdOpen, setPwdOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const flow = readAuthFlow();
    if (!flow?.registrationToken) {
      toast.error('Please verify your mobile number or email first.');
      router.replace('/signup');
      return;
    }
    setContactType(flow.contactType);
    setRegistrationToken(flow.registrationToken);
    setMarketingConsent(Boolean(flow.marketingConsent));
    if (flow.contactType === 'mobile') {
      setMobile(flow.contact.replace(/^\+91/, '').replace(/\D/g, '').slice(0, 10));
    } else {
      setEmail(flow.contact);
    }
  }, [router]);

  const submitAccount = async (ignorePwd: boolean) => {
    setError(null);
    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (contactType === 'mobile' && email.trim() && !isValidEmail(email)) {
      setError('Please enter a valid email address or leave it blank.');
      return;
    }
    if (contactType === 'email' && mobile.trim() && !isValidIndianMobile(mobile)) {
      setError('Please enter a valid 10-digit Indian mobile number or leave it blank.');
      return;
    }
    if (!ignorePwd && pwdOpen && password) {
      if (password.length < 8 || !/\d/.test(password) || !/[A-Za-z]/.test(password)) {
        setError('Password must be at least 8 characters and include a letter and number.');
        return;
      }
      if (password !== confirmPwd) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await customerApi.post<{ success: true } & AuthTokensDto>(
        '/auth/register/complete',
        {
          registrationToken,
          name: name.trim(),
          email: contactType === 'mobile' && email.trim() ? email.trim().toLowerCase() : null,
          phone: contactType === 'email' && mobile.trim() ? mobile.trim() : null,
          password: !ignorePwd && pwdOpen && password ? password : null,
          marketingConsent,
        },
      );
      setSession(res.user, res.accessToken, res.refreshToken);
      const flow = readAuthFlow();
      writeAuthFlow({
        flow:
          flow?.redirect?.startsWith('/checkout') || flow?.redirect?.startsWith('/payment')
            ? 'checkout'
            : 'new',
        authOperation: 'signup',
        userName: res.user.name,
        registrationToken: undefined,
      });
      router.replace('/auth/success');
    } catch (err) {
      setError((err as Error).message || 'Could not complete registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      backHref="/signup/verify"
      footer={<span>You can update your profile anytime in Account Settings.</span>}
    >
      {/* Compact 2-Step Progress Indicator */}
      <div className="grid grid-cols-2 gap-2">
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#F7F8FA] border border-[#E8E8E8] text-[#006B39]">
          <CheckCircle2 size={16} className="shrink-0" />
          <span className="text-[12px] font-medium truncate">Step 1 – Verified</span>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#EFFAF3] border border-[#008749]/30 text-[#006B39]">
          <span className="w-5 h-5 rounded-full bg-[#008749] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
            2
          </span>
          <span className="text-[12px] font-semibold truncate">Step 2 – Profile Details</span>
        </div>
      </div>

      <div>
        <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
          Tell Us About Yourself
        </h1>
        <p className="text-[14px] text-[#525252] mt-1">
          Just one quick step before your first 10-minute delivery.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitAccount(false);
        }}
        className="flex flex-col gap-3.5"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="full-name" className="text-[14px] font-semibold text-[#161616]">
            Full Name
          </label>
          <div className="h-[52px] flex items-center border border-[#E8E8E8] rounded-xl bg-[#F7F8FA] focus-within:bg-white focus-within:border-[#008749] focus-within:ring-2 focus-within:ring-[#008749]/20 transition-colors">
            <User size={17} className="text-[#525252] ml-3.5 shrink-0 pointer-events-none" />
            <input
              id="full-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your full name"
              className="flex-1 min-w-0 h-full pl-2.5 pr-3.5 bg-transparent border-0 shadow-none text-[14px] text-[#161616] placeholder:text-[#737373] outline-none focus:outline-none focus-visible:outline-none focus:ring-0"
            />
          </div>
        </div>

        <MobileInput
          id="profile-mobile"
          label={contactType === 'email' ? 'Mobile Number (Optional)' : 'Mobile Number'}
          value={mobile}
          onChange={setMobile}
          readOnly={contactType === 'mobile'}
          verified={contactType === 'mobile'}
        />

        <EmailInput
          id="profile-email"
          value={email}
          onChange={setEmail}
          readOnly={contactType === 'email'}
          verified={contactType === 'email'}
          optional={contactType === 'mobile'}
        />

        {/* Expandable Optional Password Section */}
        <div className="border border-[#E8E8E8] rounded-xl bg-[#F7F8FA]/60 overflow-hidden">
          <button
            type="button"
            onClick={() => setPwdOpen((v) => !v)}
            className="w-full px-3.5 py-3 flex items-center justify-between text-left cursor-pointer"
          >
            <span className="flex items-center gap-2 text-[14px] font-semibold text-[#161616]">
              <Lock size={17} className="text-[#006B39]" />
              <span>Set a password for faster login</span>
            </span>
            <ChevronDown
              size={18}
              className={`text-[#525252] transition-transform ${pwdOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {pwdOpen && (
            <div className="px-3.5 pb-3.5 pt-2 flex flex-col gap-3 border-t border-[#E8E8E8] bg-white">
              <PasswordInput
                id="create-pwd"
                label="Create Password"
                value={password}
                onChange={setPassword}
                placeholder="Minimum 8 characters"
                autoComplete="new-password"
              />
              <PasswordStrengthMeter password={password} />
              <PasswordInput
                id="confirm-pwd"
                label="Confirm Password"
                value={confirmPwd}
                onChange={setConfirmPwd}
                placeholder="Re-enter password"
                autoComplete="new-password"
                error={
                  confirmPwd.length > 0 && password !== confirmPwd
                    ? 'Passwords do not match'
                    : null
                }
              />
            </div>
          )}
        </div>

        {error && <p className="text-[12px] text-[#DC2626]">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="h-[52px] w-full rounded-xl bg-[#008749] hover:bg-[#006B39] text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
        >
          <span>{submitting ? 'Creating Account…' : 'Create My Account'}</span>
          <ArrowRight size={18} />
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={() => void submitAccount(true)}
          className="h-[44px] w-full rounded-xl border border-[#E8E8E8] hover:border-[#161616] text-[#161616] text-[14px] font-semibold flex items-center justify-center transition-colors cursor-pointer"
        >
          Continue without Password
        </button>
      </form>
    </AuthShell>
  );
}
