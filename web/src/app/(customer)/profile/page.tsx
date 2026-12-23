'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { customerApi } from '@/lib/api';
import { useStore } from '@/providers/StoreProvider';
import type { AccountDeletionRequestDto, CustomerPreferencesDto } from '@/shared/types';
import { LogoutConfirmModal } from '@/components/account/LogoutConfirmModal';
import { AccountSecuritySection } from '@/components/account/AccountSecuritySection';
import { useRouter } from 'next/navigation';

const DEFAULT_PREFS: CustomerPreferencesDto = {
  orderUpdates: true,
  smsEnabled: true,
  whatsappEnabled: true,
  promoOffers: true,
  priceDrops: true,
  wishlistOffers: true,
  emailEnabled: true,
};

export default function ProfilePage() {
  const router = useRouter();
  const { user, refreshUser, logout } = useStore();

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [prefs, setPrefs] = useState<CustomerPreferencesDto>(DEFAULT_PREFS);
  const [savingPrefKey, setSavingPrefKey] = useState<string | null>(null);

  const [deletionRequests, setDeletionRequests] = useState<AccountDeletionRequestDto[]>([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [submittingDelete, setSubmittingDelete] = useState(false);

  const [showLogout, setShowLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email ?? '');
    }
  }, [user]);

  useEffect(() => {
    customerApi
      .get<{ success: true; preferences: CustomerPreferencesDto }>('/account/preferences')
      .then((res) => setPrefs(res.preferences))
      .catch(() => {});
    customerApi
      .get<{ success: true; requests: AccountDeletionRequestDto[] }>('/account/delete-request')
      .then((res) => setDeletionRequests(res.requests ?? []))
      .catch(() => {});
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSavingProfile(true);
    try {
      await customerApi.put('/auth/profile', { name: name.trim() });
      await refreshUser();
      setEditing(false);
      toast.success('Profile updated');
    } catch (err) {
      toast.error((err as Error).message || 'Could not update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const togglePref = async (key: keyof Omit<CustomerPreferencesDto, 'updatedAt'>) => {
    const nextVal = !prefs[key];
    setPrefs((prev) => ({ ...prev, [key]: nextVal }));
    setSavingPrefKey(key);
    try {
      const res = await customerApi.patch<{ success: true; preferences: CustomerPreferencesDto }>(
        '/account/preferences',
        { [key]: nextVal },
      );
      setPrefs(res.preferences);
      toast.success('Preferences saved');
    } catch (err) {
      setPrefs((prev) => ({ ...prev, [key]: !nextVal }));
      toast.error((err as Error).message || 'Failed to save preference');
    } finally {
      setSavingPrefKey(null);
    }
  };

  const handleDeletionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    if (confirmText.trim() !== 'DELETE') {
      setDeleteError('Please type DELETE to confirm your request.');
      return;
    }
    setSubmittingDelete(true);
    try {
      const res = await customerApi.post<{ success: true; request: AccountDeletionRequestDto }>(
        '/account/delete-request',
        { reason: deleteReason.trim() || undefined, confirmText: 'DELETE' },
      );
      setDeletionRequests((prev) => [res.request, ...prev]);
      setShowDeleteModal(false);
      setDeleteReason('');
      setConfirmText('');
      toast.success('Account deletion request submitted for admin review');
    } catch (err) {
      setDeleteError((err as Error).message || 'Unable to submit deletion request');
    } finally {
      setSubmittingDelete(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setShowLogout(false);
      router.push('/');
    } finally {
      setLoggingOut(false);
    }
  };

  if (!user) {
    return (
      <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-8 text-sm text-[#737373]">
        Loading profile…
      </div>
    );
  }

  const latestDeletion = deletionRequests[0] ?? null;

  return (
    <div className="flex flex-col gap-5">
      {/* Profile Summary Card */}
      <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {user.avatar ? (
            <img
              src={user.avatar}
              alt={user.name}
              className="w-16 h-16 rounded-full object-cover border border-[#E8E8E8]"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-[#FFD600] text-[#161616] font-extrabold text-2xl flex items-center justify-center border border-[#E8E8E8] shrink-0">
              {user.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616] truncate">
              {user.name}
            </h1>
            <p className="text-[14px] text-[#737373] tabular-nums break-all">
              {user.phone} • {user.email}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="px-4 py-2 border border-[#008749] text-[#006B39] rounded-[10px] text-[14px] font-semibold hover:bg-[#EFFAF3] cursor-pointer transition-colors"
          >
            {editing ? 'Cancel' : 'Edit Profile'}
          </button>
          <button
            type="button"
            onClick={() => setShowLogout(true)}
            className="lg:hidden px-4 py-2 border border-[#E8E8E8] text-[#DC2626] rounded-[10px] text-[14px] font-semibold hover:bg-[#FEF2F2] cursor-pointer"
          >
            Logout
          </button>
        </div>
      </div>

      {/* Edit Profile Form */}
      {editing && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-[#E8E8E8] rounded-[12px] p-6 flex flex-col gap-4"
        >
          <h2 className="text-[16px] font-semibold text-[#161616]">Update Profile Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-[14px] font-semibold text-[#161616]">Full Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="px-3.5 py-2.5 border border-[#E8E8E8] rounded-[10px] text-[14px] focus:outline-none focus:border-[#008749]"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[14px] font-semibold text-[#161616]">Email Address</span>
              <input
                type="email"
                disabled
                value={email}
                className="px-3.5 py-2.5 border border-[#E8E8E8] rounded-[10px] text-[14px] bg-[#F7F8FA] text-[#737373]"
              />
            </label>
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-[14px] font-semibold text-[#161616]">Registered Mobile Number</span>
              <input
                type="tel"
                disabled
                value={user.phone ?? ''}
                className="px-3.5 py-2.5 border border-[#E8E8E8] rounded-[10px] text-[14px] bg-[#F7F8FA] text-[#737373] tabular-nums"
              />
              <span className="text-[12px] text-[#737373] flex items-center gap-1.5 mt-0.5">
                <Info size={13} className="shrink-0" />
                Changing your registered email or mobile number requires verification through support.
              </span>
            </label>
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="self-start px-5 py-2.5 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] text-[14px] font-semibold cursor-pointer disabled:opacity-60"
          >
            {savingProfile ? 'Saving…' : 'Save Changes'}
          </button>
        </form>
      )}

      {/* Notification & Communication Preferences */}
      <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-6 flex flex-col">
        <h2 className="text-[16px] font-semibold text-[#161616] mb-3">
          Notification &amp; Communication Preferences
        </h2>

        {(
          [
            {
              key: 'orderUpdates',
              title: 'Order & Delivery Updates',
              desc: 'Essential status updates from order confirmation to delivery',
            },
            {
              key: 'smsEnabled',
              title: 'SMS Notifications',
              desc: 'Receive order alerts and delivery OTP updates by SMS',
            },
            {
              key: 'whatsappEnabled',
              title: 'WhatsApp Notifications',
              desc: 'Dispatch alerts and receipts on WhatsApp (when enabled by store)',
            },
            {
              key: 'emailEnabled',
              title: 'Email Notifications',
              desc: 'Invoices, order confirmations, and account updates',
            },
            {
              key: 'promoOffers',
              title: 'Promotional Offers',
              desc: 'Flash deals, weekend coupons, and seasonal discounts',
            },
            {
              key: 'priceDrops',
              title: 'Price Drop Alerts',
              desc: 'Notify me when frequently ordered groceries drop in price',
            },
            {
              key: 'wishlistOffers',
              title: 'Wishlist Offers',
              desc: 'Special deals on products saved in your wishlist',
            },
          ] as const
        ).map((item, idx, arr) => (
          <label
            key={item.key}
            className={`flex items-center justify-between gap-4 py-3.5 cursor-pointer ${
              idx < arr.length - 1 ? 'border-b border-[#E8E8E8]' : ''
            }`}
          >
            <div>
              <p className="text-[14px] font-semibold text-[#161616]">{item.title}</p>
              <p className="text-[12px] text-[#737373] mt-0.5">{item.desc}</p>
            </div>
            <input
              type="checkbox"
              checked={prefs[item.key]}
              disabled={savingPrefKey === item.key}
              onChange={() => void togglePref(item.key)}
              className="w-5 h-5 rounded border-[#E8E8E8] text-[#008749] focus:ring-[#008749] cursor-pointer shrink-0"
            />
          </label>
        ))}
      </div>

      {/* Account Security (Phone/Email verification, Set/Change Password, Sessions) */}
      <AccountSecuritySection />

      {/* Account Deletion */}
      <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[16px] font-semibold text-[#161616]">Account Deletion</h2>
          <p className="text-[12px] text-[#737373] mt-0.5 max-w-xl">
            Request deletion of your Swipto account. Active orders and pending refunds must be
            completed first. Essential financial records are retained per legal requirements.
          </p>
          {latestDeletion && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFFAF3] text-[#006B39] text-[12px] font-semibold">
              <CheckCircle2 size={14} />
              Latest request status: {latestDeletion.status}
              {latestDeletion.adminNote ? ` — ${latestDeletion.adminNote}` : ''}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setDeleteError(null);
            setShowDeleteModal(true);
          }}
          disabled={latestDeletion?.status === 'PENDING'}
          className="px-4 py-2 border border-[#DC2626] text-[#DC2626] rounded-[10px] text-[14px] font-semibold hover:bg-[#DC2626] hover:text-white transition-colors shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {latestDeletion?.status === 'PENDING' ? 'Request Pending' : 'Delete Account'}
        </button>
      </div>

      {/* Delete Account Modal */}
      {showDeleteModal && (
        <div
          className="fixed inset-0 z-50 bg-[#161616]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Request account deletion"
          onClick={() => setShowDeleteModal(false)}
        >
          <form
            onSubmit={handleDeletionSubmit}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#E8E8E8] rounded-[16px] p-6 max-w-md w-full flex flex-col gap-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 text-[#DC2626]">
                <AlertTriangle size={20} />
                <h2 className="text-[16px] font-semibold text-[#161616]">Request Account Deletion</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="text-[#737373] hover:text-[#161616] cursor-pointer"
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-[14px] text-[#525252]">
              We will verify that you have no active orders or pending refunds, then submit your
              deletion request for processing. Order invoices and financial records are anonymized
              or retained as required by law.
            </p>
            {deleteError && (
              <div className="p-3 rounded-[10px] bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-[13px] font-medium">
                {deleteError}
              </div>
            )}
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-semibold text-[#161616]">Reason (optional)</span>
              <textarea
                rows={2}
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="Tell us why you are leaving…"
                className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px] focus:outline-none focus:border-[#008749]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] font-semibold text-[#161616]">
                Type <span className="text-[#DC2626]">DELETE</span> to confirm
              </span>
              <input
                type="text"
                required
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="DELETE"
                className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px] focus:outline-none focus:border-[#DC2626]"
              />
            </label>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="py-2.5 border border-[#E8E8E8] rounded-[10px] text-[14px] font-semibold text-[#161616] hover:bg-[#F7F8FA] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingDelete}
                className="py-2.5 bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-[10px] text-[14px] font-semibold cursor-pointer disabled:opacity-60"
              >
                {submittingDelete ? 'Submitting…' : 'Submit Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      <LogoutConfirmModal
        open={showLogout}
        onClose={() => setShowLogout(false)}
        onConfirm={() => void handleLogout()}
        loading={loggingOut}
      />
    </div>
  );
}
