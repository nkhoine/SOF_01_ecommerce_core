'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { KeyRound, MapPin, Plus, Save, Star, Trash2, User as UserIcon } from 'lucide-react';
import { changePassword, updateProfile, updateSavedAddresses } from '@/features/auth/api';
import { useAuth } from '@/features/auth/AuthProvider';
import { useToast } from '@/components/ToastProvider';
import type { SavedAddress } from '@/lib/api-types';
import { PROVINCE_PRESETS } from '@/lib/constants';
import { ApiClientError } from '@/lib/http';
import { EmptyState, LoadingSpinner } from '@/components/Feedback';

export function ProfileView() {
  const { user, loading, refreshUser } = useAuth();
  const toast = useToast();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [syncedUserId, setSyncedUserId] = useState<number | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [newAddr, setNewAddr] = useState<SavedAddress>({
    label: 'Nhà riêng',
    recipient_name: '',
    phone: '',
    province_code: '79',
    district_code: '764',
    ward_code: '26881',
    street_address: '',
    is_default: false,
  });
  const [busy, setBusy] = useState(false);

  if (user && syncedUserId !== user.user_id) {
    setSyncedUserId(user.user_id);
    setFullName(user.full_name);
    setPhone(user.phone);
    setAddresses(user.saved_addresses ?? []);
    setNewAddr((prev) => ({
      ...prev,
      recipient_name: user.full_name,
      phone: user.phone,
    }));
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await updateProfile({ full_name: fullName.trim(), phone: phone.trim() });
      await refreshUser();
      toast.success('Đã cập nhật thông tin tài khoản');
    } catch (err) {
      toast.error('Cập nhật thất bại', err instanceof ApiClientError ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await changePassword({ current_password: currentPassword, new_password: newPassword });
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Đã đổi mật khẩu thành công');
    } catch (err) {
      toast.error('Đổi mật khẩu thất bại', err instanceof ApiClientError ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const saveAddressList = async (next: SavedAddress[]) => {
    setBusy(true);
    try {
      const res = await updateSavedAddresses(next);
      setAddresses(res.data.saved_addresses);
      await refreshUser();
      toast.success('Đã lưu danh sách địa chỉ');
    } catch (err) {
      toast.error('Không lưu được địa chỉ', err instanceof ApiClientError ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = [...addresses, { ...newAddr, is_default: addresses.length === 0 || Boolean(newAddr.is_default) }];
    await saveAddressList(next);
    setNewAddr((prev) => ({ ...prev, street_address: '', is_default: false }));
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8">
        <LoadingSpinner label="Đang tải hồ sơ..." />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10">
        <EmptyState
          title="Bạn chưa đăng nhập"
          action={
            <Link href="/login?next=/profile" className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">
              Đăng nhập
            </Link>
          }
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Hồ sơ tài khoản</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          {user.email} • Vai trò: <b>{user.role}</b>
          {user.is_cod_blocked ? (
            <span className="ml-2 rounded bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800">
              Đang khóa COD ({user.failed_delivery_count} lần giao thất bại)
            </span>
          ) : null}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
            <UserIcon className="h-4 w-4 text-indigo-600" />
            Thông tin cá nhân
          </h2>
          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Họ và tên</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Số điện thoại</label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              Lưu thông tin
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
            <KeyRound className="h-4 w-4 text-indigo-600" />
            Đổi mật khẩu
          </h2>
          <form onSubmit={handleChangePassword} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Mật khẩu hiện tại</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Mật khẩu mới (≥ 6 ký tự)</label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              Cập nhật mật khẩu
            </button>
          </form>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
          <MapPin className="h-4 w-4 text-indigo-600" />
          Địa chỉ nhận hàng đã lưu ({addresses.length})
        </h2>

        <div className="mb-5 space-y-2.5">
          {addresses.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có địa chỉ nào được lưu.</p>
          ) : (
            addresses.map((addr, idx) => (
              <div
                key={idx}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs ${
                  addr.is_default ? 'border-indigo-300 bg-indigo-50/40' : 'border-slate-200'
                }`}
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {addr.recipient_name} ({addr.label || 'Địa chỉ'}) • {addr.phone}
                    {addr.is_default ? (
                      <span className="ml-2 rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        Mặc định
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    {addr.street_address} (Tỉnh {addr.province_code}, Quận {addr.district_code}, Phường {addr.ward_code})
                  </p>
                </div>
                <div className="flex gap-1.5">
                  {!addr.is_default ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void saveAddressList(addresses.map((a, i) => ({ ...a, is_default: i === idx })))
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700"
                    >
                      <Star className="h-3 w-3" />
                      Đặt mặc định
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void saveAddressList(addresses.filter((_, i) => i !== idx))}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700"
                  >
                    <Trash2 className="h-3 w-3" />
                    Xóa
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleAddAddress} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
          <p className="text-xs font-semibold text-slate-700">+ Thêm địa chỉ mới</p>
          <div className="flex flex-wrap gap-1.5">
            {PROVINCE_PRESETS.map((p) => (
              <button
                key={p.province_code}
                type="button"
                onClick={() =>
                  setNewAddr((prev) => ({
                    ...prev,
                    province_code: p.province_code,
                    district_code: p.district_code,
                    ward_code: p.ward_code,
                  }))
                }
                className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] text-slate-600 hover:border-indigo-300"
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <input
              type="text"
              placeholder="Nhãn (Nhà riêng / Công ty)"
              value={newAddr.label ?? ''}
              onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Người nhận"
              value={newAddr.recipient_name}
              onChange={(e) => setNewAddr({ ...newAddr, recipient_name: e.target.value })}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
            />
            <input
              type="text"
              required
              placeholder="SĐT 10 số"
              value={newAddr.phone}
              onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
            />
          </div>
          <input
            type="text"
            required
            placeholder="Số nhà, tên đường..."
            value={newAddr.street_address}
            onChange={(e) => setNewAddr({ ...newAddr, street_address: e.target.value })}
            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" />
            Lưu địa chỉ
          </button>
        </form>
      </section>
    </main>
  );
}
