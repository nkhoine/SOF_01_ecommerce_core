'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCcw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { usePaymentPolling } from '@/features/payment/hooks/usePaymentPolling';
import { triggerDevMockPay } from '@/features/payment/api';
import { useToast } from '@/components/ToastProvider';
import { formatVnd } from '@/lib/format';
import { OrderStatusBadge, PaymentStatusBadge } from '@/components/StatusBadge';

export function PaymentReturnView() {
  const searchParams = useSearchParams();
  const toast = useToast();

  const orderCode = searchParams.get('order_code') ?? '';
  const queryTxnRef = searchParams.get('txn_ref') ?? '';
  const queryResponseCode = searchParams.get('vnp_ResponseCode');

  const { data, error, attempt, maxAttempts, isPolling, exhausted, restart } =
    usePaymentPolling(orderCode || null);
  const [devTriggering, setDevTriggering] = useState(false);

  const handleDevSendWebhook = async () => {
    if (!queryTxnRef) return;
    setDevTriggering(true);
    try {
      await triggerDevMockPay(queryTxnRef, 'SUCCESS');
      toast.success('Đã bắn Webhook thanh toán SUCCESS', 'Polling sẽ cập nhật trạng thái ngay.');
    } catch (err) {
      toast.error('Không bắn được webhook dev', err instanceof Error ? err.message : undefined);
    } finally {
      setDevTriggering(false);
    }
  };

  if (!orderCode) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12 text-center">
        <p className="text-sm text-slate-600">Không tìm thấy mã đơn hàng trên Return URL.</p>
        <Link href="/orders" className="mt-4 inline-block text-sm font-medium text-indigo-600">
          Xem danh sách đơn hàng
        </Link>
      </main>
    );
  }

  const paymentStatus = data?.payment_status;
  const orderStatus = data?.order_status;

  return (
    <main className="mx-auto max-w-xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-4 flex items-center justify-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-600">
          <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
          BR-05: Không tin Return URL (vnp_ResponseCode={queryResponseCode ?? '—'}) — luôn xác thực qua BE
        </div>

        {error ? (
          <div className="text-center">
            <AlertTriangle className="mx-auto h-12 w-12 text-rose-500" />
            <h1 className="mt-3 text-xl font-bold text-slate-900">Không thể đối soát thanh toán</h1>
            <p className="mt-1 text-sm text-slate-600">{error.message}</p>
            <button
              type="button"
              onClick={restart}
              className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              <RefreshCcw className="h-4 w-4" />
              Thử kiểm tra lại
            </button>
          </div>
        ) : paymentStatus === 'PAID' ? (
          <div className="text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
            <h1 className="mt-3 text-2xl font-bold text-slate-900">Thanh toán thành công!</h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Hệ thống đã xác thực giao dịch cho đơn hàng{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-900">
                {orderCode}
              </code>
              .
            </p>
            {data ? (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <OrderStatusBadge status={data.order_status} />
                <PaymentStatusBadge status={data.payment_status} />
                <span className="text-sm font-bold text-indigo-700">{formatVnd(data.amount)}</span>
              </div>
            ) : null}
          </div>
        ) : orderStatus === 'CANCELLED' ? (
          <div className="text-center">
            <Clock className="mx-auto h-12 w-12 text-slate-500" />
            <h1 className="mt-3 text-xl font-bold text-slate-900">
              Đơn hàng đã hết hạn giữ chỗ 15 phút (EX-02)
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Tồn kho và mã giảm giá đã được hoàn lại. Bạn có thể vào chi tiết đơn để đặt lại.
            </p>
          </div>
        ) : paymentStatus === 'PENDING_VERIFICATION' || isPolling ? (
          <div className="text-center">
            <Loader2 className="mx-auto h-12 w-12 animate-spin text-indigo-600" />
            <h1 className="mt-3 text-xl font-bold text-slate-900">
              Đang xác thực giao dịch với cổng thanh toán...
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              {data?.reconciliation_note ??
                'Đang chờ tín hiệu Webhook/IPN hợp lệ từ máy chủ thanh toán.'}
            </p>

            {!exhausted ? (
              <div className="mt-4">
                <p className="text-xs font-medium text-indigo-700">
                  Lần kiểm tra {attempt} / {maxAttempts} (tự hỏi mỗi 3 giây)
                </p>
                <div className="mx-auto mt-2 h-1.5 w-56 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full bg-indigo-600 transition-all"
                    style={{ width: `${Math.min(100, (attempt / Math.max(1, maxAttempts)) * 100)}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                Đã hết thời gian chờ polling nhanh. Bạn có thể yên tâm đóng trang — Job đối soát chạy mỗi 5 phút sẽ tự động cập nhật đơn hàng <b>{orderCode}</b>.
              </div>
            )}

            {queryTxnRef && process.env.NODE_ENV !== 'production' ? (
              <div className="mt-5 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/70 p-3">
                <p className="text-[11px] text-emerald-900">
                  <b>Demo EX-03:</b> Bấm nút dưới để bắn Webhook đến sau khi đang xoay spinner:
                </p>
                <button
                  type="button"
                  disabled={devTriggering}
                  onClick={handleDevSendWebhook}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <Zap className="h-3.5 w-3.5" />
                  {devTriggering ? 'Đang gửi...' : 'Dev: Kích hoạt Webhook thanh toán ngay'}
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="text-center">
            <AlertTriangle className="mx-auto h-12 w-12 text-amber-500" />
            <h1 className="mt-3 text-xl font-bold text-slate-900">Giao dịch chưa hoàn tất</h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Trạng thái hiện tại: <b>{paymentStatus ?? 'UNPAID'}</b>. Nếu đơn còn trong hạn 15 phút, bạn có thể thử thanh toán lại trong trang chi tiết đơn hàng.
            </p>
          </div>
        )}

        <div className="mt-7 flex flex-wrap justify-center gap-3 border-t border-slate-100 pt-5">
          <Link
            href={`/orders/${encodeURIComponent(orderCode)}`}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Xem chi tiết đơn hàng
          </Link>
          <Link
            href="/orders"
            className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Lịch sử đơn hàng
          </Link>
        </div>
      </div>
    </main>
  );
}
