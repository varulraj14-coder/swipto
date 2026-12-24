'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { CheckCircle2, LocateFixed, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { customerApi } from '@/lib/api';
import { watchBestPosition } from '@/lib/geolocation';
import { useStore } from '@/providers/StoreProvider';
import { formatFullAddress } from '@/components/checkout/AddressDrawer';
import type { CustomerAddressDto, ServiceabilityResultDto, UserDto } from '@/shared/types';

const AddressMapPicker = dynamic(() => import('@/components/account/AddressMapPicker'), {
  ssr: false,
  loading: () => (
    <div className="h-[170px] rounded-[12px] bg-[#EFFAF3] border border-[#E8E8E8] flex items-center justify-center text-xs text-[#006B39]">
      Loading map…
    </div>
  ),
});

interface FormState {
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

const EMPTY: FormState = {
  label: 'Home',
  recipientName: '',
  phone: '',
  houseNo: '',
  buildingName: '',
  street: '',
  area: '',
  landmark: '',
  city: 'Chennai',
  state: 'Tamil Nadu',
  pincode: '',
  lat: '',
  lng: '',
  isDefault: false,
};

export default function SavedAddressesPage() {
  const { user, refreshUser } = useStore();
  const addresses = user?.addresses ?? [];

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [serviceabilityMap, setServiceabilityMap] = useState<Record<string, ServiceabilityResultDto>>({});
  const [draftSvc, setDraftSvc] = useState<ServiceabilityResultDto | null>(null);

  const checkOne = useCallback(async (pincode: string, lat?: number | null, lng?: number | null) => {
    try {
      const res = await customerApi.post<{ success: true; result: ServiceabilityResultDto }>(
        '/checkout/serviceability',
        { pincode, lat: lat ?? null, lng: lng ?? null },
      );
      return res.result;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!addresses.length) return;
    let cancelled = false;
    Promise.all(
      addresses.map(async (a) => {
        const s = await checkOne(a.pincode, a.lat, a.lng);
        return [a.id, s] as const;
      }),
    ).then((pairs) => {
      if (cancelled) return;
      const next: Record<string, ServiceabilityResultDto> = {};
      for (const [id, svc] of pairs) {
        if (svc) next[id] = svc;
      }
      setServiceabilityMap(next);
    });
    return () => {
      cancelled = true;
    };
  }, [addresses, checkOne]);

  useEffect(() => {
    if (!drawerOpen || !/^\d{6}$/.test(form.pincode.trim())) {
      setDraftSvc(null);
      return;
    }
    const lat = form.lat ? Number(form.lat) : null;
    const lng = form.lng ? Number(form.lng) : null;
    const t = setTimeout(() => {
      void checkOne(form.pincode.trim(), lat, lng).then(setDraftSvc);
    }, 300);
    return () => clearTimeout(t);
  }, [drawerOpen, form.pincode, form.lat, form.lng, checkOne]);

  const openAdd = () => {
    setEditingId(null);
    setForm({
      ...EMPTY,
      recipientName: user?.name || '',
      phone: user?.phone || '',
      isDefault: addresses.length === 0,
    });
    setDrawerOpen(true);
  };

  const openEdit = (a: CustomerAddressDto) => {
    setEditingId(a.id);
    setForm({
      label: a.label === 'Work' ? 'Work' : a.label === 'Other' ? 'Other' : 'Home',
      recipientName: a.recipientName || user?.name || '',
      phone: a.phone || user?.phone || '',
      houseNo: a.houseNo || '',
      buildingName: a.buildingName || '',
      street: a.street || '',
      area: a.area || '',
      landmark: a.landmark || '',
      city: a.city || '',
      state: a.state || 'Tamil Nadu',
      pincode: a.pincode || '',
      lat: a.lat != null ? String(a.lat) : '',
      lng: a.lng != null ? String(a.lng) : '',
      isDefault: a.isDefault,
    });
    setDrawerOpen(true);
  };

  const cancelGpsRef = React.useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cancelGpsRef.current?.();
      cancelGpsRef.current = null;
    };
  }, []);

  const handleUseLocation = () => {
    cancelGpsRef.current?.();
    setLocating(true);
    cancelGpsRef.current = watchBestPosition({
      targetAccuracyMeters: 18,
      timeoutMs: 20_000,
      onUpdate: (best) => {
        setForm((p) => ({
          ...p,
          lat: String(best.lat),
          lng: String(best.lng),
        }));
      },
      onComplete: (best) => {
        cancelGpsRef.current = null;
        setForm((p) => ({
          ...p,
          lat: String(best.lat),
          lng: String(best.lng),
        }));
        setLocating(false);
        toast.success(
          `Pin updated (±${best.accuracy}m — ${best.tierLabel})`,
        );
      },
      onError: (err) => {
        cancelGpsRef.current = null;
        setLocating(false);
        toast.error(err.message);
      },
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(form.pincode.trim())) {
      toast.error('Enter a valid 6-digit PIN code');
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
      lat: form.lat.trim() ? Number(form.lat) : null,
      lng: form.lng.trim() ? Number(form.lng) : null,
      isDefault: form.isDefault,
    };
    try {
      if (editingId) {
        await customerApi.patch<{ success: true; user: UserDto }>(`/auth/address/${editingId}`, payload);
        toast.success('Address updated');
      } else {
        await customerApi.post<{ success: true; user: UserDto }>('/auth/address', payload);
        toast.success('Address saved');
      }
      await refreshUser();
      setDrawerOpen(false);
    } catch (err) {
      toast.error((err as Error).message || 'Could not save address');
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      await customerApi.patch(`/auth/address/${id}/default`, {});
      await refreshUser();
      toast.success('Default address updated');
    } catch (err) {
      toast.error((err as Error).message || 'Failed to set default');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    try {
      await customerApi.delete(`/auth/address/${deleteTargetId}`);
      await refreshUser();
      toast.success('Address deleted');
    } catch (err) {
      toast.error((err as Error).message || 'Failed to delete address');
    } finally {
      setDeleteTargetId(null);
    }
  };

  const mapLat = form.lat && Number.isFinite(Number(form.lat)) ? Number(form.lat) : 13.0067;
  const mapLng = form.lng && Number.isFinite(Number(form.lng)) ? Number(form.lng) : 80.2572;

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] leading-[36px] tracking-[-0.3px] font-bold text-[#161616]">
            Saved Addresses
          </h1>
          <Link href="/checkout" className="text-[12px] font-semibold text-[#008749] hover:underline">
            Go to Checkout
          </Link>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="px-4 py-2.5 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] text-[14px] font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus size={16} />
          Add New Address
        </button>
      </div>

      {addresses.length === 0 ? (
        <div className="bg-white border border-[#E8E8E8] rounded-[12px] p-10 text-center flex flex-col items-center gap-2">
          <MapPin size={32} className="text-[#008749]/60" />
          <p className="text-[16px] font-semibold text-[#161616]">No saved addresses yet</p>
          <p className="text-[13px] text-[#737373]">Add a delivery location to check serviceability and speed up checkout.</p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-2 px-5 py-2.5 bg-[#008749] text-white rounded-[10px] text-[14px] font-semibold cursor-pointer"
          >
            + Add New Address
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((a) => {
            const svc = serviceabilityMap[a.id];
            return (
              <article
                key={a.id}
                className={`bg-white border ${
                  a.isDefault ? 'border-[#008749]' : 'border-[#E8E8E8]'
                } rounded-[12px] p-5 flex flex-col justify-between gap-3`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="px-2.5 py-0.5 rounded-[6px] bg-[#EFFAF3] text-[#006B39] text-[12px] font-bold">
                      {a.label}
                    </span>
                    {a.isDefault && (
                      <span className="text-[12px] text-[#008749] font-semibold inline-flex items-center gap-1">
                        <CheckCircle2 size={14} /> Default
                      </span>
                    )}
                  </div>
                  <p className="text-[14px] font-semibold text-[#161616]">
                    {a.recipientName || user?.name}
                    {a.phone || user?.phone ? ` • ${a.phone || user?.phone}` : ''}
                  </p>
                  <p className="text-[14px] text-[#525252] mt-1 leading-relaxed">
                    {formatFullAddress(a)}
                  </p>
                  {svc && (
                    <p
                      className={`text-[12px] mt-2 font-semibold ${
                        svc.serviceable ? 'text-[#008749]' : 'text-[#DC2626]'
                      }`}
                    >
                      {svc.serviceable
                        ? `✓ Serviceable (${svc.estimatedMinutes} min est. delivery)`
                        : `✕ ${svc.reason || 'Outside delivery area'}`}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3 pt-3 border-t border-[#E8E8E8]">
                  <button
                    type="button"
                    onClick={() => openEdit(a)}
                    className="text-[14px] font-semibold text-[#525252] hover:text-[#008749] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil size={14} /> Edit
                  </button>
                  {!a.isDefault && (
                    <button
                      type="button"
                      onClick={() => void handleSetDefault(a.id)}
                      className="text-[14px] font-semibold text-[#008749] hover:underline cursor-pointer"
                    >
                      Set as Default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDeleteTargetId(a.id)}
                    className="text-[14px] font-semibold text-[#DC2626] hover:underline ml-auto inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Right-side Add/Edit Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#161616]/40 flex justify-end"
          onClick={() => setDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Add or edit delivery address"
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white h-full p-5 flex flex-col gap-3 overflow-y-auto border-l border-[#E8E8E8]"
          >
            <div className="flex items-center justify-between border-b border-[#E8E8E8] pb-3">
              <h2 className="text-[16px] font-semibold text-[#161616]">
                {editingId ? 'Edit Delivery Address' : 'Add Delivery Address'}
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1 text-[#737373] hover:text-[#161616] cursor-pointer"
                aria-label="Close drawer"
              >
                <X size={20} />
              </button>
            </div>

            <AddressMapPicker
              lat={mapLat}
              lng={mapLng}
              onChange={(lat, lng) => setForm((p) => ({ ...p, lat: String(lat), lng: String(lng) }))}
            />

            <button
              type="button"
              onClick={handleUseLocation}
              disabled={locating}
              className="w-full py-2 rounded-[10px] bg-[#EFFAF3] border border-[#008749]/30 text-[#006B39] text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <LocateFixed size={14} />
              {locating ? 'Locating…' : 'Use Current Location'}
            </button>

            {draftSvc && (
              <div
                className={`px-3 py-2 rounded-[10px] text-[12px] font-semibold ${
                  draftSvc.serviceable
                    ? 'bg-[#EFFAF3] text-[#006B39]'
                    : 'bg-[#FEF2F2] text-[#DC2626]'
                }`}
              >
                {draftSvc.serviceable
                  ? `✓ Serviceable — ${draftSvc.estimatedMinutes} min estimated delivery (${draftSvc.storeName})`
                  : `✕ ${draftSvc.reason || 'Sorry, we do not deliver to this location yet.'}`}
              </div>
            )}

            <div className="flex gap-2">
              {(['Home', 'Work', 'Other'] as const).map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, label: lbl }))}
                  className={`flex-1 py-2 rounded-[10px] text-[13px] font-semibold border cursor-pointer ${
                    form.label === lbl
                      ? 'border-[#008749] bg-[#EFFAF3] text-[#006B39]'
                      : 'border-[#E8E8E8] text-[#525252]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                placeholder="Receiver Name *"
                value={form.recipientName}
                onChange={(e) => setForm({ ...form, recipientName: e.target.value })}
                className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
              />
              <input
                type="tel"
                required
                placeholder="Receiver Mobile *"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
              />
              <input
                type="text"
                placeholder="House / Flat No."
                value={form.houseNo}
                onChange={(e) => setForm({ ...form, houseNo: e.target.value })}
                className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
              />
              <input
                type="text"
                placeholder="Building / Apartment"
                value={form.buildingName}
                onChange={(e) => setForm({ ...form, buildingName: e.target.value })}
                className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
              />
              <input
                type="text"
                required
                placeholder="Street Name *"
                value={form.street}
                onChange={(e) => setForm({ ...form, street: e.target.value })}
                className="sm:col-span-2 px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
              />
              <input
                type="text"
                placeholder="Area / Locality"
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
                className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
              />
              <input
                type="text"
                placeholder="Landmark"
                value={form.landmark}
                onChange={(e) => setForm({ ...form, landmark: e.target.value })}
                className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
              />
              <input
                type="text"
                required
                placeholder="City *"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
              />
              <input
                type="text"
                placeholder="State"
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                className="px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px]"
              />
              <input
                type="text"
                required
                maxLength={6}
                placeholder="6-digit PIN Code *"
                value={form.pincode}
                onChange={(e) =>
                  setForm({ ...form, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })
                }
                className="sm:col-span-2 px-3 py-2 border border-[#E8E8E8] rounded-[10px] text-[14px] tabular-nums"
              />
            </div>

            <label className="flex items-center gap-2 text-[13px] text-[#525252] cursor-pointer">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
                className="rounded border-[#E8E8E8] text-[#008749] focus:ring-[#008749]"
              />
              Set as default delivery address
            </label>

            <button
              type="submit"
              disabled={saving}
              className="mt-auto py-3 bg-[#008749] hover:bg-[#006B39] text-white rounded-[10px] text-[14px] font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save Address'}
            </button>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTargetId && (
        <div
          className="fixed inset-0 z-50 bg-[#161616]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setDeleteTargetId(null)}
        >
          <div
            className="bg-white border border-[#E8E8E8] rounded-[16px] p-6 max-w-sm w-full text-center flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-[16px] font-semibold text-[#161616]">Delete this address?</h2>
            <p className="text-[14px] text-[#737373]">
              Past orders will keep their original delivery address snapshot.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDeleteTargetId(null)}
                className="py-2.5 border border-[#E8E8E8] rounded-[10px] text-[14px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                className="py-2.5 bg-[#DC2626] text-white rounded-[10px] text-[14px] font-semibold cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
