'use client';

import { AlertTriangle, ArrowRight, RefreshCcw } from 'lucide-react';
import type { Ex01OutOfStockDetails, Ex05PriceChangedDetails } from '@/lib/api-types';
import { formatVnd } from '@/lib/format';
import { Modal } from '@/components/Modal';
import { ProductImage } from '@/components/ProductImage';

export function Ex01OutOfStockModal({
  details,
  onClose,
  onApplyFixes,
}: {
  details: Ex01OutOfStockDetails | null;
  onClose: () => void;
  onApplyFixes: (items: Ex01OutOfStockDetails['items']) => void;
}) {
  const items = details?.items ?? [];

  return (
    <Modal
      open={details !== null}
      onClose={onClose}
      title="Sản phẩm không đủ tồn kho (EX-01)"
      subtitle="Một số mặt hàng vừa hết hoặc không đủ số lượng khi tạo đơn. Vui lòng cập nhật lại."
      maxWidthClass="max-w-xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            onClick={() => onApplyFixes(items)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Cập nhật số lượng &amp; Tính lại giá
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {items.map((item) => {
          const isOut = item.available_qty <= 0;
          return (
            <div
              key={item.sku_id}
              className={`flex items-center gap-3 rounded-xl border p-3 ${
                isOut
                  ? 'border-slate-200 bg-slate-100 opacity-75'
                  : 'border-amber-200 bg-amber-50/60'
              }`}
            >
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
                <ProductImage
                  src={item.image_url}
                  alt={item.product_name ?? `SKU ${item.sku_id}`}
                  seed={item.sku_id}
                  className="h-14 w-14"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {item.product_name ?? `SKU #${item.sku_id}`}
                </p>
                <p className="text-xs text-slate-600">
                  {item.variant_text ? `${item.variant_text} • ` : ''}
                  Yêu cầu: <b>{item.requested_qty}</b> • Tồn còn lại: <b>{item.available_qty}</b>
                </p>
                <p
                  className={`mt-1 inline-flex items-center gap-1 text-[11px] font-semibold ${
                    isOut ? 'text-rose-700' : 'text-amber-800'
                  }`}
                >
                  <AlertTriangle className="h-3 w-3" />
                  {isOut
                    ? 'Sẽ xóa khỏi đơn khi bấm cập nhật'
                    : `Sẽ giảm về ${item.available_qty} sản phẩm`}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

export function Ex05PriceChangedModal({
  details,
  submitting,
  onClose,
  onConfirmNewPrices,
}: {
  details: Ex05PriceChangedDetails | null;
  submitting: boolean;
  onClose: () => void;
  onConfirmNewPrices: (details: Ex05PriceChangedDetails) => void;
}) {
  if (!details) return null;

  const shippingChanged =
    details.shipping_fee_diff.old_shipping_fee !== details.shipping_fee_diff.new_shipping_fee;

  return (
    <Modal
      open={details !== null}
      onClose={onClose}
      title="Giá bán vừa được cập nhật (EX-05)"
      subtitle="Hệ thống phát hiện chênh lệch giá so với lúc bạn xem trước. Vui lòng xác nhận mức giá mới."
      maxWidthClass="max-w-xl"
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Xem lại đơn
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => onConfirmNewPrices(details)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <RefreshCcw className="h-3.5 w-3.5" />
            {submitting ? 'Đang đặt lại...' : 'Đồng ý giá mới & Đặt hàng'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {details.price_diffs.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 font-semibold">Sản phẩm</th>
                  <th className="px-3 py-2 text-right font-semibold">SL</th>
                  <th className="px-3 py-2 text-right font-semibold">Giá cũ</th>
                  <th className="px-3 py-2 text-right font-semibold">Giá mới</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {details.price_diffs.map((diff) => (
                  <tr key={diff.sku_id}>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900">{diff.product_name}</p>
                      <p className="text-[11px] text-slate-500">{diff.variant_text}</p>
                    </td>
                    <td className="px-3 py-2.5 text-right">{diff.quantity}</td>
                    <td className="px-3 py-2.5 text-right text-slate-400 line-through">
                      {formatVnd(diff.old_price)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-indigo-700">
                      {formatVnd(diff.new_price)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {shippingChanged ? (
          <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs">
            <span className="font-medium text-amber-900">Phí vận chuyển thay đổi</span>
            <span>
              <span className="mr-2 text-slate-400 line-through">
                {formatVnd(details.shipping_fee_diff.old_shipping_fee)}
              </span>
              <span className="font-bold text-amber-900">
                {formatVnd(details.shipping_fee_diff.new_shipping_fee)}
              </span>
            </span>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-sm">
          <div>
            <p className="text-xs text-slate-500">Tổng tiền cũ</p>
            <p className="mt-0.5 font-semibold text-slate-500 line-through">
              {formatVnd(details.client_expected_total)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">Tổng tiền mới</p>
            <p className="mt-0.5 text-lg font-bold text-indigo-700">
              {formatVnd(details.recalculated_total)}
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}
