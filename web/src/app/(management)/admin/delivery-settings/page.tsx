'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowDown,
  ArrowUp,
  Clock,
  IndianRupee,
  MapPin,
  MessageSquareText,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type {
  DeliveryInstructionOptionDto,
  DeliverySettingsDto,
  DeliveryZoneDto,
} from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminApi } from '@/lib/api';

const StoreLocationMap = dynamic(
  () => import('@/components/admin/StoreLocationMap'),
  {
    ssr: false,
    loading: () => (
      <div className="h-[300px] rounded-xl bg-[#F7F8FA] border border-[#E8E8E8] flex items-center justify-center text-xs text-[#737373]">
        Loading store map…
      </div>
    ),
  },
);

type TabKey = 'area' | 'charges' | 'time' | 'instructions' | 'tracking';

const rupees = (paise: number) => (paise / 100).toString();
const toPaise = (val: string) => Math.max(0, Math.round((Number(val) || 0) * 100));

export default function AdminDeliverySettingsPage() {
  const [tab, setTab] = useState<TabKey>('area');
  const [settings, setSettings] = useState<DeliverySettingsDto | null>(null);
  const [zones, setZones] = useState<DeliveryZoneDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [newPin, setNewPin] = useState('');
  const [newInstruction, setNewInstruction] = useState('');
  const [zoneFormOpen, setZoneFormOpen] = useState(false);
  const [zoneForm, setZoneForm] = useState({
    name: '',
    storeName: '',
    pincodes: '',
    centerLat: '',
    centerLng: '',
    radiusKm: '',
    deliveryFee: '',
    minOrder: '',
    estimatedMinutes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.get<{
        success: true;
        settings: DeliverySettingsDto;
        zones: DeliveryZoneDto[];
      }>('/admin/delivery-settings');
      setSettings(res.settings);
      setZones(res.zones);
    } catch (err) {
      toast.error((err as Error).message || 'Failed to load delivery settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSaveSettings = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const res = await adminApi.patch<{ success: true; settings: DeliverySettingsDto }>(
        '/admin/delivery-settings',
        {
          storeName: settings.storeName,
          storeLat: Number(settings.storeLat),
          storeLng: Number(settings.storeLng),
          restrictByPincode: settings.restrictByPincode,
          serviceablePincodes: settings.serviceablePincodes,
          restrictByRadius: settings.restrictByRadius,
          maxDeliveryRadiusKm: Number(settings.maxDeliveryRadiusKm),
          deliveryFeeEnabled: settings.deliveryFeeEnabled,
          standardDeliveryFeePaise: settings.standardDeliveryFeePaise,
          freeDeliveryThresholdPaise: settings.freeDeliveryThresholdPaise,
          minOrderValuePaise: settings.minOrderValuePaise,
          handlingFeeEnabled: settings.handlingFeeEnabled,
          handlingFeePaise: settings.handlingFeePaise,
          platformFeeEnabled: settings.platformFeeEnabled,
          platformFeePaise: settings.platformFeePaise,
          distanceFeeEnabled: settings.distanceFeeEnabled,
          distanceFeeFreeKm: Number(settings.distanceFeeFreeKm),
          distanceFeePerKmPaise: settings.distanceFeePerKmPaise,
          taxEnabled: settings.taxEnabled,
          taxRatePercent: Number(settings.taxRatePercent),
          estimatedDurationMinutes: Number(settings.estimatedDurationMinutes),
          minDeliveryMinutes: Number(settings.minDeliveryMinutes),
          maxDeliveryMinutes: Number(settings.maxDeliveryMinutes),
          prepTimeMinutes: Number(settings.prepTimeMinutes),
          perKmMinutes: Number(settings.perKmMinutes),
          expressEnabled: settings.expressEnabled,
          expressLabel: settings.expressLabel,
          enforceOperatingHours: settings.enforceOperatingHours,
          openingTime: settings.openingTime,
          closingTime: settings.closingTime,
          deliverySuspended: settings.deliverySuspended,
          suspensionMessage: settings.suspensionMessage || null,
          instructionOptions: settings.instructionOptions.map((o, idx) => ({
            ...o,
            sortOrder: idx,
          })),
          customNoteEnabled: settings.customNoteEnabled,
          customNotePlaceholder: settings.customNotePlaceholder,
          liveTrackingEnabled: settings.liveTrackingEnabled,
          locationUpdateIntervalSec: Number(settings.locationUpdateIntervalSec ?? 5),
          staleGpsThresholdSec: Number(settings.staleGpsThresholdSec ?? 60),
          deliveryDelayThresholdMin: Number(settings.deliveryDelayThresholdMin ?? 10),
          packingDurationMinutes: Number(settings.packingDurationMinutes ?? 5),
          deliveryOtpEnabled: settings.deliveryOtpEnabled,
          deliveryOtpExpiryMinutes: Number(settings.deliveryOtpExpiryMinutes ?? 120),
          allowCancelConfirmed: settings.allowCancelConfirmed,
          allowCancelPacking: settings.allowCancelPacking,
          allowCancelPacked: settings.allowCancelPacked,
          allowCustomerRatings: settings.allowCustomerRatings,
          supportPhone: settings.supportPhone || null,
          supportEmail: settings.supportEmail || null,
          supportWhatsapp: settings.supportWhatsapp || null,
          mapTileUrl: settings.mapTileUrl || null,
        },
      );
      setSettings(res.settings);
      toast.success('Delivery settings saved');
    } catch (err) {
      toast.error((err as Error).message || 'Could not save delivery settings');
    } finally {
      setSaving(false);
    }
  };

  const addPincode = () => {
    if (!settings) return;
    const pin = newPin.trim();
    if (!/^\d{6}$/.test(pin)) {
      toast.error('Enter a valid 6-digit PIN code');
      return;
    }
    if (settings.serviceablePincodes.includes(pin)) {
      toast.error('PIN code already added');
      return;
    }
    setSettings({ ...settings, serviceablePincodes: [...settings.serviceablePincodes, pin] });
    setNewPin('');
  };

  const removePincode = (pin: string) => {
    if (!settings) return;
    setSettings({
      ...settings,
      serviceablePincodes: settings.serviceablePincodes.filter((p) => p !== pin),
    });
  };

  const handleCreateZone = async (e: React.FormEvent) => {
    e.preventDefault();
    const pins = zoneForm.pincodes
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter((s) => /^\d{6}$/.test(s));
    try {
      const res = await adminApi.post<{ success: true; zone: DeliveryZoneDto }>(
        '/admin/delivery-zones',
        {
          name: zoneForm.name.trim(),
          storeName: zoneForm.storeName.trim() || null,
          pincodes: pins,
          centerLat: zoneForm.centerLat ? Number(zoneForm.centerLat) : null,
          centerLng: zoneForm.centerLng ? Number(zoneForm.centerLng) : null,
          radiusKm: zoneForm.radiusKm ? Number(zoneForm.radiusKm) : null,
          deliveryFeePaise: zoneForm.deliveryFee ? toPaise(zoneForm.deliveryFee) : null,
          minOrderPaise: zoneForm.minOrder ? toPaise(zoneForm.minOrder) : null,
          estimatedMinutes: zoneForm.estimatedMinutes ? Number(zoneForm.estimatedMinutes) : null,
          isActive: true,
          sortOrder: zones.length,
        },
      );
      setZones((prev) => [...prev, res.zone]);
      setZoneFormOpen(false);
      setZoneForm({
        name: '',
        storeName: '',
        pincodes: '',
        centerLat: '',
        centerLng: '',
        radiusKm: '',
        deliveryFee: '',
        minOrder: '',
        estimatedMinutes: '',
      });
      toast.success('Delivery zone added');
    } catch (err) {
      toast.error((err as Error).message || 'Could not create zone');
    }
  };

  const toggleZone = async (zone: DeliveryZoneDto) => {
    try {
      const res = await adminApi.patch<{ success: true; zone: DeliveryZoneDto }>(
        `/admin/delivery-zones/${zone.id}`,
        { isActive: !zone.isActive },
      );
      setZones((prev) => prev.map((z) => (z.id === zone.id ? res.zone : z)));
    } catch (err) {
      toast.error((err as Error).message || 'Failed to update zone');
    }
  };

  const deleteZone = async (id: string) => {
    try {
      await adminApi.delete(`/admin/delivery-zones/${id}`);
      setZones((prev) => prev.filter((z) => z.id !== id));
      toast.success('Zone deleted');
    } catch (err) {
      toast.error((err as Error).message || 'Failed to delete zone');
    }
  };

  const addInstruction = () => {
    if (!settings) return;
    const label = newInstruction.trim();
    if (!label) return;
    const id =
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '') || `instr-${Date.now()}`;
    const next: DeliveryInstructionOptionDto[] = [
      ...settings.instructionOptions,
      { id, label, enabled: true, sortOrder: settings.instructionOptions.length, conflictsWith: [] },
    ];
    setSettings({ ...settings, instructionOptions: next });
    setNewInstruction('');
  };

  const moveInstruction = (idx: number, dir: -1 | 1) => {
    if (!settings) return;
    const target = idx + dir;
    if (target < 0 || target >= settings.instructionOptions.length) return;
    const copy = [...settings.instructionOptions];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setSettings({
      ...settings,
      instructionOptions: copy.map((o, i) => ({ ...o, sortOrder: i })),
    });
  };

  if (loading || !settings) {
    return (
      <AdminShell>
        <div className="py-16 text-center text-sm text-[#737373]">Loading delivery settings…</div>
      </AdminShell>
    );
  }

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616] tracking-tight">
            Delivery Settings
          </h2>
          <p className="text-xs sm:text-sm text-[#525252] mt-0.5">
            Configure serviceable areas, fees, estimated times, operating hours, and instructions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSaveSettings()}
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#008749] hover:bg-[#006B39] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
        >
          <Save size={16} />
          {saving ? 'Saving…' : 'Save Settings'}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-5">
        {(
          [
            { key: 'area', label: 'Delivery Area', icon: MapPin },
            { key: 'charges', label: 'Delivery Charges', icon: IndianRupee },
            { key: 'time', label: 'Delivery Time', icon: Clock },
            { key: 'instructions', label: 'Delivery Instructions', icon: MessageSquareText },
            { key: 'tracking', label: 'Tracking Settings', icon: MapPin },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                active
                  ? 'bg-[#EFFAF3] border-[#008749] text-[#006B39]'
                  : 'bg-white border-[#E8E8E8] text-[#525252] hover:border-[#008749]/40'
              }`}
            >
              <Icon size={15} />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'area' && (
        <div className="space-y-5">
          <div className="admin-card p-5 space-y-4">
            <h3 className="text-base font-bold text-[#161616]">Primary Dark Store</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#525252] mb-1">Store Name</label>
                <input
                  type="text"
                  value={settings.storeName}
                  onChange={(e) => setSettings({ ...settings, storeName: e.target.value })}
                  className="admin-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#525252] mb-1">Store Latitude</label>
                <input
                  type="number"
                  step="any"
                  value={settings.storeLat}
                  onChange={(e) => setSettings({ ...settings, storeLat: Number(e.target.value) })}
                  className="admin-input tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#525252] mb-1">Store Longitude</label>
                <input
                  type="number"
                  step="any"
                  value={settings.storeLng}
                  onChange={(e) => setSettings({ ...settings, storeLng: Number(e.target.value) })}
                  className="admin-input tabular-nums"
                />
              </div>
            </div>

            <div className="pt-2">
              <StoreLocationMap
                lat={settings.storeLat}
                lng={settings.storeLng}
                radiusKm={settings.maxDeliveryRadiusKm}
                storeName={settings.storeName}
                onChange={(nextLat, nextLng) =>
                  setSettings((prev) =>
                    prev ? { ...prev, storeLat: nextLat, storeLng: nextLng } : prev,
                  )
                }
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#E8E8E8]">
              <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.restrictByPincode}
                  onChange={(e) =>
                    setSettings({ ...settings, restrictByPincode: e.target.checked })
                  }
                  className="mt-1 rounded text-[#008749]"
                />
                <span>
                  <strong className="block text-[#161616]">Restrict by PIN code</strong>
                  <span className="text-xs text-[#737373]">
                    Only deliver to listed PIN codes or active zone PIN codes.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.restrictByRadius}
                  onChange={(e) =>
                    setSettings({ ...settings, restrictByRadius: e.target.checked })
                  }
                  className="mt-1 rounded text-[#008749]"
                />
                <span>
                  <strong className="block text-[#161616]">Restrict by delivery radius</strong>
                  <span className="text-xs text-[#737373]">
                    Block addresses with coordinates beyond max radius.
                  </span>
                </span>
              </label>
            </div>

            <div className="max-w-xs">
              <label className="block text-xs font-semibold text-[#525252] mb-1">
                Max Delivery Radius (km)
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={settings.maxDeliveryRadiusKm}
                onChange={(e) =>
                  setSettings({ ...settings, maxDeliveryRadiusKm: Number(e.target.value) })
                }
                className="admin-input tabular-nums"
              />
            </div>

            {/* Serviceable PIN codes */}
            <div className="pt-3 border-t border-[#E8E8E8] space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-[#525252]">
                Serviceable PIN Codes ({settings.serviceablePincodes.length})
              </p>
              <div className="flex gap-2 max-w-sm">
                <input
                  type="text"
                  maxLength={6}
                  placeholder="e.g. 600020"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="admin-input tabular-nums"
                />
                <button
                  type="button"
                  onClick={addPincode}
                  className="px-4 py-2 rounded-xl bg-[#008749] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  Add PIN
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {settings.serviceablePincodes.length === 0 ? (
                  <p className="text-xs text-[#737373]">No PIN codes added yet.</p>
                ) : (
                  settings.serviceablePincodes.map((pin) => (
                    <span
                      key={pin}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFFAF3] border border-[#CFEBD9] text-[#006B39] text-xs font-bold tabular-nums"
                    >
                      {pin}
                      <button
                        type="button"
                        onClick={() => removePincode(pin)}
                        aria-label={`Remove ${pin}`}
                        className="hover:text-[#DC2626] cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Delivery Zones */}
          <div className="admin-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#161616]">Delivery Zones</h3>
              <button
                type="button"
                onClick={() => setZoneFormOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EFFAF3] border border-[#008749]/40 text-[#006B39] text-xs font-bold cursor-pointer"
              >
                <Plus size={14} />
                Add Zone
              </button>
            </div>

            {zoneFormOpen && (
              <form
                onSubmit={handleCreateZone}
                className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E8E8E8] grid grid-cols-1 md:grid-cols-3 gap-3"
              >
                <input
                  type="text"
                  required
                  placeholder="Zone Name (e.g. Adyar)"
                  value={zoneForm.name}
                  onChange={(e) => setZoneForm({ ...zoneForm, name: e.target.value })}
                  className="admin-input"
                />
                <input
                  type="text"
                  placeholder="Assigned Store Name"
                  value={zoneForm.storeName}
                  onChange={(e) => setZoneForm({ ...zoneForm, storeName: e.target.value })}
                  className="admin-input"
                />
                <input
                  type="text"
                  placeholder="PIN codes (comma separated)"
                  value={zoneForm.pincodes}
                  onChange={(e) => setZoneForm({ ...zoneForm, pincodes: e.target.value })}
                  className="admin-input"
                />
                <input
                  type="number"
                  step="any"
                  placeholder="Center Lat (optional)"
                  value={zoneForm.centerLat}
                  onChange={(e) => setZoneForm({ ...zoneForm, centerLat: e.target.value })}
                  className="admin-input"
                />
                <input
                  type="number"
                  step="any"
                  placeholder="Center Lng (optional)"
                  value={zoneForm.centerLng}
                  onChange={(e) => setZoneForm({ ...zoneForm, centerLng: e.target.value })}
                  className="admin-input"
                />
                <input
                  type="number"
                  step="0.5"
                  placeholder="Radius km (optional)"
                  value={zoneForm.radiusKm}
                  onChange={(e) => setZoneForm({ ...zoneForm, radiusKm: e.target.value })}
                  className="admin-input"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Zone Delivery Fee ₹"
                  value={zoneForm.deliveryFee}
                  onChange={(e) => setZoneForm({ ...zoneForm, deliveryFee: e.target.value })}
                  className="admin-input"
                />
                <input
                  type="number"
                  min="0"
                  placeholder="Min Order ₹"
                  value={zoneForm.minOrder}
                  onChange={(e) => setZoneForm({ ...zoneForm, minOrder: e.target.value })}
                  className="admin-input"
                />
                <input
                  type="number"
                  min="1"
                  placeholder="ETA minutes"
                  value={zoneForm.estimatedMinutes}
                  onChange={(e) => setZoneForm({ ...zoneForm, estimatedMinutes: e.target.value })}
                  className="admin-input"
                />
                <div className="md:col-span-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setZoneFormOpen(false)}
                    className="px-4 py-2 text-xs font-bold text-[#525252] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#008749] text-white text-xs font-bold cursor-pointer"
                  >
                    Create Zone
                  </button>
                </div>
              </form>
            )}

            {zones.length === 0 ? (
              <p className="text-xs text-[#737373]">No custom delivery zones configured yet.</p>
            ) : (
              <div className="divide-y divide-[#E8E8E8]">
                {zones.map((z) => (
                  <div key={z.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#161616]">
                        {z.name}{' '}
                        {z.storeName && (
                          <span className="text-xs font-normal text-[#737373]">
                            · {z.storeName}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[#525252]">
                        PINs: {z.pincodes.length ? z.pincodes.join(', ') : 'Any'} ·{' '}
                        {z.radiusKm ? `Radius ${z.radiusKm} km · ` : ''}
                        {z.estimatedMinutes ? `ETA ${z.estimatedMinutes}m` : 'Default ETA'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void toggleZone(z)}
                        className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                          z.isActive
                            ? 'bg-[#EFFAF3] text-[#006B39]'
                            : 'bg-[#F7F8FA] text-[#737373]'
                        }`}
                      >
                        {z.isActive ? 'Active' : 'Disabled'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteZone(z.id)}
                        aria-label="Delete zone"
                        className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'charges' && (
        <div className="admin-card p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Standard Delivery */}
          <div className="space-y-3 p-4 rounded-xl bg-[#F7F8FA] border border-[#E8E8E8]">
            <label className="flex items-center gap-2 text-sm font-bold text-[#161616] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.deliveryFeeEnabled}
                onChange={(e) =>
                  setSettings({ ...settings, deliveryFeeEnabled: e.target.checked })
                }
              />
              Standard Delivery Fee
            </label>
            <div>
              <label className="block text-xs text-[#525252] mb-1">Standard Fee (₹)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={rupees(settings.standardDeliveryFeePaise)}
                onChange={(e) =>
                  setSettings({ ...settings, standardDeliveryFeePaise: toPaise(e.target.value) })
                }
                className="admin-input tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-[#525252] mb-1">
                Free Delivery Threshold (₹, 0 = disabled)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={rupees(settings.freeDeliveryThresholdPaise)}
                onChange={(e) =>
                  setSettings({ ...settings, freeDeliveryThresholdPaise: toPaise(e.target.value) })
                }
                className="admin-input tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-[#525252] mb-1">Minimum Order Value (₹)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={rupees(settings.minOrderValuePaise)}
                onChange={(e) =>
                  setSettings({ ...settings, minOrderValuePaise: toPaise(e.target.value) })
                }
                className="admin-input tabular-nums"
              />
            </div>
          </div>

          {/* Handling & Platform */}
          <div className="space-y-3 p-4 rounded-xl bg-[#F7F8FA] border border-[#E8E8E8]">
            <label className="flex items-center gap-2 text-sm font-bold text-[#161616] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.handlingFeeEnabled}
                onChange={(e) =>
                  setSettings({ ...settings, handlingFeeEnabled: e.target.checked })
                }
              />
              Handling Fee
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={rupees(settings.handlingFeePaise)}
              onChange={(e) =>
                setSettings({ ...settings, handlingFeePaise: toPaise(e.target.value) })
              }
              className="admin-input tabular-nums"
            />
            <label className="flex items-center gap-2 text-sm font-bold text-[#161616] pt-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.platformFeeEnabled}
                onChange={(e) =>
                  setSettings({ ...settings, platformFeeEnabled: e.target.checked })
                }
              />
              Platform Fee
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={rupees(settings.platformFeePaise)}
              onChange={(e) =>
                setSettings({ ...settings, platformFeePaise: toPaise(e.target.value) })
              }
              className="admin-input tabular-nums"
            />
          </div>

          {/* Distance fee */}
          <div className="space-y-3 p-4 rounded-xl bg-[#F7F8FA] border border-[#E8E8E8]">
            <label className="flex items-center gap-2 text-sm font-bold text-[#161616] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.distanceFeeEnabled}
                onChange={(e) =>
                  setSettings({ ...settings, distanceFeeEnabled: e.target.checked })
                }
              />
              Distance-Based Surcharge
            </label>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#525252] mb-1">Free Radius (km)</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={settings.distanceFeeFreeKm}
                  onChange={(e) =>
                    setSettings({ ...settings, distanceFeeFreeKm: Number(e.target.value) })
                  }
                  className="admin-input tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs text-[#525252] mb-1">Charge per extra km (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={rupees(settings.distanceFeePerKmPaise)}
                  onChange={(e) =>
                    setSettings({ ...settings, distanceFeePerKmPaise: toPaise(e.target.value) })
                  }
                  className="admin-input tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Tax */}
          <div className="space-y-3 p-4 rounded-xl bg-[#F7F8FA] border border-[#E8E8E8]">
            <label className="flex items-center gap-2 text-sm font-bold text-[#161616] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.taxEnabled}
                onChange={(e) => setSettings({ ...settings, taxEnabled: e.target.checked })}
              />
              Taxes (GST)
            </label>
            <div>
              <label className="block text-xs text-[#525252] mb-1">Tax Rate (%)</label>
              <input
                type="number"
                min="0"
                max="50"
                step="0.5"
                value={settings.taxRatePercent}
                onChange={(e) =>
                  setSettings({ ...settings, taxRatePercent: Number(e.target.value) })
                }
                className="admin-input tabular-nums"
              />
            </div>
          </div>
        </div>
      )}

      {tab === 'time' && (
        <div className="admin-card p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#525252] mb-1">
                Default ETA (mins)
              </label>
              <input
                type="number"
                min="1"
                value={settings.estimatedDurationMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, estimatedDurationMinutes: Number(e.target.value) })
                }
                className="admin-input tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525252] mb-1">
                Min Delivery (mins)
              </label>
              <input
                type="number"
                min="1"
                value={settings.minDeliveryMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, minDeliveryMinutes: Number(e.target.value) })
                }
                className="admin-input tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525252] mb-1">
                Max Delivery (mins)
              </label>
              <input
                type="number"
                min="1"
                value={settings.maxDeliveryMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, maxDeliveryMinutes: Number(e.target.value) })
                }
                className="admin-input tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525252] mb-1">
                Store Prep Time (mins)
              </label>
              <input
                type="number"
                min="0"
                value={settings.prepTimeMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, prepTimeMinutes: Number(e.target.value) })
                }
                className="admin-input tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#E8E8E8]">
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-bold text-[#161616] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.expressEnabled}
                  onChange={(e) => setSettings({ ...settings, expressEnabled: e.target.checked })}
                />
                Show Express Delivery Badge
              </label>
              <input
                type="text"
                value={settings.expressLabel}
                onChange={(e) => setSettings({ ...settings, expressLabel: e.target.value })}
                placeholder="EXPRESS"
                className="admin-input max-w-xs"
              />
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-bold text-[#161616] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enforceOperatingHours}
                  onChange={(e) =>
                    setSettings({ ...settings, enforceOperatingHours: e.target.checked })
                  }
                />
                Enforce Store Operating Hours (IST)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={settings.openingTime}
                  onChange={(e) => setSettings({ ...settings, openingTime: e.target.value })}
                  className="admin-input !w-auto"
                />
                <span className="text-xs text-[#737373]">to</span>
                <input
                  type="time"
                  value={settings.closingTime}
                  onChange={(e) => setSettings({ ...settings, closingTime: e.target.value })}
                  className="admin-input !w-auto"
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#E8E8E8] space-y-2">
            <label className="flex items-center gap-2 text-sm font-bold text-[#DC2626] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.deliverySuspended}
                onChange={(e) => setSettings({ ...settings, deliverySuspended: e.target.checked })}
              />
              Temporarily Suspend All Deliveries
            </label>
            <input
              type="text"
              value={settings.suspensionMessage ?? ''}
              onChange={(e) => setSettings({ ...settings, suspensionMessage: e.target.value })}
              placeholder="Optional message shown to customers when suspended"
              className="admin-input"
            />
          </div>
        </div>
      )}

      {tab === 'instructions' && (
        <div className="admin-card p-5 space-y-5">
          <div className="flex gap-2 max-w-md">
            <input
              type="text"
              placeholder="Add instruction (e.g. Ring twice)"
              value={newInstruction}
              onChange={(e) => setNewInstruction(e.target.value)}
              className="admin-input"
            />
            <button
              type="button"
              onClick={addInstruction}
              className="px-4 py-2 rounded-xl bg-[#008749] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              Add Option
            </button>
          </div>

          <div className="divide-y divide-[#E8E8E8]">
            {settings.instructionOptions.map((opt, idx) => (
              <div key={opt.id} className="py-3 flex flex-wrap items-center gap-3">
                <input
                  type="checkbox"
                  checked={opt.enabled}
                  onChange={(e) => {
                    const copy = [...settings.instructionOptions];
                    copy[idx] = { ...opt, enabled: e.target.checked };
                    setSettings({ ...settings, instructionOptions: copy });
                  }}
                />
                <input
                  type="text"
                  value={opt.label}
                  onChange={(e) => {
                    const copy = [...settings.instructionOptions];
                    copy[idx] = { ...opt, label: e.target.value };
                    setSettings({ ...settings, instructionOptions: copy });
                  }}
                  className="admin-input flex-1 min-w-[200px]"
                />
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveInstruction(idx, -1)}
                    aria-label="Move up"
                    className="p-1.5 rounded-lg border border-[#E8E8E8] hover:bg-[#F7F8FA] cursor-pointer"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveInstruction(idx, 1)}
                    aria-label="Move down"
                    className="p-1.5 rounded-lg border border-[#E8E8E8] hover:bg-[#F7F8FA] cursor-pointer"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSettings({
                        ...settings,
                        instructionOptions: settings.instructionOptions.filter(
                          (o) => o.id !== opt.id,
                        ),
                      })
                    }
                    aria-label="Delete instruction"
                    className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-[#E8E8E8] space-y-2">
            <label className="flex items-center gap-2 text-sm font-bold text-[#161616] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.customNoteEnabled}
                onChange={(e) =>
                  setSettings({ ...settings, customNoteEnabled: e.target.checked })
                }
              />
              Enable Custom Delivery Note Input
            </label>
            <input
              type="text"
              value={settings.customNotePlaceholder}
              onChange={(e) =>
                setSettings({ ...settings, customNotePlaceholder: e.target.value })
              }
              className="admin-input max-w-md"
            />
          </div>
        </div>
      )}

      {tab === 'tracking' && (
        <div className="admin-card p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="flex items-center gap-2 text-sm font-bold text-[#161616] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.liveTrackingEnabled !== false}
                onChange={(e) =>
                  setSettings({ ...settings, liveTrackingEnabled: e.target.checked })
                }
              />
              Enable Live Map Tracking
            </label>
            <label className="flex items-center gap-2 text-sm font-bold text-[#161616] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.deliveryOtpEnabled !== false}
                onChange={(e) =>
                  setSettings({ ...settings, deliveryOtpEnabled: e.target.checked })
                }
              />
              Require Delivery Verification OTP
            </label>
            <label className="flex items-center gap-2 text-sm font-bold text-[#161616] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.allowCustomerRatings !== false}
                onChange={(e) =>
                  setSettings({ ...settings, allowCustomerRatings: e.target.checked })
                }
              />
              Allow Customer Ratings
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-[#E8E8E8]">
            <div>
              <label className="block text-xs font-semibold text-[#525252] mb-1">
                GPS Update Freq (sec)
              </label>
              <input
                type="number"
                min="3"
                max="60"
                value={settings.locationUpdateIntervalSec ?? 5}
                onChange={(e) =>
                  setSettings({ ...settings, locationUpdateIntervalSec: Number(e.target.value) })
                }
                className="admin-input tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525252] mb-1">
                Stale GPS Alert (sec)
              </label>
              <input
                type="number"
                min="15"
                max="600"
                value={settings.staleGpsThresholdSec ?? 60}
                onChange={(e) =>
                  setSettings({ ...settings, staleGpsThresholdSec: Number(e.target.value) })
                }
                className="admin-input tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525252] mb-1">
                Delay Threshold (mins)
              </label>
              <input
                type="number"
                min="1"
                max="120"
                value={settings.deliveryDelayThresholdMin ?? 10}
                onChange={(e) =>
                  setSettings({ ...settings, deliveryDelayThresholdMin: Number(e.target.value) })
                }
                className="admin-input tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525252] mb-1">
                OTP Expiry (mins)
              </label>
              <input
                type="number"
                min="10"
                max="1440"
                value={settings.deliveryOtpExpiryMinutes ?? 120}
                onChange={(e) =>
                  setSettings({ ...settings, deliveryOtpExpiryMinutes: Number(e.target.value) })
                }
                className="admin-input tabular-nums"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#E8E8E8] space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#525252]">
              Customer Cancellation Rules
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex items-center gap-2 text-sm text-[#161616] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.allowCancelConfirmed !== false}
                  onChange={(e) =>
                    setSettings({ ...settings, allowCancelConfirmed: e.target.checked })
                  }
                />
                Allow while Confirmed
              </label>
              <label className="flex items-center gap-2 text-sm text-[#161616] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.allowCancelPacking !== false}
                  onChange={(e) =>
                    setSettings({ ...settings, allowCancelPacking: e.target.checked })
                  }
                />
                Allow while Packing
              </label>
              <label className="flex items-center gap-2 text-sm text-[#161616] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.allowCancelPacked === true}
                  onChange={(e) =>
                    setSettings({ ...settings, allowCancelPacked: e.target.checked })
                  }
                />
                Allow while Packed
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-[#E8E8E8]">
            <div>
              <label className="block text-xs font-semibold text-[#525252] mb-1">Support Phone</label>
              <input
                type="text"
                value={settings.supportPhone ?? ''}
                onChange={(e) => setSettings({ ...settings, supportPhone: e.target.value })}
                placeholder="+91 ..."
                className="admin-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525252] mb-1">Support Email</label>
              <input
                type="email"
                value={settings.supportEmail ?? ''}
                onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                placeholder="support@swipto.in"
                className="admin-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#525252] mb-1">
                Custom Map Tile URL (optional)
              </label>
              <input
                type="text"
                value={settings.mapTileUrl ?? ''}
                onChange={(e) => setSettings({ ...settings, mapTileUrl: e.target.value })}
                placeholder="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                className="admin-input"
              />
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
