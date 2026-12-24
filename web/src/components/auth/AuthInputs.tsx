'use client';

import React, { useRef } from 'react';
import { CheckCircle2, Circle, Eye, EyeOff, Lock, Mail, Smartphone } from 'lucide-react';

export function ContactTabs({
  mode,
  onChange,
  showMobile = true,
  showEmail = true,
}: {
  mode: 'mobile' | 'email';
  onChange: (next: 'mobile' | 'email') => void;
  showMobile?: boolean;
  showEmail?: boolean;
}) {
  if (!showMobile && !showEmail) return null;
  if (showMobile && !showEmail) return null;
  if (!showMobile && showEmail) return null;
  return (
    <div
      className="grid grid-cols-2 gap-1 p-1 bg-[#F7F8FA] rounded-xl border border-[#E8E8E8]"
      role="tablist"
    >
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'mobile'}
        onClick={() => onChange('mobile')}
        className={`h-10 rounded-lg text-[14px] font-semibold transition-colors cursor-pointer ${
          mode === 'mobile'
            ? 'bg-white text-[#161616] border border-[#E8E8E8]'
            : 'text-[#525252] hover:text-[#161616]'
        }`}
      >
        Mobile Number
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={mode === 'email'}
        onClick={() => onChange('email')}
        className={`h-10 rounded-lg text-[14px] font-semibold transition-colors cursor-pointer ${
          mode === 'email'
            ? 'bg-white text-[#161616] border border-[#E8E8E8]'
            : 'text-[#525252] hover:text-[#161616]'
        }`}
      >
        Email Address
      </button>
    </div>
  );
}

export function MobileInput({
  id = 'input-mobile',
  value,
  onChange,
  error,
  readOnly,
  verified,
  label = 'Mobile Number',
}: {
  id?: string;
  value: string;
  onChange?: (val: string) => void;
  error?: string | null;
  readOnly?: boolean;
  verified?: boolean;
  label?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[14px] font-semibold text-[#161616]">
          {label}
        </label>
        {verified && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFFAF3] text-[#006B39] text-[11px] font-bold">
            <CheckCircle2 size={12} /> Verified
          </span>
        )}
      </div>
      <div
        className={`h-[52px] flex items-center border rounded-xl transition-colors ${
          verified
            ? 'border-[#008749]/40 bg-[#EFFAF3]/40'
            : error
              ? 'border-[#DC2626] bg-white focus-within:ring-2 focus-within:ring-[#DC2626]/15'
              : 'border-[#E8E8E8] bg-[#F7F8FA] focus-within:bg-white focus-within:border-[#008749] focus-within:ring-2 focus-within:ring-[#008749]/20'
        }`}
      >
        <div className="flex items-center gap-1.5 pl-3.5 pr-2 h-full shrink-0 select-none">
          <span aria-hidden="true" className="text-[16px] leading-none">
            🇮🇳
          </span>
          <span className="text-[14px] font-semibold text-[#161616]">+91</span>
        </div>
        <Smartphone size={17} className="text-[#525252] ml-1 shrink-0 pointer-events-none" />
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          maxLength={10}
          readOnly={readOnly}
          value={value}
          onChange={(e) => onChange?.(e.target.value.replace(/\D/g, '').slice(0, 10))}
          placeholder="Enter 10-digit mobile number"
          className="flex-1 min-w-0 h-full pl-2.5 pr-3.5 bg-transparent border-0 shadow-none text-[14px] text-[#161616] placeholder:text-[#737373] outline-none focus:outline-none focus-visible:outline-none focus:ring-0 tabular-nums"
        />
      </div>
      {error && <p className="text-[12px] text-[#DC2626]">{error}</p>}
    </div>
  );
}

export function EmailInput({
  id = 'input-email',
  value,
  onChange,
  error,
  readOnly,
  verified,
  label = 'Email Address',
  optional,
}: {
  id?: string;
  value: string;
  onChange?: (val: string) => void;
  error?: string | null;
  readOnly?: boolean;
  verified?: boolean;
  label?: string;
  optional?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[14px] font-semibold text-[#161616]">
          {label} {optional && <span className="text-[12px] font-normal text-[#737373]">(Optional)</span>}
        </label>
        {verified && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFFAF3] text-[#006B39] text-[11px] font-bold">
            <CheckCircle2 size={12} /> Verified
          </span>
        )}
      </div>
      <div
        className={`h-[52px] flex items-center border rounded-xl transition-colors ${
          verified
            ? 'border-[#008749]/40 bg-[#EFFAF3]/40'
            : error
              ? 'border-[#DC2626] bg-white focus-within:ring-2 focus-within:ring-[#DC2626]/15'
              : 'border-[#E8E8E8] bg-[#F7F8FA] focus-within:bg-white focus-within:border-[#008749] focus-within:ring-2 focus-within:ring-[#008749]/20'
        }`}
      >
        <Mail size={17} className="text-[#525252] ml-3.5 shrink-0 pointer-events-none" />
        <input
          id={id}
          type="email"
          autoComplete="email"
          readOnly={readOnly}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder="you@example.com"
          className="flex-1 min-w-0 h-full pl-2.5 pr-3.5 bg-transparent border-0 shadow-none text-[14px] text-[#161616] placeholder:text-[#737373] outline-none focus:outline-none focus-visible:outline-none focus:ring-0"
        />
      </div>
      {error && <p className="text-[12px] text-[#DC2626]">{error}</p>}
    </div>
  );
}

