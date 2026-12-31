'use client';

import React, { useEffect, useState } from 'react';
import { Lock, Search, ShieldCheck, Unlock } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthProvider';
import { apiFetch } from '@/lib/http';
import type { ApiPagination } from '@/lib/api-types';
import { useToast } from '@/components/ToastProvider';
import { Pagination } from '@/components/Pagination';
import { EmptyState, LoadingSpinner } from '@/components/Feedback';

interface AdminUserRow {
  user_id: number;
  email: string;
  phone: string;
  full_name: string;
  role: string;
  is_cod_blocked: boolean;
  failed_delivery_count: number;
  is_active: boolean;
}

export function UserManager() {
  const { user: currentUser } = useAuth();
  const toast = useToast();
  const [role, setRole] = useState('');
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);

  const [items, setItems] = useState<AdminUserRow[]>([]);
  const [pagination, setPagination] = useState<ApiPagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({ page: String(page), page_size: '15' });
    if (role) qs.set('role', role);
    if (appliedKeyword) qs.set('keyword', appliedKeyword);

    apiFetch<{ items: AdminUserRow[] }>(`/admin/users?${qs.toString()}`)
      .then((res) => {
        if (!active) return;
        setItems(res.data.items);
        setPagination(res.meta.pagination ?? null);
      })
      .catch((err) => {
        if (active) toast.error('Không tải được danh sách người dùng', err instanceof Error ? err.message : undefined);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [role, appliedKeyword, page, tick, toast]);

  const updateUser = async (u: AdminUserRow, body: Record<string, unknown>, msg: string) => {
    setBusyId(u.user_id);
    try {
      await apiFetch(`/admin/users/${u.user_id}`, { method: 'PATCH', body });
      toast.success(msg, u.email);
      setTick((n) => n + 1);
    } catch (err) {
      toast.error('Cập nhật thất bại', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setLoading(true);
          setAppliedKeyword(keyword.trim());
          setPage(1);
        }}
        className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm theo email, tên, SĐT..."
            className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs"
          />
        </div>
        <select
          value={role}
          onChange={(e) => {
            setLoading(true);
            setRole(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
        >
          <option value="">Tất cả vai trò</option>
          <option value="BUYER">BUYER</option>
          <option value="WAREHOUSE">WAREHOUSE</option>
          <option value="SELLER">SELLER</option>
          <option value="ADMIN">ADMIN</option>
        </select>
        <button type="submit" className="h-9 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white">
          Lọc
        </button>
      </form>

      {loading ? (
        <LoadingSpinner label="Đang tải danh sách người dùng..." />
      ) : items.length === 0 ? (
        <EmptyState title="Không tìm thấy người dùng" />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Người dùng</th>
                  <th className="px-4 py-3 font-semibold">Vai trò</th>
                  <th className="px-4 py-3 text-center font-semibold">Bom hàng (EX-07)</th>
                  <th className="px-4 py-3 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((u) => {
                  const busy = busyId === u.user_id;
                  return (
                    <tr key={u.user_id}>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {u.full_name} <span className="font-normal text-slate-400">#{u.user_id}</span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {u.email} • {u.phone}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={u.role}
                          disabled={busy || currentUser?.user_id === u.user_id}
                          title={
                            currentUser?.user_id === u.user_id
                              ? 'Không thể tự đổi vai trò của chính mình'
                              : 'Chọn vai trò'
                          }
                          onChange={(e) => {
                            const nextRole = e.target.value;
                            if (nextRole === u.role) return;
                            void updateUser(u, { role: nextRole }, `Đã đổi vai trò thành ${nextRole}`);
                          }}
                          className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-700 focus:border-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                        >
                          <option value="BUYER">BUYER</option>
                          <option value="WAREHOUSE">WAREHOUSE</option>
                          <option value="SELLER">SELLER</option>
                          <option value="ADMIN">ADMIN</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-center font-mono">
                        <span className={u.failed_delivery_count >= 3 ? 'font-bold text-rose-600' : 'text-slate-700'}>
                          {u.failed_delivery_count} lần
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void updateUser(
                                u,
                                { is_cod_blocked: !u.is_cod_blocked, ...(u.is_cod_blocked ? { reset_failed_delivery_count: true } : {}) },
                                u.is_cod_blocked ? 'Đã mở khóa COD' : 'Đã khóa COD'
                              )
                            }
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                              u.is_cod_blocked
                                ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {u.is_cod_blocked ? <Unlock className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
                            {u.is_cod_blocked ? 'Mở khóa COD' : 'Khóa COD'}
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void updateUser(
                                u,
                                { is_active: !u.is_active },
                                u.is_active ? 'Đã khóa tài khoản' : 'Đã mở tài khoản'
                              )
                            }
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                              u.is_active
                                ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            }`}
                          >
                            {u.is_active ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                            {u.is_active ? 'Khóa TK' : 'Mở TK'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            pagination={pagination}
            onPageChange={(p) => {
              setLoading(true);
              setPage(p);
            }}
          />
        </>
      )}
    </div>
  );
}
