'use client';

import React, { useEffect, useState } from 'react';
import { Home, LocateFixed, MapPin, Briefcase, X } from 'lucide-react';
import { useStore } from '@/providers/StoreProvider';
import toast from 'react-hot-toast';

const DEFAULT_LOCATIONS = [
  { tag: 'Home • Adyar', address: '24 Gandhi Nagar, Adyar, Chennai 600020', icon: Home },
  { tag: 'Work • T. Nagar', address: '12 Usman Road, T. Nagar, Chennai 600017', icon: Briefcase },
  { tag: 'Other • Velachery', address: '88 100 Feet Road, Velachery, Chennai 600042', icon: MapPin },
];

export function LocationSelector({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user, setSelectedLocation } = useStore();
  const [custom, setCustom] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const choose = (label: string) => {
    setSelectedLocation({ label });
    onClose();
    toast.success('Delivery location updated');
  };

  const savedAddresses = user?.addresses ?? [];

  return (
    <div
      className="fixed inset-0 z-50 bg-[#161616]/40 flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Select Delivery Location"
    >
      <div
        className="w-full max-w-md bg-white rounded-[16px] border border-[#E8E8E8] p-5 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-semibold text-[#161616]">Select Delivery Location</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-[#F7F8FA] flex items-center justify-center cursor-pointer"
            aria-label="Close location modal"
          >
            <X size={18} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => choose('24 Gandhi Nagar, Adyar, Chennai 600020')}
          className="w-full flex items-center gap-2.5 p-3 rounded-[10px] bg-[#EFFAF3] text-[#006B39] font-semibold text-[14px] hover:bg-[#E2F5EA] transition-colors cursor-pointer"
        >
          <LocateFixed size={18} />
          <span>Use Current Location (Adyar)</span>
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (custom.trim()) choose(custom.trim());
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="Enter area or pincode..."
            className="flex-1 px-3 py-2 text-[14px] bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:bg-white focus:outline-none focus:border-[#008749]"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-[10px] bg-[#008749] text-white text-[13px] font-semibold hover:bg-[#006B39] cursor-pointer"
          >
            Set
          </button>
        </form>

        <div className="flex flex-col gap-2">
          <p className="text-[12px] text-[#737373]">
            {savedAddresses.length ? 'Your Saved Addresses' : 'Popular Delivery Areas'}
          </p>
          {savedAddresses.length > 0
            ? savedAddresses.map((addr) => (
                <button
                  key={addr.id}
                  type="button"
                  onClick={() => choose(`${addr.street}, ${addr.city} ${addr.pincode}`)}
                  className="text-left p-3 rounded-[12px] border border-[#E8E8E8] hover:border-[#008749] flex items-start gap-2.5 cursor-pointer transition-colors"
                >
                  <MapPin size={18} className="text-[#008749] mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#161616] truncate">{addr.label}</p>
                    <p className="text-[12px] text-[#737373] truncate">
                      {addr.street}, {addr.city} {addr.pincode}
                    </p>
                  </div>
                </button>
              ))
            : DEFAULT_LOCATIONS.map((loc) => {
                const Icon = loc.icon;
                return (
                  <button
                    key={loc.tag}
                    type="button"
                    onClick={() => choose(loc.address)}
                    className="text-left p-3 rounded-[12px] border border-[#E8E8E8] hover:border-[#008749] flex items-start gap-2.5 cursor-pointer transition-colors"
                  >
                    <Icon size={18} className="text-[#008749] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#161616]">{loc.tag}</p>
                      <p className="text-[12px] text-[#737373] truncate">{loc.address}</p>
                    </div>
                  </button>
                );
              })}
        </div>
      </div>
    </div>
  );
}
