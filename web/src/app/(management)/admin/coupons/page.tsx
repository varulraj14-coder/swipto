'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import type { CouponDto } from '@/shared/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminApi } from '@/lib/api';

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<CouponDto[]>([]);
  const [form, setForm] = useState({
    code: '',
    discountType: 'FIXED' as 'FIXED' | 'PERCENTAGE',
    discountValue: '50',
    minOrderValue: '200',
    expiresAt: '2028-12-31',
  });

  const load = async () => {
    try {
      const res = await adminApi.get<{ success: true; coupons: CouponDto[] }>('/coupons/admin');
      setCoupons(res.coupons);
    } catch {
      toast.error('Failed to load coupons');
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.post('/coupons/admin', {
        code: form.code.trim().toUpperCase(),
        discountType: form.discountType,
        discountValue: Number(form.discountValue),
        minOrderValue: Number(form.minOrderValue),
        expiresAt: new Date(`${form.expiresAt}T23:59:59.000Z`).toISOString(),
        isActive: true,
      });
      toast.success('Coupon created');
      setForm({ ...form, code: '' });
      void load();
    } catch (err) {
      toast.error((err as Error).message || 'Create failed');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await adminApi.delete(`/coupons/admin/${id}`);
      toast.success('Coupon deleted');
      void load();
    } catch {
      toast.error('Delete failed');
    }
  };

  return (
    <AdminShell>
      <div className="mb-6">
        <h2 className="text-xl sm:text-2xl font-extrabold text-[#161616] tracking-tight">
          Coupons
        </h2>
        <p className="text-xs sm:text-sm text-[#525252] mt-0.5">
          Create promo codes for checkout. Whitelisted codes also display on the customer Offers page.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="admin-card p-5 sm:p-6 mb-6 grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
      >
        <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
          Coupon Code
          <input
            type="text"
            required
            placeholder="SAVE50"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            className="admin-input uppercase font-bold"
          />
        </label>
        <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
          Discount Type
          <select
            value={form.discountType}
            onChange={(e) =>
              setForm({ ...form, discountType: e.target.value as 'FIXED' | 'PERCENTAGE' })
            }
            className="admin-input"
          >
            <option value="FIXED">Fixed (INR)</option>
            <option value="PERCENTAGE">Percentage (%)</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
          Value
          <input
            type="number"
            required
            placeholder="50"
            value={form.discountValue}
            onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
            className="admin-input tabular-nums"
          />
        </label>
        <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
          Min Order (₹)
          <input
            type="number"
            required
            placeholder="200"
            value={form.minOrderValue}
            onChange={(e) => setForm({ ...form, minOrderValue: e.target.value })}
            className="admin-input tabular-nums"
          />
        </label>
        <label className="text-xs font-semibold text-[#525252] flex flex-col gap-1.5">
          Expires At
          <input
            type="date"
            required
            value={form.expiresAt}
            onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
            className="admin-input tabular-nums"
          />
        </label>
        <button type="submit" className="admin-btn-primary">
          <Plus size={16} /> Create
        </button>
      </form>

      <div className="admin-card overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead className="bg-[#F7F8FA] border-b border-[#E8E8E8] text-[11px] font-bold uppercase tracking-wider text-[#525252]">
            <tr>
              <th className="p-4">Code</th>
              <th className="p-4">Discount</th>
              <th className="p-4">Min Order</th>
              <th className="p-4">Used</th>
              <th className="p-4">Expires</th>
              <th className="p-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8E8E8]">
            {coupons.map((c) => (
              <tr key={c.id} className="hover:bg-[#F7F8FA]/70">
                <td className="p-4">
                  <span className="inline-block border border-dashed border-[#008749] bg-[#EFFAF3] text-[#006B39] font-extrabold text-xs px-3 py-1.5 rounded-lg tracking-wide">
                    {c.code}
                  </span>
                </td>
                <td className="p-4 font-extrabold text-[#161616] tabular-nums">
                  {c.discountType === 'PERCENTAGE'
                    ? `${c.discountValue}% OFF`
                    : `₹${c.discountValue} OFF`}
                </td>
                <td className="p-4 text-[#525252] tabular-nums">
                  ₹{(c.minOrderValuePaise / 100).toFixed(0)}
                </td>
                <td className="p-4 font-semibold tabular-nums">{c.usedCount}</td>
                <td className="p-4 text-xs text-[#525252] tabular-nums">
                  {new Date(c.expiresAt).toLocaleDateString('en-IN')}
                </td>
                <td className="p-4 text-right">
                  <button
                    type="button"
                    aria-label={`Delete ${c.code}`}
                    onClick={() => void handleDelete(c.id)}
                    className="p-2 rounded-lg text-[#737373] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
