'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  LocateFixed,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type { CustomerAddressDto, UserDto } from '@/shared/types';
import { customerApi } from '@/lib/api';
import { watchBestPosition } from '@/lib/geolocation';

export function formatFullAddress(addr: Partial<CustomerAddressDto>): string {
  const parts = [
    addr.houseNo,
    addr.buildingName,
    addr.street,
    addr.area,
    addr.landmark ? `Near ${addr.landmark}` : null,
    addr.city,
    addr.state,
  ]
    .map((p) => (p ?? '').trim())
    .filter(Boolean);
  const base = parts.join(', ');
  return addr.pincode ? `${base} - ${addr.pincode}` : base;
}

interface AddressFormState {
  label: 'Home' | 'Work' | 'Other';
  recipientName: string;
  phone: string;
  houseNo: string;
  buildingName: string;
  street: string;
  area: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  lat: string;
  lng: string;
  isDefault: boolean;
}

const EMPTY_FORM: AddressFormState = {
  label: 'Home',
  recipientName: '',
  phone: '',
  houseNo: '',
  buildingName: '',
  street: '',
  area: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  lat: '',
  lng: '',
  isDefault: false,
};

interface AddressDrawerProps {
  open: boolean;
  onClose: () => void;
  addresses: CustomerAddressDto[];
  selectedAddressId: string;
  defaultName?: string;
  defaultPhone?: string;
  onSelect: (addressId: string) => void;
  onUpdated: (user: UserDto, newlySelectedId?: string) => void;
}

