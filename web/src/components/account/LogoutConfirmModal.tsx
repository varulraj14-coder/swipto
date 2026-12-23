'use client';

import React, { useEffect } from 'react';
import { LogOut } from 'lucide-react';

export function LogoutConfirmModal({
  open,
  onClose,
  onConfirm,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  loading?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#161616]/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm logout"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#E8E8E8] rounded-[16px] p-6 max-w-sm w-full flex flex-col gap-4 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-12 h-12 rounded-full bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mx-auto">
          <LogOut size={22} />
        </div>
        <div>
          <h2 className="text-[16px] font-semibold text-[#161616]">Logout from Swipto?</h2>
          <p className="text-[14px] text-[#737373] mt-1">
            You will need to sign in again with your mobile number or email to place orders.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 border border-[#E8E8E8] rounded-[10px] text-[14px] font-semibold text-[#161616] hover:bg-[#F7F8FA] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="py-2.5 bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-[10px] text-[14px] font-semibold cursor-pointer disabled:opacity-60"
          >
            {loading ? 'Logging out…' : 'Logout'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default LogoutConfirmModal;
