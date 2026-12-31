'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import { usePaymentPolling } from '@/features/payment/hooks/usePaymentPolling';
import type { PaymentQrInfo } from '@/features/payment/types';
import { useServerCountdown } from '@/hooks/useServerCountdown';
import { useToast } from '@/components/ToastProvider';
import { formatVnd } from '@/lib/format';

interface StoredSePayPayload {
  order_code: string;
  txn_ref: string;
  provider: string;
  amount: number;
  payment_url: string;
  payment_expires_at: string | null;
  qr_info: PaymentQrInfo | null;
}

export function SePayQrView() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();

  const orderCode = params.get('order_code') ?? '';
  const [payload, setPayload] = useState<StoredSePayPayload | null>(null);
  const [qrError, setQrError] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!orderCode) return;
    try {
      const raw = sessionStorage.getItem(`sepay_payment_${orderCode}`);
      if (raw) {
        setPayload(JSON.parse(raw) as StoredSePayPayload);
      }
    } catch {
      setPayload(null);
    }
  }, [orderCode]);

  const { data: pollData, error: pollError, isPolling, exhausted, restart } = usePaymentPolling(orderCode || null);
  const expiresAt = pollData?.payment_expires_at ?? payload?.payment_expires_at ?? null;
  const countdown = useServerCountdown(expiresAt);

  const isPaid =
    pollData?.payment_status === 'PAID' || pollData?.order_status === 'PAID';
  const isCancelled = pollData?.order_status === 'CANCELLED';
  const isExpired = countdown.isExpired || isCancelled;

  // Giữ polling tự động liên tục cho đến khi thanh toán thành công hoặc hết giờ (tự phục hồi cả khi gặp lỗi mạng tạm thời)
  useEffect(() => {
    if ((!exhausted && !pollError) || isPaid || isExpired) return;
    const timer = window.setTimeout(() => {
      restart();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [exhausted, pollError, isPaid, isExpired, restart]);

  useEffect(() => {
    if (!isPaid || !orderCode) return;
    const timer = window.setTimeout(() => {
      router.push(`/orders/${encodeURIComponent(orderCode)}`);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [isPaid, orderCode, router]);

  const handleCopy = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success(`Đã copy ${label}`, value);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      toast.warning('Không thể copy tự động', 'Vui lòng bôi đen và copy thủ công.');
    }
  };

  if (!orderCode) {
    return (
      <main className="mx-auto max-w-xl px-4 py-12 text-center">
        <p className="text-sm text-slate-600">Không tìm thấy mã đơn hàng.</p>
        <Link
          href="/orders"
          className="mt-4 inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Xem đơn mua
        </Link>
      </main>
    );
  }

  const amount = pollData?.amount ?? payload?.amount ?? payload?.qr_info?.amount ?? 0;
  const qrInfo = payload?.qr_info;
  const content = qrInfo?.content || orderCode;
  const paymentUrl = payload?.payment_url ?? '';

  if (isPaid) {
    return (
      <main className="mx-auto max-w-lg px-4 py-12">
        <div className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Thanh toán thành công!</h1>
          <p className="mt-2 text-sm text-slate-600">
            Đơn hàng <b className="font-mono text-slate-900">{orderCode}</b> đã được xác nhận thanh toán.
            Đang chuyển tới trang chi tiết đơn hàng...
          </p>
          <Link
            href={`/orders/${encodeURIComponent(orderCode)}`}
            className="mt-6 inline-flex rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Xem đơn hàng ngay
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-300">
                SePay • Chuyển khoản VietQR
              </p>
              <h1 className="text-base font-bold">Quét mã để thanh toán đơn {orderCode}</h1>
            </div>
          </div>

          {expiresAt && !isExpired ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-300">
              <Clock className="h-3.5 w-3.5" />
              {countdown.formatted}
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-6 p-6 md:grid-cols-12">
          {/* Cột mã QR */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 p-5 md:col-span-5">
            {isExpired ? (
              <div className="py-10 text-center">
                <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-rose-500" />
                <p className="text-sm font-semibold text-slate-900">Đơn hàng đã hết hạn</p>
                <p className="mt-1 text-xs text-slate-500">
                  Vui lòng quay lại đơn hàng để kiểm tra hoặc đặt lại.
                </p>
              </div>
            ) : paymentUrl && !qrError ? (
              <img
                src={paymentUrl}
                alt="VietQR SePay"
                onError={() => setQrError(true)}
                className="h-64 w-64 rounded-xl border border-slate-200 bg-white object-contain p-2"
              />
            ) : (
              <div className="flex h-64 w-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-4 text-center">
                <QrCode className="mb-2 h-10 w-10 text-slate-400" />
                <p className="text-xs text-slate-500">
                  Không tải được ảnh VietQR. Bạn có thể chuyển khoản thủ công theo thông tin bên cạnh.
                </p>
              </div>
            )}

            <div className="mt-4 flex items-center gap-2 text-xs text-slate-600">
              {isPolling ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                  Đang chờ xác nhận chuyển khoản...
                </>
              ) : exhausted && !isExpired ? (
                <button
                  type="button"
                  onClick={restart}
                  className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:text-indigo-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Kiểm tra lại trạng thái
                </button>
              ) : null}
            </div>
          </div>

          {/* Cột thông tin chuyển khoản */}
          <div className="flex flex-col justify-between space-y-4 md:col-span-7">
            <div className="space-y-3">
              <div className="rounded-xl bg-indigo-50/70 px-4 py-3">
                <p className="text-xs font-medium text-indigo-700">Số tiền cần chuyển</p>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <p className="text-2xl font-extrabold text-indigo-700">{formatVnd(amount)}</p>
                  <button
                    type="button"
                    onClick={() => void handleCopy('amount', String(amount), 'số tiền')}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  >
                    {copiedKey === 'amount' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy
                  </button>
                </div>
              </div>

              <InfoRow
                label="Ngân hàng"
                value={qrInfo?.bank_code || 'MB'}
                copyKey="bank"
                copiedKey={copiedKey}
                onCopy={handleCopy}
              />
              <InfoRow
                label="Số tài khoản"
                value={qrInfo?.account_number || 'Xem trên mã QR'}
                copyKey="account"
                copiedKey={copiedKey}
                onCopy={handleCopy}
                mono
              />
              <InfoRow
                label="Tên chủ tài khoản"
                value={qrInfo?.account_name || 'NGUYEN VAN A'}
                copyKey="name"
                copiedKey={copiedKey}
                onCopy={handleCopy}
              />
              <InfoRow
                label="Nội dung chuyển khoản (Bắt buộc)"
                value={content}
                copyKey="content"
                copiedKey={copiedKey}
                onCopy={handleCopy}
                mono
                highlight
              />
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              <b>Lưu ý quan trọng:</b> Vui lòng giữ nguyên chính xác <b>nội dung chuyển khoản</b>{' '}
              (<code className="font-mono font-semibold">{content}</code>) và đúng số tiền để hệ thống tự động xác nhận đơn hàng.
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <Link
                href={`/orders/${encodeURIComponent(orderCode)}`}
                className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
              >
                Xem chi tiết đơn hàng →
              </Link>
              {!isExpired ? (
                <button
                  type="button"
                  onClick={restart}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Tôi đã chuyển khoản
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

function InfoRow({
  label,
  value,
  copyKey,
  copiedKey,
  onCopy,
  mono = false,
  highlight = false,
}: {
  label: string;
  value: string;
  copyKey: string;
  copiedKey: string | null;
  onCopy: (key: string, value: string, label: string) => Promise<void>;
  mono?: boolean;
  highlight?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
        highlight ? 'border-indigo-300 bg-indigo-50/40' : 'border-slate-200 bg-white'
      }`}
    >
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-slate-500">{label}</p>
        <p
          className={`truncate text-sm font-semibold text-slate-900 ${
            mono ? 'font-mono' : ''
          }`}
        >
          {value}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void onCopy(copyKey, value, label.toLowerCase())}
        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
      >
        {copiedKey === copyKey ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-600" />
            Đã copy
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" />
            Copy
          </>
        )}
      </button>
    </div>
  );
}
