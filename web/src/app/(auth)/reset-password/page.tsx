'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthShell } from '@/components/auth/AuthShell';
import { PasswordInput, PasswordStrengthMeter } from '@/components/auth/AuthInputs';
import { customerApi } from '@/lib/api';
import { readAuthFlow, writeAuthFlow } from '@/lib/auth-flow';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const flow = readAuthFlow();
    if (!flow?.resetToken) {
      toast.error('Please verify your reset code first.');
      router.replace('/forgot-password');
      return;
    }
    setResetToken(flow.resetToken);
  }, [router]);

  const hasLen = newPassword.length >= 8;
  const hasNum = /\d/.test(newPassword) && /[A-Za-z]/.test(newPassword);
  const matches = newPassword.length > 0 && newPassword === confirmPwd;
  const canSubmit = hasLen && hasNum && matches;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setError(null);
    setSaving(true);
    try {
      await customerApi.post('/auth/reset-password', { resetToken, newPassword });
      writeAuthFlow({ resetToken: undefined });
      router.push('/reset-password/success');
    } catch (err) {
      setError((err as Error).message || 'Could not reset password. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthShell
      backHref="/forgot-password/verify"
      footer={<span>Never share your Swipto password with anyone.</span>}
    >
      <div>
        <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
          Create New Password
        </h1>
        <p className="text-[14px] text-[#525252] mt-1">
          Choose a strong password to keep your Swipto account secure.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <PasswordInput
          id="new-pwd"
          label="New Password"
          value={newPassword}
          onChange={setNewPassword}
          placeholder="Enter new password"
          autoComplete="new-password"
        />

        <PasswordStrengthMeter password={newPassword} />

        <PasswordInput
          id="confirm-pwd"
          label="Confirm New Password"
          value={confirmPwd}
          onChange={setConfirmPwd}
          placeholder="Re-enter new password"
          autoComplete="new-password"
          error={
            confirmPwd.length > 0 && !matches ? 'Passwords do not match' : null
          }
        />

        {error && <p className="text-[12px] text-[#DC2626]">{error}</p>}

        <button
          type="submit"
          disabled={!canSubmit || saving}
          className="h-[52px] w-full rounded-xl bg-[#008749] hover:bg-[#006B39] disabled:bg-[#E8E8E8] disabled:text-[#525252] disabled:cursor-not-allowed text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <span>{saving ? 'Updating…' : 'Reset Password'}</span>
          <Check size={18} />
        </button>
      </form>
    </AuthShell>
  );
}