export function AddressDrawer({
  open,
  onClose,
  addresses,
  selectedAddressId,
  defaultName = '',
  defaultPhone = '',
  onSelect,
  onUpdated,
}: AddressDrawerProps) {
  const [mode, setMode] = useState<'list' | 'add' | 'edit'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AddressFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const cancelGpsRef = React.useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!open) {
      cancelGpsRef.current?.();
      cancelGpsRef.current = null;
      setLocating(false);
      setMode('list');
      setEditingId(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const startAdd = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      recipientName: defaultName,
      phone: defaultPhone,
      isDefault: addresses.length === 0,
    });
    setMode('add');
  };

  const startEdit = (addr: CustomerAddressDto) => {
    setEditingId(addr.id);
    const lbl = addr.label === 'Work' ? 'Work' : addr.label === 'Other' ? 'Other' : 'Home';
    setForm({
      label: lbl,
      recipientName: addr.recipientName ?? defaultName,
      phone: addr.phone ?? defaultPhone,
      houseNo: addr.houseNo ?? '',
      buildingName: addr.buildingName ?? '',
      street: addr.street ?? '',
      area: addr.area ?? '',
      landmark: addr.landmark ?? '',
      city: addr.city ?? '',
      state: addr.state ?? 'Tamil Nadu',
      pincode: addr.pincode ?? '',
      lat: addr.lat !== null && addr.lat !== undefined ? String(addr.lat) : '',
      lng: addr.lng !== null && addr.lng !== undefined ? String(addr.lng) : '',
      isDefault: addr.isDefault,
    });
    setMode('edit');
  };

  const handleUseCurrentLocation = () => {
    cancelGpsRef.current?.();
    setLocating(true);
    cancelGpsRef.current = watchBestPosition({
      targetAccuracyMeters: 18,
      timeoutMs: 20_000,
      onUpdate: (best) => {
        setForm((prev) => ({
          ...prev,
          lat: String(best.lat),
          lng: String(best.lng),
        }));
      },
      onComplete: (best) => {
        cancelGpsRef.current = null;
        setForm((prev) => ({
          ...prev,
          lat: String(best.lat),
          lng: String(best.lng),
        }));
        setLocating(false);
        toast.success(
          `Location captured (±${best.accuracy}m — ${best.tierLabel}). Verify your street and PIN code.`,
        );
      },
      onError: (err) => {
        cancelGpsRef.current = null;
        setLocating(false);
        toast.error(err.message);
      },
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(form.pincode.trim())) {
      toast.error('Please enter a valid 6-digit PIN code');
      return;
    }
    const parsedLat = form.lat.trim() ? Number(form.lat) : null;
    const parsedLng = form.lng.trim() ? Number(form.lng) : null;
    if (
      (parsedLat !== null && (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90)) ||
      (parsedLng !== null && (!Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180))
    ) {
      toast.error('Please enter valid latitude (-90 to 90) and longitude (-180 to 180)');
      return;
    }

    setSaving(true);
    const payload = {
      label: form.label,
      recipientName: form.recipientName.trim() || null,
      phone: form.phone.trim() || null,
      houseNo: form.houseNo.trim() || null,
      buildingName: form.buildingName.trim() || null,
      street: form.street.trim(),
      area: form.area.trim() || null,
      landmark: form.landmark.trim() || null,
      city: form.city.trim(),
      state: form.state.trim() || null,
      pincode: form.pincode.trim(),
      lat: parsedLat,
      lng: parsedLng,
      isDefault: form.isDefault,
    };

    try {
      if (mode === 'edit' && editingId) {
        const res = await customerApi.patch<{ success: true; user: UserDto }>(
          `/auth/address/${editingId}`,
          payload,
        );
        onUpdated(res.user, editingId);
        toast.success('Address updated');
      } else {
        const prevIds = new Set(addresses.map((a) => a.id));
        const res = await customerApi.post<{ success: true; user: UserDto }>(
          '/auth/address',
          payload,
        );
        const created =
          res.user.addresses?.find((a) => !prevIds.has(a.id)) ?? res.user.addresses?.[0];
        onUpdated(res.user, created?.id);
        toast.success('Address saved');
      }
      setMode('list');
      setEditingId(null);
      onClose();
    } catch (err) {
      toast.error((err as Error).message || 'Could not save address');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await customerApi.delete<{ success: true; user: UserDto }>(
        `/auth/address/${id}`,
      );
      const nextId =
        selectedAddressId === id ? res.user.addresses?.[0]?.id : selectedAddressId;
      onUpdated(res.user, nextId);
      toast.success('Address removed');
    } catch (err) {
      toast.error((err as Error).message || 'Failed to delete address');
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      const res = await customerApi.patch<{ success: true; user: UserDto }>(
        `/auth/address/${id}/default`,
        {},
      );
      onUpdated(res.user, id);
      toast.success('Default address updated');
    } catch (err) {
      toast.error((err as Error).message || 'Failed to update default address');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#161616]/40 flex justify-end"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Select Delivery Address"
    >
      <div
        className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#E8E8E8] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="sticky top-0 bg-white z-10 flex items-center justify-between border-b border-[#E8E8E8] px-5 py-4">
          <h2 className="text-[16px] font-semibold text-[#161616]">
            {mode === 'add'
              ? 'Add New Address'
              : mode === 'edit'
                ? 'Edit Address'
                : 'Select Delivery Address'}
          </h2>
          <button
            type="button"
            onClick={() => (mode === 'list' ? onClose() : setMode('list'))}
            aria-label={mode === 'list' ? 'Close drawer' : 'Back to address list'}
            className="w-8 h-8 rounded-full hover:bg-[#F7F8FA] flex items-center justify-center text-[#525252] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 flex-1 flex flex-col gap-3">
          {mode === 'list' ? (
            <>
              <button
                type="button"
                onClick={startAdd}
                className="w-full py-2.5 px-4 rounded-[10px] border border-dashed border-[#008749] bg-[#EFFAF3]/60 hover:bg-[#EFFAF3] text-[#006B39] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Plus size={16} />
                Add New Address
              </button>

              {addresses.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#737373]">
                  <MapPin size={28} className="mx-auto mb-2 text-[#008749]/60" />
                  <p className="font-semibold text-[#161616]">No saved addresses yet</p>
                  <p className="text-xs mt-1">Add a delivery address to continue checkout.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-3 mt-1">
                  {addresses.map((addr) => {
                    const active = addr.id === selectedAddressId;
                    return (
                      <div
                        key={addr.id}
                        className={`rounded-[12px] border p-3.5 transition-colors ${
                          active
                            ? 'border-[#008749] bg-[#EFFAF3]'
                            : 'border-[#E8E8E8] bg-white hover:border-[#008749]/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelect(addr.id);
                            onClose();
                          }}
                          className="w-full text-left cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-[6px] text-[11px] font-bold uppercase ${
                                  active
                                    ? 'bg-[#008749] text-white'
                                    : 'bg-[#F7F8FA] text-[#525252]'
                                }`}
                              >
                                {addr.label}
                              </span>
                              {addr.isDefault && (
                                <span className="text-[11px] font-semibold text-[#006B39]">
                                  Default
                                </span>
                              )}
                            </div>
                            {active && (
                              <CheckCircle2
                                size={18}
                                className="text-[#008749] shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <p className="text-[14px] font-semibold text-[#161616] mt-1.5">
                            {addr.recipientName || defaultName || 'Recipient'}
                            {addr.phone || defaultPhone
                              ? ` • ${addr.phone || defaultPhone}`
                              : ''}
                          </p>
                          <p className="text-[12px] text-[#525252] mt-0.5 leading-relaxed">
                            {formatFullAddress(addr)}
                          </p>
                        </button>

                        <div className="flex items-center gap-3 mt-2.5 pt-2.5 border-t border-[#E8E8E8]/80 text-[12px] font-semibold">
                          <button
                            type="button"
                            onClick={() => startEdit(addr)}
                            className="text-[#006B39] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil size={12} />
                            Edit
                          </button>
                          {!addr.isDefault && (
                            <button
                              type="button"
                              onClick={() => void handleSetDefault(addr.id)}
                              className="text-[#525252] hover:text-[#006B39] hover:underline cursor-pointer"
                            >
                              Set Default
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDelete(addr.id)}
                            className="ml-auto text-[#DC2626] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 size={12} />
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <Link
                href="/account/addresses"
                className="mt-auto py-2.5 border border-[#008749] text-[#006B39] rounded-[10px] text-sm font-semibold text-center hover:bg-[#EFFAF3] transition-colors"
              >
                Manage All Addresses
              </Link>
            </>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              {/* Geolocation trigger (explicit user click only) */}
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={locating}
                className="w-full py-2.5 px-3 rounded-[10px] bg-[#EFFAF3] border border-[#008749]/40 text-[#006B39] text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#DFF3E7] cursor-pointer disabled:opacity-60"
              >
                <LocateFixed size={15} />
                {locating ? 'Detecting location…' : 'Use Current Location'}
              </button>

              {/* Address type chips */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#737373] mb-1.5">
                  Address Type
                </label>
                <div className="flex gap-2">
                  {(['Home', 'Work', 'Other'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, label: t }))}
                      className={`flex-1 py-2 rounded-[10px] text-xs font-semibold border cursor-pointer transition-colors ${
                        form.label === t
                          ? 'border-[#008749] bg-[#EFFAF3] text-[#006B39]'
                          : 'border-[#E8E8E8] bg-white text-[#525252]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Full Name *"
                  value={form.recipientName}
                  onChange={(e) => setForm({ ...form, recipientName: e.target.value })}
                  className="px-3 py-2 text-sm bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:outline-none focus:border-[#008749]"
                />
                <input
                  type="tel"
                  required
                  placeholder="Mobile Number *"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="px-3 py-2 text-sm bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:outline-none focus:border-[#008749]"
                />
                <input
                  type="text"
                  placeholder="House / Flat No."
                  value={form.houseNo}
                  onChange={(e) => setForm({ ...form, houseNo: e.target.value })}
                  className="px-3 py-2 text-sm bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:outline-none focus:border-[#008749]"
                />
                <input
                  type="text"
                  placeholder="Apartment / Building"
                  value={form.buildingName}
                  onChange={(e) => setForm({ ...form, buildingName: e.target.value })}
                  className="px-3 py-2 text-sm bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:outline-none focus:border-[#008749]"
                />
                <input
                  type="text"
                  required
                  placeholder="Street Name *"
                  value={form.street}
                  onChange={(e) => setForm({ ...form, street: e.target.value })}
                  className="sm:col-span-2 px-3 py-2 text-sm bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:outline-none focus:border-[#008749]"
                />
                <input
                  type="text"
                  placeholder="Area / Locality"
                  value={form.area}
                  onChange={(e) => setForm({ ...form, area: e.target.value })}
                  className="px-3 py-2 text-sm bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:outline-none focus:border-[#008749]"
                />
                <input
                  type="text"
                  placeholder="Nearby Landmark"
                  value={form.landmark}
                  onChange={(e) => setForm({ ...form, landmark: e.target.value })}
                  className="px-3 py-2 text-sm bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:outline-none focus:border-[#008749]"
                />
                <input
                  type="text"
                  required
                  placeholder="City *"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="px-3 py-2 text-sm bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:outline-none focus:border-[#008749]"
                />
                <input
                  type="text"
                  placeholder="State"
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  className="px-3 py-2 text-sm bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:outline-none focus:border-[#008749]"
                />
                <input
                  type="text"
                  required
                  maxLength={6}
                  pattern="\d{6}"
                  placeholder="6-digit PIN Code *"
                  value={form.pincode}
                  onChange={(e) =>
                    setForm({ ...form, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })
                  }
                  className="sm:col-span-2 px-3 py-2 text-sm bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:outline-none focus:border-[#008749]"
                />
                <input
                  type="text"
                  placeholder="Latitude (optional)"
                  value={form.lat}
                  onChange={(e) => setForm({ ...form, lat: e.target.value })}
                  className="px-3 py-2 text-xs bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:outline-none focus:border-[#008749] tabular-nums"
                />
                <input
                  type="text"
                  placeholder="Longitude (optional)"
                  value={form.lng}
                  onChange={(e) => setForm({ ...form, lng: e.target.value })}
                  className="px-3 py-2 text-xs bg-[#F7F8FA] border border-[#E8E8E8] rounded-[10px] focus:outline-none focus:border-[#008749] tabular-nums"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#525252] mt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isDefault}
                  onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
                  className="rounded border-[#E8E8E8] text-[#008749] focus:ring-[#008749]"
                />
                Save as default delivery address
              </label>

              <div className="flex gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setMode('list')}
                  className="px-4 py-2.5 rounded-[10px] border border-[#E8E8E8] text-sm font-semibold text-[#525252] hover:bg-[#F7F8FA] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 rounded-[10px] bg-[#008749] hover:bg-[#006B39] text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving…' : 'Save and Continue'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
