'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MapPin, Plus, Trash2, User } from 'lucide-react';
import toast from 'react-hot-toast';
import { customerApi } from '@/lib/api';
import { useStore } from '@/providers/StoreProvider';

export function ProfileView({ addresses = false }: { addresses?: boolean }) {
  const router = useRouter();
  const { user, isAuthenticated, authLoading, refreshUser } = useStore();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [editing, setEditing] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    street: '',
    city: '',
    pincode: '',
    phone: '',
    isDefault: false,
  });

  useEffect(() => {
    if (!authLoading && !isAuthenticated) router.replace('/login');
  }, [authLoading, isAuthenticated, router]);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.phone ?? '');
    }
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await customerApi.put('/auth/profile', { name, phone });
      await refreshUser();
      toast.success('Profile updated');
    } catch (err) {
      toast.error((err as Error).message || 'Update failed');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing)
        await customerApi.patch('/auth/address/' + editing, addrForm);
      else await customerApi.post('/auth/address', addrForm);
      await refreshUser();
      setShowAdd(false);
      setAddrForm({
        label: 'Home',
        street: '',
        city: '',
        pincode: '',
        phone: '',
        isDefault: false,
      });
      setEditing('');
      toast.success('Address saved');
    } catch (err) {
      toast.error((err as Error).message || 'Failed to add address');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    try {
      await customerApi.delete(`/auth/address/${id}`);
      await refreshUser();
      toast.success('Address removed');
    } catch {
      toast.error('Failed to remove address');
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      await customerApi.patch(`/auth/address/${id}/default`, {});
      await refreshUser();
      toast.success('Default address updated');
    } catch {
      toast.error('Failed to update default address');
    }
  };

  if (!user)
    return (
      <div className="max-w-4xl mx-auto p-8 text-sm">Loading profile...</div>
    );

  return (
    <main className="max-w-4xl mx-auto px-4 py-8 space-y-8">
      <h1 className="text-2xl font-bold">
        {addresses ? 'Saved addresses' : 'My profile'}
      </h1>
      {!addresses && (
        <section className="bg-white rounded-3xl p-6 md:p-8 border border-card-border shadow-sm">
          <h1 className="text-xl font-black text-text-primary flex items-center gap-2 mb-6">
            <User size={20} className="text-brand-primary" />
            <span>Personal Information</span>
          </h1>
          <form
            onSubmit={handleSaveProfile}
            className="grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
                Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
                Phone
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="input-field"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
                Email
              </label>
              <input
                type="email"
                disabled
                value={user.email ?? ''}
                className="input-field bg-gray-50"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="btn-primary px-8 py-3 text-xs uppercase"
              >
                Save Changes
              </button>
            </div>
          </form>
        </section>
      )}

      {addresses && (
        <section className="bg-white rounded-3xl p-6 md:p-8 border border-card-border shadow-sm space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="text-xl font-black text-text-primary flex items-center gap-2">
              <MapPin size={20} className="text-brand-primary" />
              <span>
                {editing && showAdd ? 'Edit address' : 'Delivery locations'}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditing('');
                setAddrForm({
                  label: 'Home',
                  city: '',
                  street: '',
                  phone: '',
                  isDefault: false,
                  pincode: '',
                });
                setShowAdd(true);
              }}
              className="text-xs font-bold text-brand-primary flex items-center gap-1"
            >
              <Plus size={14} /> Add Address
            </button>
          </div>

          {showAdd && (
            <form
              onSubmit={handleAddAddress}
              className="p-4 bg-gray-50 rounded-2xl border border-gray-200 grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <input
                type="text"
                required
                placeholder="Label (Home / Office)"
                value={addrForm.label}
                onChange={(e) =>
                  setAddrForm({ ...addrForm, label: e.target.value })
                }
                className="input-field py-2.5"
              />
              <input
                type="text"
                required
                placeholder="Pincode"
                value={addrForm.pincode}
                onChange={(e) =>
                  setAddrForm({ ...addrForm, pincode: e.target.value })
                }
                className="input-field py-2.5"
              />
              <input
                type="text"
                required
                placeholder="Street & House No."
                value={addrForm.street}
                onChange={(e) =>
                  setAddrForm({ ...addrForm, street: e.target.value })
                }
                className="input-field py-2.5 sm:col-span-2"
              />
              <input
                type="text"
                required
                placeholder="City"
                value={addrForm.city}
                onChange={(e) =>
                  setAddrForm({ ...addrForm, city: e.target.value })
                }
                className="input-field py-2.5 sm:col-span-2"
              />
              <input
                className="input-field"
                type="tel"
                aria-label="Receiver phone"
                placeholder="Receiver phone"
                value={addrForm.phone}
                onChange={(e) =>
                  setAddrForm({ ...addrForm, phone: e.target.value })
                }
              />
              <div className="sm:col-span-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 text-xs font-bold text-text-secondary"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary py-2 px-5 text-xs">
                  Save
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(user.addresses ?? []).map((addr) => (
              <div
                key={addr.id}
                className={`p-4 rounded-2xl border ${
                  addr.isDefault
                    ? 'border-brand-primary bg-brand-primary/5'
                    : 'border-card-border'
                }`}
              >
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs font-black uppercase text-brand-primary">
                    {addr.label}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      className="text-xs text-brand-primary font-bold"
                      onClick={() => {
                        setEditing(addr.id);
                        setAddrForm({
                          label: addr.label,
                          city: addr.city,
                          street: addr.street,
                          pincode: addr.pincode,
                          isDefault: addr.isDefault,
                          phone: addr.phone || '',
                        });
                        setShowAdd(true);
                        window.scrollTo(0, 0);
                      }}
                    >
                      Edit
                    </button>
                    {!addr.isDefault && (
                      <button
                        type="button"
                        onClick={() => handleSetDefault(addr.id)}
                        className="text-[11px] font-bold text-text-secondary hover:text-brand-primary"
                      >
                        Set Default
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Delete address"
                      onClick={() => {
                        if (confirm('Delete this address?'))
                          void handleDeleteAddress(addr.id);
                      }}
                      className="text-gray-400 hover:text-red-500"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <p className="text-sm font-bold text-text-primary">
                  {addr.street}
                </p>
                <p className="text-xs text-text-secondary">
                  {addr.city}, {addr.pincode}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
