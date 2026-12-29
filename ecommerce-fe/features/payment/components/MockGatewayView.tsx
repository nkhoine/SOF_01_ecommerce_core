'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { triggerDevMockPay } from '@/features/payment/api';
import { useServerCountdown } from '@/hooks/useServerCountdown';
import { useToast } from '@/components/ToastProvider';
import { formatVnd } from '@/lib/format';
import { ApiClientError } from '@/lib/http';

export function MockGatewayView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const orderCode = searchParams.get('order_code') ?? '';
  const txnRef = searchParams.get('txn_ref') ?? '';
  const provider = (searchParams.get('provider') ?? 'VNPAY').toUpperCase();
  const amount = Number(searchParams.get('amount') ?? 0);
  const expiresAt = searchParams.get('expires_at');
  const paymentUrl = searchParams.get('payment_url') ?? '';

  const [busyAction, setBusyAction] = useState<'SUCCESS' | 'FAILED' | 'LATE' | null>(null);
  const countdown = useServerCountdown(expiresAt);

  const goReturn = (responseCode: string, includeTxnRef = false) => {
    const qs = new URLSearchParams({
      order_code: orderCode,
      vnp_ResponseCode: responseCode,
    });
    if (includeTxnRef && txnRef) {
      qs.set('txn_ref', txnRef);
      qs.set('provider', provider);
    }
    router.push(`/checkout/return?${qs.toString()}`);
  };

  const handleSimulate = async (status: 'SUCCESS' | 'FAILED') => {
    if (!txnRef) return;
    setBusyAction(status);
    try {
      await triggerDevMockPay(txnRef, status);
      toast.info(
        status === 'SUCCESS'
          ? 'Đã bắn Webhook thanh toán SUCCESS'
          : 'Đã bắn Webhook thanh toán FAILED'
      );
      goReturn(status === 'SUCCESS' ? '00' : '24', false);
    } catch (err) {
      setBusyAction(null);
      toast.error(
        'Mô phỏng webhook thất bại',
        err instanceof ApiClientError ? err.message : 'Vui lòng kiểm tra BE APP_ENV=local.'
      );
    }
  };

  const handleSimulateSlowNetwork = () => {
    setBusyAction('LATE');
    toast.info('Chuyển về Return URL mà chưa bắn Webhook (test EX-03 & BR-05)');
    goReturn('00', true);
  };

  if (!orderCode || !txnRef) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12 text-center">
        <p className="text-sm text-slate-600">Thiếu thông tin giao dịch thanh toán.</p>
        <Link href="/orders" className="mt-4 inline-block text-sm font-medium text-indigo-600">
          Về danh sách đơn hàng
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-5 text-white">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
                <CreditCard className="h-5 w-5" />
              </span>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-indigo-200">
                  Local Dev Sandbox Simulator
                </p>
                <h1 className="text-lg font-bold">Cổng thanh toán {provider}</h1>
              </div>
            </div>
            {countdown.hasCountdown ? (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-semibold text-amber-200">
                <Clock className="h-3.5 w-3.5" />
                {countdown.formatted}
              </div>
            ) : null}
          </div>
        </div>

        <div className="p-6">
          <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-slate-500">Mã đơn hàng</p>
              <code className="font-mono font-semibold text-slate-900">{orderCode}</code>
            </div>
            <div>
              <p className="text-xs text-slate-500">Mã giao dịch (merchant_txn_ref)</p>
              <code className="font-mono text-xs font-semibold text-slate-800">{txnRef}</code>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs text-slate-500">Số tiền thanh toán</p>
              <p className="text-3xl font-bold text-indigo-700">{formatVnd(amount)}</p>
            </div>
          </div>

          <div className="mt-6 space-y-3">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => handleSimulate('SUCCESS')}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {busyAction === 'SUCCESS' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Thanh toán thành công (Bắn Webhook HMAC chuẩn)
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => handleSimulate('FAILED')}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 transition hover:bg-rose-100 disabled:opacity-60"
            >
              {busyAction === 'FAILED' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              Hủy / Thanh toán thất bại tại cổng
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleSimulateSlowNetwork}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60"
            >
              <WifiOff className="h-4 w-4" />
              Giả lập rớt mạng / Webhook đến chậm (Test EX-03 &amp; BR-05)
            </button>
          </div>

          {paymentUrl ? (
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-semibold text-slate-600">
                URL sandbox gốc BE trả về (tham khảo):
              </p>
              <p className="mt-1 break-all font-mono text-[11px] text-slate-500">{paymentUrl}</p>
            </div>
          ) : null}

          <div className="mt-5 text-center">
            <Link
              href={`/orders/${encodeURIComponent(orderCode)}`}
              className="text-xs font-medium text-slate-500 hover:text-indigo-600"
            >
              Bỏ qua, xem chi tiết đơn hàng →
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
