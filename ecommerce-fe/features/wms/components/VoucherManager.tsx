'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Power, Search } from 'lucide-react';
import { apiFetch } from '@/lib/http';
import type { ApiPagination } from '@/lib/api-types';
import { formatDate, formatVnd } from '@/lib/format';
import { useToast } from '@/components/ToastProvider';
import { Modal } from '@/components/Modal';
import { Pagination } from '@/components/Pagination';
import { EmptyState, LoadingSpinner } from '@/components/Feedback';

interface AdminVoucher {
  voucher_id: number;
  code: string;
  voucher_scope: 'ORDER' | 'SHIPPING';
  discount_type: 'FIXED_AMOUNT' | 'PERCENTAGE';
  discount_value: number;
  min_order_value: number;
  max_discount: number | null;
  usage_limit: number;
  used_count: number;
  per_user_limit: number;
  start_at: string;
  end_at: string;
  is_active: boolean;
}

export function VoucherManager() {
  const toast = useToast();
  const [scope, setScope] = useState('');
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);

  const [items, setItems] = useState<AdminVoucher[]>([]);
  const [pagination, setPagination] = useState<ApiPagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [code, setCode] = useState('');
  const [vScope, setVScope] = useState<'ORDER' | 'SHIPPING'>('ORDER');
  const [dType, setDType] = useState<'FIXED_AMOUNT' | 'PERCENTAGE'>('FIXED_AMOUNT');
  const [dVal, setDVal] = useState(50000);
  const [minOrder, setMinOrder] = useState(200000);
  const [maxDisc, setMaxDisc] = useState('');
  const [usageLimit, setUsageLimit] = useState(50);
  const [perUserLimit, setPerUserLimit] = useState(1);
  const [startAt, setStartAt] = useState('2026-01-01T00:00');
  const [endAt, setEndAt] = useState('2027-12-31T23:59');

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams({ page: String(page), page_size: '12' });
    if (scope) qs.set('scope', scope);
    if (appliedKeyword) qs.set('keyword', appliedKeyword);

    apiFetch<{ items: AdminVoucher[] }>(`/admin/vouchers?${qs.toString()}`)
      .then((res) => {
        if (!active) return;
        setItems(res.data.items);
        setPagination(res.meta.pagination ?? null);
      })
      .catch((err) => {
        if (active) toast.error('Không tải được voucher', err instanceof Error ? err.message : undefined);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scope, appliedKeyword, page, tick, toast]);

  const handleToggleActive = async (v: AdminVoucher) => {
    setBusy(true);
    try {
      await apiFetch(`/admin/vouchers/${v.voucher_id}`, {
        method: 'PATCH',
        body: { is_active: !v.is_active },
      });
      toast.success(v.is_active ? `Đã tắt mã ${v.code}` : `Đã bật mã ${v.code}`);
      setTick((n) => n + 1);
    } catch (err) {
      toast.error('Cập nhật thất bại', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/admin/vouchers', {
        method: 'POST',
        body: {
          code: code.trim().toUpperCase(),
          voucher_scope: vScope,
          discount_type: dType,
          discount_value: Number(dVal),
          min_order_value: Number(minOrder),
          max_discount: maxDisc !== '' ? Number(maxDisc) : null,
          usage_limit: Number(usageLimit),
          per_user_limit: Number(perUserLimit),
          start_at: startAt.replace('T', ' ') + ':00',
          end_at: endAt.replace('T', ' ') + ':00',
          is_active: true,
        },
      });
      toast.success(`Đã tạo voucher ${code.toUpperCase()}`);
      setModalOpen(false);
      setCode('');
      setLoading(true);
      setTick((n) => n + 1);
    } catch (err) {
      toast.error('Tạo voucher thất bại', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setLoading(true);
            setAppliedKeyword(keyword.trim());
            setPage(1);
          }}
          className="flex flex-1 flex-wrap gap-2"
        >
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm mã voucher..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs"
            />
          </div>
          <select
            value={scope}
            onChange={(e) => {
              setLoading(true);
              setScope(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
          >
            <option value="">Tất cả loại</option>
            <option value="ORDER">ORDER (Giảm đơn)</option>
            <option value="SHIPPING">SHIPPING (Giảm ship)</option>
          </select>
          <button type="submit" className="h-9 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white">
            Lọc
          </button>
        </form>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Tạo voucher
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Đang tải danh sách voucher..." />
      ) : items.length === 0 ? (
        <EmptyState title="Không có mã giảm giá nào" />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Mã / Loại</th>
                  <th className="px-4 py-3 font-semibold">Mức giảm</th>
                  <th className="px-4 py-3 font-semibold">Đơn tối thiểu</th>
                  <th className="px-4 py-3 text-center font-semibold">Lượt dùng</th>
                  <th className="px-4 py-3 font-semibold">Hiệu lực</th>
                  <th className="px-4 py-3 text-right font-semibold">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((v) => (
                  <tr key={v.voucher_id}>
                    <td className="px-4 py-3">
                      <code className="font-mono font-bold text-slate-900">{v.code}</code>
                      <p className="text-[11px] text-slate-500">{v.voucher_scope}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold text-indigo-700">
                      {v.discount_type === 'FIXED_AMOUNT'
                        ? formatVnd(v.discount_value)
                        : `${v.discount_value}%${v.max_discount ? ` (max ${formatVnd(v.max_discount)})` : ''}`}
                    </td>
                    <td className="px-4 py-3">{formatVnd(v.min_order_value)}</td>
                    <td className="px-4 py-3 text-center font-mono">
                      {v.used_count} / {v.usage_limit} (user: {v.per_user_limit})
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-600">
                      {formatDate(v.start_at)} – {formatDate(v.end_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleActive(v)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          v.is_active
                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        <Power className="h-3 w-3" />
                        {v.is_active ? 'Đang bật' : 'Đã tắt'}
                      </button>
                    </td>
                  </tr>
                ))}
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Tạo mã giảm giá mới"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs">
              Hủy
            </button>
            <button type="submit" form="create-voucher-form" disabled={busy} className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white">
              {busy ? 'Đang lưu...' : 'Tạo voucher'}
            </button>
          </>
        }
      >
        <form id="create-voucher-form" onSubmit={(e) => void handleCreate(e)} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input type="text" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Mã (VD: SALE30K)" className="h-9 rounded-lg border border-slate-200 px-3 font-mono text-xs uppercase" />
            <select value={vScope} onChange={(e) => setVScope(e.target.value as 'ORDER' | 'SHIPPING')} className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs">
              <option value="ORDER">ORDER</option>
              <option value="SHIPPING">SHIPPING</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select value={dType} onChange={(e) => setDType(e.target.value as 'FIXED_AMOUNT' | 'PERCENTAGE')} className="h-9 rounded-lg border border-slate-200 px-2 text-xs">
              <option value="FIXED_AMOUNT">Tiền cố định</option>
              <option value="PERCENTAGE">Phần trăm (%)</option>
            </select>
            <input type="number" min={1} required value={dVal} onChange={(e) => setDVal(Number(e.target.value))} placeholder="Giá trị giảm" className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs" />
            <input type="number" min={0} value={maxDisc} onChange={(e) => setMaxDisc(e.target.value)} placeholder="Giảm tối đa" className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[10px] text-slate-500">Đơn tối thiểu</label>
              <input type="number" min={0} value={minOrder} onChange={(e) => setMinOrder(Number(e.target.value))} className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs" />
            </div>
            <div>
              <label className="text-[10px] text-slate-500">Tổng lượt</label>
              <input type="number" min={1} value={usageLimit} onChange={(e) => setUsageLimit(Number(e.target.value))} className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs" />
            </div>
            <div>
              <label className="text-[10px] text-slate-500">Lượt / user</label>
              <input type="number" min={1} value={perUserLimit} onChange={(e) => setPerUserLimit(Number(e.target.value))} className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] text-slate-500">Bắt đầu</label>
              <input type="datetime-local" required value={startAt} onChange={(e) => setStartAt(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs" />
            </div>
            <div>
              <label className="text-[10px] text-slate-500">Kết thúc</label>
              <input type="datetime-local" required value={endAt} onChange={(e) => setEndAt(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs" />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
