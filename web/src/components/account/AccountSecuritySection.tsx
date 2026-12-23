'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, LogOut, Mail, Monitor, ShieldCheck, Smartphone } from 'lucide-react';
import toast from 'react-hot-toast';
import { customerApi } from '@/lib/api';
import { useStore } from '@/providers/StoreProvider';
import type { AuthSessionDto } from '@/shared/types';

export function AccountSecuritySection() {
  const { user, refreshUser, logout } = useStore();

  const [sessions, setSessions] = useState<AuthSessionDto[]>([]);
  const [phoneVal, setPhoneVal] = useState('');
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneCode, setPhoneCode] = useState('');
  const [emailVal, setEmailVal] = useState('');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailCode, setEmailCode] = useState('');

  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    try {
      const res = await customerApi.get<{ success: true; sessions: AuthSessionDto[] }>(
        '/auth/sessions',
      );
      setSessions(res.sessions ?? []);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  if (!user) return null;

  const requestVerify = async (kind: 'email' | 'phone') => {
    const value = kind === 'email' ? emailVal.trim() : phoneVal.trim();
    if (!value) return;
    setBusy(`req-${kind}`);
    try {
      await customerApi.post(kind === 'email' ? '/auth/verify-email' : '/auth/verify-phone', {
        step: 'request',
        value,
      });
      if (kind === 'email') setEmailOtpSent(true);
      else setPhoneOtpSent(true);
      toast.success(`Verification code sent to your ${kind}`);
    } catch (err) {
      toast.error((err as Error).message || 'Could not send OTP');
    } finally {
      setBusy(null);
    }
  };

  const confirmVerify = async (kind: 'email' | 'phone') => {
    const value = kind === 'email' ? emailVal.trim() : phoneVal.trim();
    const code = kind === 'email' ? emailCode.trim() : phoneCode.trim();
    setBusy(`conf-${kind}`);
    try {
      await customerApi.post(kind === 'email' ? '/auth/verify-email' : '/auth/verify-phone', {
        step: 'confirm',
        value,
        code,
      });
      await refreshUser();
      if (kind === 'email') {
        setEmailOtpSent(false);
        setEmailCode('');
        setEmailVal('');
      } else {
        setPhoneOtpSent(false);
        setPhoneCode('');
        setPhoneVal('');
      }
      toast.success(`${kind === 'email' ? 'Email' : 'Mobile number'} verified and linked!`);
    } catch (err) {
      toast.error((err as Error).message || 'Verification failed');
    } finally {
      setBusy(null);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    setBusy('pwd');
    try {
      if (user.hasPassword) {
        await customerApi.post('/auth/change-password', {
          currentPassword: curPwd,
          newPassword: newPwd,
        });
        toast.success('Password changed. Please log in again.');
        setCurPwd('');
        setNewPwd('');
        await logout();
      } else {
        await customerApi.post('/auth/set-password', { newPassword: newPwd });
        await refreshUser();
        setNewPwd('');
        toast.success('Password set successfully!');
      }
    } catch (err) {
      toast.error((err as Error).message || 'Password update failed');
    } finally {
      setBusy(null);
    }
  };

  const handleLogoutAll = async () => {
    setBusy('logout-all');
    try {
      await customerApi.post('/auth/logout-all', {});
      toast.success('Signed out from all devices');
      await logout();
    } catch (err) {
      toast.error((err as Error).message || 'Failed to revoke sessions');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-6 flex flex-col gap-5">
      <div className="flex items-center gap-2">
        <ShieldCheck size={19} className="text-[#006B39]" />
        <h2 className="text-[16px] font-semibold text-[#161616]">Account Security</h2>
      </div>

      {/* Mobile verification */}
      <div className="p-4 rounded-[12px] bg-[#F7F8FA] border border-[#E8E8E8] flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#161616]">
            <Smartphone size={16} className="text-[#006B39]" />
            <span>Mobile: {user.phone || 'Not added'}</span>
          </div>
          {user.phoneVerifiedAt ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFFAF3] text-[#006B39] text-[11px] font-bold">
              <CheckCircle2 size={12} /> Verified
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-[#FFF3E6] text-[#FF6B00] text-[11px] font-bold">
              Unverified
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="tel"
            maxLength={10}
            placeholder="Enter 10-digit mobile to add/verify"
            value={phoneVal}
            onChange={(e) => setPhoneVal(e.target.value.replace(/\D/g, '').slice(0, 10))}
            className="flex-1 min-w-[200px] px-3 py-2 bg-white border border-[#E8E8E8] rounded-[10px] text-[13px] tabular-nums"
          />
          <button
            type="button"
            disabled={busy === 'req-phone' || phoneVal.length < 10}
            onClick={() => void requestVerify('phone')}
            className="px-4 py-2 bg-[#008749] text-white rounded-[10px] text-[13px] font-semibold cursor-pointer disabled:opacity-50"
          >
            {busy === 'req-phone' ? 'Sending…' : 'Send OTP'}
          </button>
        </div>
        {phoneOtpSent && (
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              maxLength={6}
              placeholder="6-digit OTP"
              value={phoneCode}
              onChange={(e) => setPhoneCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-36 px-3 py-2 bg-white border border-[#008749] rounded-[10px] text-[13px] tabular-nums"
            />
            <button
              type="button"
              disabled={busy === 'conf-phone' || phoneCode.length < 6}
              onClick={() => void confirmVerify('phone')}
              className="px-4 py-2 bg-[#006B39] text-white rounded-[10px] text-[13px] font-semibold cursor-pointer disabled:opacity-50"
            >
              Confirm Mobile
            </button>
          </div>
        )}
      </div>

      {/* Email verification */}
      <div className="p-4 rounded-[12px] bg-[#F7F8FA] border border-[#E8E8E8] flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#161616]">
            <Mail size={16} className="text-[#006B39]" />
            <span className="break-all">Email: {user.email || 'Not added'}</span>
          </div>
          {user.emailVerifiedAt ? (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EFFAF3] text-[#006B39] text-[11px] font-bold">
              <CheckCircle2 size={12} /> Verified
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-[#FFF3E6] text-[#FF6B00] text-[11px] font-bold">
              Unverified
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="email"
            placeholder="Enter email address to add/verify"
            value={emailVal}
            onChange={(e) => setEmailVal(e.target.value)}
            className="flex-1 min-w-[200px] px-3 py-2 bg-white border border-[#E8E8E8] rounded-[10px] text-[13px]"
          />
          <button
            type="button"
            disabled={busy === 'req-email' || !emailVal.includes('@')}
            onClick={() => void requestVerify('email')}
            className="px-4 py-2 bg-[#008749] text-white rounded-[10px] text-[13px] font-semibold cursor-pointer disabled:opacity-50"
          >
            {busy === 'req-email' ? 'Sending…' : 'Send OTP'}
          </button>
        </div>
        {emailOtpSent && (
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              maxLength={6}
              placeholder="6-digit OTP"
              value={emailCode}
              onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-36 px-3 py-2 bg-white border border-[#008749] rounded-[10px] text-[13px] tabular-nums"
            />
            <button
              type="button"
              disabled={busy === 'conf-email' || emailCode.length < 6}
              onClick={() => void confirmVerify('email')}
              className="px-4 py-2 bg-[#006B39] text-white rounded-[10px] text-[13px] font-semibold cursor-pointer disabled:opacity-50"
            >
              Confirm Email
            </button>
          </div>
        )}
      </div>

      {/* Set / Change Password */}
      <form
        onSubmit={handlePasswordSubmit}
        className="p-4 rounded-[12px] bg-[#F7F8FA] border border-[#E8E8E8] flex flex-col gap-2.5"
      >
        <div className="flex items-center gap-2 text-[14px] font-semibold text-[#161616]">
          <KeyRound size={16} className="text-[#006B39]" />
          <span>{user.hasPassword ? 'Change Password' : 'Set a Password for Faster Login'}</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {user.hasPassword && (
            <input
              type="password"
              required
              placeholder="Current password"
              value={curPwd}
              onChange={(e) => setCurPwd(e.target.value)}
              className="px-3 py-2 bg-white border border-[#E8E8E8] rounded-[10px] text-[13px]"
            />
          )}
          <input
            type="password"
            required
            placeholder="New password (8+ chars, letter & number)"
            value={newPwd}
            onChange={(e) => setNewPwd(e.target.value)}
            className={`px-3 py-2 bg-white border border-[#E8E8E8] rounded-[10px] text-[13px] ${
              user.hasPassword ? '' : 'sm:col-span-2'
            }`}
          />
        </div>
        <button
          type="submit"
          disabled={busy === 'pwd'}
          className="self-start px-4 py-2 bg-[#008749] text-white rounded-[10px] text-[13px] font-semibold cursor-pointer disabled:opacity-50"
        >
          {busy === 'pwd' ? 'Saving…' : user.hasPassword ? 'Update Password' : 'Set Password'}
        </button>
      </form>

      {/* Active Sessions */}
      <div className="p-4 rounded-[12px] bg-[#F7F8FA] border border-[#E8E8E8] flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#161616]">
            <Monitor size={16} className="text-[#006B39]" />
            <span>Active Sessions ({sessions.length})</span>
          </div>
          <button
            type="button"
            disabled={busy === 'logout-all'}
            onClick={() => void handleLogoutAll()}
            className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#DC2626] hover:underline cursor-pointer"
          >
            <LogOut size={13} /> Logout from All Devices
          </button>
        </div>
        {sessions.slice(0, 5).map((s) => (
          <div
            key={s.id}
            className="flex flex-wrap items-center justify-between gap-2 text-[12px] bg-white px-3 py-2 rounded-[8px] border border-[#E8E8E8]"
          >
            <span className="text-[#525252] truncate max-w-xs">
              {s.userAgent || 'Browser session'}
              {s.isCurrent ? ' (Current)' : ''}
            </span>
            <span className="text-[#737373] tabular-nums">
              {new Date(s.createdAt).toLocaleDateString('en-IN')}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
