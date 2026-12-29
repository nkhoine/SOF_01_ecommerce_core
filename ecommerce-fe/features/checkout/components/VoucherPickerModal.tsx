'use client';

import React, { useEffect, useState } from 'react';
import { Check, Tag, Truck } from 'lucide-react';
import { getAvailableVouchers } from '@/features/checkout/api';
import type { AvailableVouchersResponse, VoucherItem } from '@/lib/api-types';
import { formatDate, formatVnd } from '@/lib/format';
import { Modal } from '@/components/Modal';
import { LoadingSpinner } from '@/components/Feedback';

interface VoucherPickerModalProps {
  open: boolean;
  onClose: () => void;
  scope: 'ORDER' | 'SHIPPING';
  merchandiseAmount: number;
  skuIds: number[];
  selectedCode: string;
  onSelect: (code: string) => void;
}

const INELIGIBLE_LABEL: Record<string, string> = {
  QUOTA_EXCEEDED: 'Đã hết tổng lượt sử dụng',
  USER_LIMIT_REACHED: 'Bạn đã dùng hết lượt cho phép',
  NOT_APPLICABLE: 'Không áp dụng cho sản phẩm trong đơn',
};

export function VoucherPickerModal({
  open,
  onClose,
  scope,
  merchandiseAmount,
  skuIds,
  selectedCode,
  onSelect,
}: VoucherPickerModalProps) {
  const [data, setData] = useState<AvailableVouchersResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;

    getAvailableVouchers(merchandiseAmount, skuIds)
      .then((res) => {
        if (active) {
          setData(res.data);
          setManualCode('');
        }
      })
      .catch(() => {
        if (active) setData({ order_vouchers: [], shipping_vouchers: [] });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, merchandiseAmount, skuIds]);

  const list: VoucherItem[] =
    scope === 'ORDER' ? data?.order_vouchers ?? [] : data?.shipping_vouchers ?? [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={scope === 'ORDER' ? 'Chọn Voucher Đơn hàng (ORDER)' : 'Chọn Voucher Vận chuyển (SHIPPING)'}
      subtitle={`Giá trị tiền hàng hiện tại: ${formatVnd(merchandiseAmount)} • Tối đa 01 mã mỗi loại (BR-04)`}
      maxWidthClass="max-w-xl"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onSelect('');
              onClose();
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Bỏ chọn mã
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Đóng
          </button>
        </div>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const code = manualCode.trim().toUpperCase();
          if (!code) return;
          onSelect(code);
          onClose();
        }}
        className="mb-4 flex gap-2"
      >
        <input
          type="text"
          value={manualCode}
          onChange={(e) => setManualCode(e.target.value)}
          placeholder="Nhập tay mã (VD: GIAM50K, HETHAN2025, HETLUOT...)"
          className="h-9 flex-1 rounded-lg border border-slate-200 px-3 text-xs uppercase focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="submit"
          className="h-9 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          Áp dụng
        </button>
      </form>

      {loading ? (
        <LoadingSpinner label="Đang tải danh sách mã giảm giá..." />
      ) : list.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">Không có mã giảm giá nào đang mở bán.</p>
      ) : (
        <div className="space-y-2.5">
          {list.map((v) => {
            const isSelected = selectedCode.toUpperCase() === v.code.toUpperCase();
            const discountText =
              v.discount_type === 'FIXED_AMOUNT'
                ? `Giảm ${formatVnd(v.discount_value)}`
                : `Giảm ${v.discount_value}%${v.max_discount ? ` (tối đa ${formatVnd(v.max_discount)})` : ''}`;

            return (
              <div
                key={v.voucher_id}
                className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                  v.is_eligible
                    ? isSelected
                      ? 'border-indigo-600 bg-indigo-50/70'
                      : 'border-slate-200 bg-white hover:border-indigo-300'
                    : 'border-slate-200 bg-slate-50 opacity-70'
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      scope === 'ORDER'
                        ? 'bg-indigo-100 text-indigo-700'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {scope === 'ORDER' ? <Tag className="h-5 w-5" /> : <Truck className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-900">
                        {v.code}
                      </code>
                      <span className="text-xs font-semibold text-indigo-700">{discountText}</span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Đơn tối thiểu {formatVnd(v.min_order_value)} • Còn {v.remaining_uses} lượt • HSD {formatDate(v.end_at)}
                    </p>
                    {!v.is_eligible ? (
                      <p className="mt-1 text-xs font-medium text-rose-600">
                        {v.ineligible_reason === 'MIN_ORDER_NOT_MET'
                          ? `Cần mua thêm ${formatVnd(v.shortfall_amount)} để dùng mã này`
                          : INELIGIBLE_LABEL[v.ineligible_reason ?? ''] ?? 'Không đủ điều kiện áp dụng'}
                      </p>
                    ) : null}
                  </div>
                </div>

                {v.is_eligible ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(v.code);
                      onClose();
                    }}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      isSelected
                        ? 'bg-indigo-600 text-white'
                        : 'border border-indigo-600 text-indigo-700 hover:bg-indigo-50'
                    }`}
                  >
                    {isSelected ? <Check className="h-3.5 w-3.5" /> : null}
                    {isSelected ? 'Đang dùng' : 'Áp dụng'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(v.code);
                      onClose();
                    }}
                    className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                    title="Thử áp để xem thông báo lỗi 422 từ BE (test TC-05)"
                  >
                    Thử mã
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
