'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import type { UserDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminApi } from '@/lib/api';

export default function AdminDeliveryPartnersPage() {
  const [partners, setPartners] = useState<UserDto[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    vehicleType: 'Bike',
    vehicleNumber: '',
    licenseNumber: '',
    commissionRate: '0.15',
    maxActiveOrders: '1',
  });

  const load = async () => {
    try {
      const res = await adminApi.get<{ success: true; partners: UserDto[] }>(
        '/admin/delivery-partners',
      );
      setPartners(res.partners);
    } catch {
      toast.error('Failed to load delivery partners');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.post('/admin/delivery-partners', {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        vehicleType: form.vehicleType,
        vehicleNumber: form.vehicleNumber,
        licenseNumber: form.licenseNumber,
        commissionRate: Number(form.commissionRate),
        maxActiveOrders: Number(form.maxActiveOrders),
      });
      toast.success('Delivery partner created');
      setShowCreate(false);
      void load();
    } catch (err) {
      toast.error((err as Error).message || 'Create failed');
    }
  };

  return (
    <AdminShell>
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616] tracking-tight">
            Delivery Partner Fleet
          </h2>
          <p className="text-xs sm:text-sm text-[#525252] mt-0.5">
            Onboard riders, view live availability, and configure commission rates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="admin-btn-primary"
        >
          <UserPlus size={16} /> Add Partner
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="admin-card p-5 sm:p-6 mb-6 grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <input
            type="text"
            required
            placeholder="Full Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="admin-input"
          />
          <input
            type="email"
            required
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="admin-input"
          />
          <input
            type="tel"
            required
            placeholder="Phone"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="admin-input"
          />
          <input
            type="password"
            required
            placeholder="Initial Password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="admin-input"
          />
          <input
            type="text"
            placeholder="Vehicle Type (Bike / Scooter)"
            value={form.vehicleType}
            onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
            className="admin-input"
          />
          <input
            type="text"
            placeholder="Vehicle Number"
            value={form.vehicleNumber}
            onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })}
            className="admin-input"
          />
          <input
            type="number"
            step="0.01"
            min="0"
            max="1"
            placeholder="Commission Rate (0.15 = 15%)"
            value={form.commissionRate}
            onChange={(e) => setForm({ ...form, commissionRate: e.target.value })}
            className="admin-input tabular-nums"
          />
          <input
            type="number"
            min="1"
            max="10"
            placeholder="Max Active Orders"
            value={form.maxActiveOrders}
            onChange={(e) => setForm({ ...form, maxActiveOrders: e.target.value })}
            className="admin-input tabular-nums"
          />
          <button type="submit" className="admin-btn-primary">
            Create Partner
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {partners.map((p) => (
          <div key={p.id} className="admin-card p-5 space-y-4">
            <div className="flex justify-between items-start gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-full bg-[#EFFAF3] border border-[#CFEBD9] text-[#006B39] font-extrabold flex items-center justify-center shrink-0">
                  {p.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-[#161616] text-base truncate">{p.name}</h3>
                  <p className="text-xs text-[#525252] tabular-nums">{p.phone}</p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase ${
                  p.deliveryProfile?.isOnline
                    ? 'bg-[#EFFAF3] text-[#006B39]'
                    : 'bg-[#F3F5F7] text-[#737373]'
                }`}
              >
                {p.deliveryProfile?.isOnline ? 'Online' : 'Offline'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs bg-[#F7F8FA] border border-[#E8E8E8] p-3.5 rounded-xl">
              <div>
                <p className="text-[#737373] font-medium">Vehicle</p>
                <p className="font-bold text-[#161616] mt-0.5">
                  {p.deliveryProfile?.vehicleType || 'N/A'}
                </p>
              </div>
              <div>
                <p className="text-[#737373] font-medium">Commission</p>
                <p className="font-bold text-[#161616] mt-0.5 tabular-nums">
                  {Math.round((p.deliveryProfile?.commissionRate ?? 0.15) * 100)}%
                </p>
              </div>
              <div>
                <p className="text-[#737373] font-medium">Wallet</p>
                <p className="font-extrabold text-[#008749] mt-0.5 tabular-nums">
                  ₹{((p.deliveryProfile?.walletBalancePaise ?? 0) / 100).toFixed(0)}
                </p>
              </div>
              <div>
                <p className="text-[#737373] font-medium">Deliveries</p>
                <p className="font-bold text-[#161616] mt-0.5 tabular-nums">
                  {p.deliveryProfile?.totalOrders ?? 0}
                </p>
              </div>
            </div>
            <Link
              href={`/admin/delivery-partners/${p.id}`}
              className="admin-btn-secondary w-full"
            >
              <span>View Details & Commissions</span>
              <ExternalLink size={14} />
            </Link>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}
