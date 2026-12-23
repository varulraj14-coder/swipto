'use client';

import React, { useEffect, useState } from 'react';
import { Mail, Save, ShieldCheck, Smartphone } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminApi } from '@/lib/api';
import type { AuthSettingsDto } from '@/shared/types';

export default function AdminAuthSettingsPage() {
  const [settings, setSettings] = useState<AuthSettingsDto | null>(null);
  const [saving, setSaving] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const [testEmail, setTestEmail] = useState('');

  useEffect(() => {
    adminApi
      .get<{ success: true; settings: AuthSettingsDto }>('/admin/auth-settings')
      .then((res) => setSettings(res.settings))
      .catch((err) => toast.error((err as Error).message || 'Failed to load auth settings'));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await adminApi.patch<{ success: true; settings: AuthSettingsDto }>(
        '/admin/auth-settings',
        settings,
      );
      setSettings(res.settings);
      toast.success('Authentication settings saved');
    } catch (err) {
      toast.error((err as Error).message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleTestSms = async () => {
    try {
      await adminApi.post('/admin/auth-settings/test-sms', { phone: testPhone });
      toast.success('Test SMS dispatched (check dev inbox if using mock provider)');
    } catch (err) {
      toast.error((err as Error).message || 'Test SMS failed');
    }
  };

  const handleTestEmail = async () => {
    try {
      await adminApi.post('/admin/auth-settings/test-email', { email: testEmail });
      toast.success('Test email dispatched (check dev inbox if using mock provider)');
    } catch (err) {
      toast.error((err as Error).message || 'Test email failed');
    }
  };

  if (!settings) {
    return (
      <div className="bg-white border border-[#E8E8E8] rounded-2xl p-8 text-sm text-[#737373]">
        Loading authentication settings…
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <section className="bg-white border border-[#E8E8E8] rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck size={19} className="text-[#008749]" />
          <h2 className="text-base font-extrabold text-[#161616]">General Authentication Settings</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          {(
            [
              ['enableMobileOtp', 'Enable Mobile OTP Login'],
              ['enableEmailOtp', 'Enable Email OTP Login'],
              ['enableMobilePassword', 'Enable Mobile Password Login'],
              ['enableEmailPassword', 'Enable Email Password Login'],
              ['enableRegistration', 'Enable Customer Registration'],
              ['allowOptionalPassword', 'Allow Passwordless Signup'],
              ['enableGuestBrowsing', 'Enable Guest Browsing'],
              ['requireVerifiedMobileCheckout', 'Require Verified Mobile Before Checkout'],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#E8E8E8] cursor-pointer"
            >
              <span className="font-semibold text-[#161616]">{label}</span>
              <input
                type="checkbox"
                checked={settings[key]}
                onChange={(e) => setSettings({ ...settings, [key]: e.target.checked })}
                className="w-5 h-5 rounded border-[#E8E8E8] text-[#008749] focus:ring-[#008749]"
              />
            </label>
          ))}
        </div>
      </section>

      <section className="bg-white border border-[#E8E8E8] rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-extrabold text-[#161616]">OTP Policy &amp; Rate Limits</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <label className="flex flex-col gap-1">
            <span className="font-semibold">Expiry (seconds)</span>
            <input
              type="number"
              min={60}
              max={900}
              value={settings.otpExpirySeconds}
              onChange={(e) =>
                setSettings({ ...settings, otpExpirySeconds: Number(e.target.value) })
              }
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold">Resend Cooldown (s)</span>
            <input
              type="number"
              min={15}
              max={180}
              value={settings.otpResendCooldownSeconds}
              onChange={(e) =>
                setSettings({ ...settings, otpResendCooldownSeconds: Number(e.target.value) })
              }
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold">Max Attempts</span>
            <input
              type="number"
              min={3}
              max={10}
              value={settings.otpMaxAttempts}
              onChange={(e) =>
                setSettings({ ...settings, otpMaxAttempts: Number(e.target.value) })
              }
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold">Rate Limit / 15m</span>
            <input
              type="number"
              min={2}
              max={20}
              value={settings.otpRateLimitPerWindow}
              onChange={(e) =>
                setSettings({ ...settings, otpRateLimitPerWindow: Number(e.target.value) })
              }
              className="px-3 py-2 border border-[#E8E8E8] rounded-xl"
            />
          </label>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E8E8E8] rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Smartphone size={18} className="text-[#008749]" />
              <h2 className="text-base font-extrabold text-[#161616]">SMS Provider</h2>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                settings.smsConfigured
                  ? 'bg-[#EFFAF3] text-[#006B39]'
                  : 'bg-[#FFF3E6] text-[#FF6B00]'
              }`}
            >
              {settings.smsProvider.toUpperCase()} {settings.smsConfigured ? '• Ready' : '• Setup Required'}
            </span>
          </div>
          <p className="text-xs text-[#737373]">
            API keys and auth tokens are managed strictly in server environment variables (`api/.env`).
          </p>
          <input
            type="text"
            placeholder="Sender ID (e.g., SWIPTO)"
            value={settings.smsSenderId || ''}
            onChange={(e) => setSettings({ ...settings, smsSenderId: e.target.value || null })}
            className="w-full px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
          />
          <input
            type="text"
            placeholder="Login Template ID"
            value={settings.smsLoginTemplateId || ''}
            onChange={(e) =>
              setSettings({ ...settings, smsLoginTemplateId: e.target.value || null })
            }
            className="w-full px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
          />
          <div className="flex gap-2 pt-2">
            <input
              type="tel"
              placeholder="10-digit test mobile"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              className="flex-1 px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
            />
            <button
              type="button"
              onClick={() => void handleTestSms()}
              className="px-4 py-2 border border-[#008749] text-[#006B39] rounded-xl text-xs font-bold cursor-pointer"
            >
              Test SMS
            </button>
          </div>
        </section>

        <section className="bg-white border border-[#E8E8E8] rounded-2xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mail size={18} className="text-[#008749]" />
              <h2 className="text-base font-extrabold text-[#161616]">Email Provider</h2>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                settings.emailConfigured
                  ? 'bg-[#EFFAF3] text-[#006B39]'
                  : 'bg-[#FFF3E6] text-[#FF6B00]'
              }`}
            >
              {settings.emailProvider.toUpperCase()} {settings.emailConfigured ? '• Ready' : '• Setup Required'}
            </span>
          </div>
          <p className="text-xs text-[#737373]">
            SMTP passwords and Resend API keys are stored strictly server-side (`api/.env`).
          </p>
          <input
            type="text"
            placeholder="Sender Name"
            value={settings.emailFromName}
            onChange={(e) => setSettings({ ...settings, emailFromName: e.target.value })}
            className="w-full px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
          />
          <input
            type="email"
            placeholder="Sender Email (no-reply@yourdomain.com)"
            value={settings.emailFromAddress || ''}
            onChange={(e) =>
              setSettings({ ...settings, emailFromAddress: e.target.value || null })
            }
            className="w-full px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
          />
          <div className="flex gap-2 pt-2">
            <input
              type="email"
              placeholder="Test email address"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              className="flex-1 px-3 py-2 border border-[#E8E8E8] rounded-xl text-sm"
            />
            <button
              type="button"
              onClick={() => void handleTestEmail()}
              className="px-4 py-2 border border-[#008749] text-[#006B39] rounded-xl text-xs font-bold cursor-pointer"
            >
              Test Email
            </button>
          </div>
        </section>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-6 py-3 bg-[#008749] hover:bg-[#006B39] text-white rounded-xl text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
      >
        <Save size={16} />
        {saving ? 'Saving…' : 'Save Authentication Settings'}
      </button>
    </form>
  );
}