export function PasswordInput({
  id,
  label,
  value,
  onChange,
  placeholder = 'Enter your password',
  error,
  autoComplete = 'current-password',
}: {
  id: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  error?: string | null;
  autoComplete?: string;
}) {
  const [visible, setVisible] = React.useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[14px] font-semibold text-[#161616]">
        {label}
      </label>
      <div
        className={`h-[52px] flex items-center border rounded-xl transition-colors ${
          error
            ? 'border-[#DC2626] bg-white focus-within:ring-2 focus-within:ring-[#DC2626]/15'
            : 'border-[#E8E8E8] bg-[#F7F8FA] focus-within:bg-white focus-within:border-[#008749] focus-within:ring-2 focus-within:ring-[#008749]/20'
        }`}
      >
        <Lock size={17} className="text-[#525252] ml-3.5 shrink-0 pointer-events-none" />
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="flex-1 min-w-0 h-full pl-2.5 pr-1 bg-transparent border-0 shadow-none text-[14px] text-[#161616] placeholder:text-[#737373] outline-none focus:outline-none focus-visible:outline-none focus:ring-0"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="px-3.5 h-full flex items-center justify-center shrink-0 text-[#525252] hover:text-[#161616] rounded-r-xl outline-none focus-visible:ring-2 focus-visible:ring-[#008749]/30 cursor-pointer"
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {error && <p className="text-[12px] text-[#DC2626]">{error}</p>}
    </div>
  );
}

export function PasswordStrengthMeter({ password }: { password: string }) {
  const hasLen = password.length >= 8;
  const hasNum = /\d/.test(password) && /[A-Za-z]/.test(password);
  const hasSym = /[^A-Za-z0-9]/.test(password);
  const score = [hasLen, hasNum, hasSym].filter(Boolean).length;

  const label = !password
    ? 'Not set'
    : score === 1
      ? 'Weak'
      : score === 2
        ? 'Good'
        : 'Strong';
  const labelCls = !password
    ? 'text-[#525252]'
    : score === 1
      ? 'text-[#DC2626]'
      : score === 2
        ? 'text-[#FF6B00]'
        : 'text-[#006B39]';

  const barCls = (idx: number) => {
    if (score < idx) return 'bg-[#E8E8E8]';
    if (score === 1) return 'bg-[#DC2626]';
    if (score === 2) return 'bg-[#FF6B00]';
    return 'bg-[#008749]';
  };

  return (
    <div className="flex flex-col gap-2 bg-[#F7F8FA] border border-[#E8E8E8] rounded-xl p-3">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-[#525252] font-medium">Password strength</span>
        <span className={`font-semibold ${labelCls}`}>{label}</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <span className={`h-1.5 rounded-full ${barCls(1)}`} />
        <span className={`h-1.5 rounded-full ${barCls(2)}`} />
        <span className={`h-1.5 rounded-full ${barCls(3)}`} />
      </div>
      <ul className="flex flex-col gap-1 pt-0.5 text-[12px]">
        {[
          { ok: hasLen, text: 'At least 8 characters' },
          { ok: hasNum, text: 'Includes a letter and a number' },
          { ok: hasSym, text: 'Includes a special character (!@#$%)' },
        ].map((req) => (
          <li
            key={req.text}
            className={`flex items-center gap-1.5 ${
              req.ok ? 'text-[#006B39] font-medium' : 'text-[#525252]'
            }`}
          >
            {req.ok ? (
              <CheckCircle2 size={14} className="text-[#006B39] shrink-0" />
            ) : (
              <Circle size={14} className="text-[#737373] shrink-0" />
            )}
            <span>{req.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function OtpInputGrid({
  value,
  onChange,
  hasError,
}: {
  value: string;
  onChange: (next: string) => void;
  hasError?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  const setDigit = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, '').slice(0, 1);
    const next = [...digits];
    next[idx] = clean;
    onChange(next.join(''));
    if (clean && idx < 5) refs.current[idx + 1]?.focus();
  };

  return (
    <div className="grid grid-cols-6 gap-2" role="group" aria-label="6-digit OTP">
      {digits.map((d, idx) => (
        <input
          key={idx}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          maxLength={1}
          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
          aria-label={`OTP digit ${idx + 1}`}
          value={d}
          onChange={(e) => setDigit(idx, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !d && idx > 0) {
              refs.current[idx - 1]?.focus();
            }
          }}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
            if (pasted) {
              e.preventDefault();
              onChange(pasted);
              refs.current[Math.min(pasted.length, 5)]?.focus();
            }
          }}
          className={`h-[52px] text-center rounded-xl text-[16px] font-semibold text-[#161616] tabular-nums focus:outline-none focus:ring-0 transition-colors ${
            hasError
              ? 'border-2 border-[#DC2626] bg-white'
              : d || idx === 0
                ? 'border-2 border-[#008749] bg-white'
                : 'border border-[#E8E8E8] bg-[#F7F8FA] focus:bg-white focus:border-[#008749]'
          }`}
        />
      ))}
    </div>
  );
}
