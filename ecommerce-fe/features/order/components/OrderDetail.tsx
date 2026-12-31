'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  Loader2,
  MapPin,
  RefreshCcw,
  ShoppingCart,
  Truck,
  XCircle,
} from 'lucide-react';
import { cancelOrder, confirmOrderReceived, getOrderDetail } from '@/features/order/api';
import type { OrderDetail } from '@/features/order/types';
import { retryPayment } from '@/features/payment/api';
import { addCartItem } from '@/features/cart/api';
import { useAuth } from '@/features/auth/AuthProvider';
import { useToast } from '@/components/ToastProvider';
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey';
import { useServerCountdown } from '@/hooks/useServerCountdown';
import type { OnlinePaymentMethod } from '@/lib/api-types';
import {
  CANCEL_REASON_OPTIONS,
  ONLINE_PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
} from '@/lib/constants';
import { formatDateTime, formatVariantAttributes, formatVnd } from '@/lib/format';
import { ApiClientError } from '@/lib/http';
import { MoneyText } from '@/components/MoneyText';
import { OrderStatusBadge, PaymentStatusBadge } from '@/components/StatusBadge';
import { ProductImage } from '@/components/ProductImage';
import { Modal } from '@/components/Modal';
import { EmptyState, LoadingSpinner } from '@/components/Feedback';

export function OrderDetailView({ orderCode }: { orderCode: string }) {
  const router = useRouter();
  const { user, refreshCartCount } = useAuth();
  const toast = useToast();
  const { getKey, regenerate } = useIdempotencyKey();

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [serverTimestamp, setServerTimestamp] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [retryProvider, setRetryProvider] = useState<OnlinePaymentMethod>('VNPAY');
  const [retrying, setRetrying] = useState(false);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [reasonCode, setReasonCode] = useState('CHANGE_MIND');
  const [reasonDetail, setReasonDetail] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const [confirming, setConfirming] = useState(false);
  const [reordering, setReordering] = useState(false);

  const loadOrder = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await getOrderDetail(orderCode);
      setOrder(res.data);
      setServerTimestamp(res.meta.timestamp);
      if (ONLINE_PAYMENT_METHODS.includes(res.data.payment_method as OnlinePaymentMethod)) {
        setRetryProvider(res.data.payment_method as OnlinePaymentMethod);
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.push(`/login?next=${encodeURIComponent(`/orders/${orderCode}`)}`);
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Không tải được chi tiết đơn hàng.');
    } finally {
      setLoading(false);
    }
  }, [orderCode, router]);

  useEffect(() => {
    let active = true;
    getOrderDetail(orderCode)
      .then((res) => {
        if (!active) return;
        setOrder(res.data);
        setErrorMsg(null);
        setServerTimestamp(res.meta.timestamp);
        if (ONLINE_PAYMENT_METHODS.includes(res.data.payment_method as OnlinePaymentMethod)) {
          setRetryProvider(res.data.payment_method as OnlinePaymentMethod);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiClientError && err.status === 401) {
          router.push(`/login?next=${encodeURIComponent(`/orders/${orderCode}`)}`);
          return;
        }
        setErrorMsg(err instanceof Error ? err.message : 'Không tải được chi tiết đơn hàng.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderCode, router]);

  const countdown = useServerCountdown(
    order?.order_status === 'PENDING_PAYMENT' ? order.timestamps.payment_expires_at : null,
    serverTimestamp,
    () => {
      void loadOrder();
    }
  );

  const handleRetryPayment = async () => {
    if (!order) return;
    setRetrying(true);
    try {
      const res = await retryPayment(order.order_code, retryProvider);
      const d = res.data;

      if (d.payment_action.type === 'VIETQR') {
        const sepayPayload = {
          order_code: d.order_code,
          txn_ref: d.payment_action.merchant_txn_ref,
          provider: d.payment_action.provider,
          amount: d.total_amount,
          payment_url: d.payment_action.payment_url,
          payment_expires_at: d.payment_expires_at,
          qr_info: d.payment_action.qr_info ?? null,
        };
        sessionStorage.setItem(`sepay_payment_${d.order_code}`, JSON.stringify(sepayPayload));
        router.push(`/checkout/sepay?order_code=${encodeURIComponent(d.order_code)}`);
        return;
      }

      const qs = new URLSearchParams({
        order_code: d.order_code,
        txn_ref: d.payment_action.merchant_txn_ref,
        provider: d.payment_action.provider,
        amount: String(d.total_amount),
        payment_url: d.payment_action.payment_url,
      });
      if (d.payment_expires_at) qs.set('expires_at', d.payment_expires_at);
      router.push(`/checkout/mock-gateway?${qs.toString()}`);
    } catch (err) {
      toast.error('Không tạo lại được phiên thanh toán', err instanceof Error ? err.message : undefined);
      void loadOrder();
    } finally {
      setRetrying(false);
    }
  };

  const handleCancelSubmit = async () => {
    if (!order) return;
    setCancelling(true);
    try {
      const res = await cancelOrder(
        order.order_code,
        { reason_code: reasonCode, reason_detail: reasonDetail.trim() || undefined },
        getKey()
      );
      regenerate();
      setCancelOpen(false);
      setReasonDetail('');

      if (res.data.cancel_mode === 'IMMEDIATE') {
        const refundNote = res.data.refund?.initiated
          ? ` Hoàn tiền ${formatVnd(res.data.refund.amount)} (${res.data.refund.status}).`
          : '';
        toast.success('Đã hủy đơn hàng thành công', `Tồn kho đã giải phóng.${refundNote}`);
      } else {
        toast.info('Đã gửi yêu cầu hủy đơn', res.data.message);
      }
      await loadOrder();
    } catch (err) {
      regenerate();
      toast.error('Không thể hủy đơn hàng', err instanceof Error ? err.message : undefined);
    } finally {
      setCancelling(false);
    }
  };

  const handleConfirmReceived = async () => {
    if (!order) return;
    setConfirming(true);
    try {
      await confirmOrderReceived(order.order_code);
      toast.success('Cảm ơn bạn đã xác nhận nhận hàng!', 'Đơn hàng đã chuyển COMPLETED.');
      await loadOrder();
    } catch (err) {
      toast.error('Không thể xác nhận', err instanceof Error ? err.message : undefined);
    } finally {
      setConfirming(false);
    }
  };

  const handleReorder = async () => {
    if (!order) return;
    setReordering(true);
    let added = 0;
    for (const item of order.items) {
      try {
        await addCartItem(item.sku_id, item.quantity);
        added += 1;
      } catch {
        // Bỏ qua SKU hết hàng
      }
    }
    await refreshCartCount();
    setReordering(false);
    toast.info(`Đã thêm ${added}/${order.items.length} sản phẩm vào giỏ hàng`);
    router.push('/cart');
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8">
        <LoadingSpinner label="Đang tải chi tiết đơn hàng..." />
      </main>
    );
  }

  if (errorMsg || !order) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10">
        <EmptyState
          title="Không xem được đơn hàng"
          description={errorMsg ?? undefined}
          action={
            <Link
              href="/orders"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
            >
              Về danh sách đơn
            </Link>
          }
        />
      </main>
    );
  }

  const isBuyer = user?.role === 'BUYER';
  const isPaymentTimeout =
    order.order_status === 'CANCELLED' &&
    order.status_histories.some((h) => h.reason === 'PAYMENT_TIMEOUT');

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href={user && user.role !== 'BUYER' ? '/wms' : '/orders'}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Quay lại danh sách
        </Link>

        <button
          type="button"
          onClick={() => void loadOrder()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCcw className="h-3.5 w-3.5" />
          Làm mới
        </button>
      </div>

      {/* Header */}
      <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">Mã đơn hàng</p>
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <h1 className="font-mono text-xl font-bold text-slate-900">{order.order_code}</h1>
              <OrderStatusBadge status={order.order_status} />
              <PaymentStatusBadge status={order.payment_status} />
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Đặt lúc {formatDateTime(order.timestamps.created_at)} • Phương thức:{' '}
              <b>{PAYMENT_METHOD_LABELS[order.payment_method] ?? order.payment_method}</b>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {isBuyer && (order.permissions.can_cancel_directly || order.permissions.can_request_cancel) ? (
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
              >
                <XCircle className="h-4 w-4" />
                {order.permissions.can_cancel_directly ? 'Hủy đơn hàng' : 'Yêu cầu hủy đơn'}
              </button>
            ) : null}

            {isBuyer && order.permissions.can_confirm_received ? (
              <button
                type="button"
                disabled={confirming}
                onClick={handleConfirmReceived}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                {confirming ? 'Đang xử lý...' : 'Đã nhận được hàng'}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Banners ngoại lệ */}
      <div className="mb-5 space-y-3">
        {isBuyer && order.order_status === 'PENDING_PAYMENT' && order.permissions.can_retry_payment ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div>
                  <p className="text-sm font-bold text-amber-950">
                    Đơn hàng đang chờ thanh toán — còn lại{' '}
                    <span className="font-mono text-base">{countdown.formatted}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-amber-800">
                    Tồn kho đang được giữ chỗ đến {formatDateTime(order.timestamps.payment_expires_at)}. Quá hạn đơn sẽ tự hủy (EX-02).
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={retryProvider}
                  onChange={(e) => setRetryProvider(e.target.value as OnlinePaymentMethod)}
                  className="h-9 rounded-lg border border-amber-300 bg-white px-2.5 text-xs font-medium text-slate-800"
                >
                  {ONLINE_PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={retrying}
                  onClick={handleRetryPayment}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-700 px-4 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60"
                >
                  {retrying ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CreditCard className="h-3.5 w-3.5" />
                  )}
                  Thanh toán ngay
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {isPaymentTimeout ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-300 bg-slate-100 p-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Đơn hàng đã hết hạn thanh toán 15 phút (EX-02)
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Toàn bộ tồn kho giữ chỗ và mã giảm giá (nếu có) đã được hoàn lại.
              </p>
            </div>
            {isBuyer ? (
              <button
                type="button"
                disabled={reordering}
                onClick={handleReorder}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                {reordering ? 'Đang thêm...' : 'Đặt lại vào giỏ hàng'}
              </button>
            ) : null}
          </div>
        ) : null}

        {order.has_payment_conflict ? (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-rose-950">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div className="text-xs leading-relaxed">
                <p className="text-sm font-bold">
                  Phát hiện xung đột thanh toán đến trễ (EX-04)
                </p>
                {order.order_status === 'PAID' ? (
                  <p className="mt-1">
                    Khoản thanh toán đến sau khi đơn vừa hết hạn nhưng kho vẫn còn đủ hàng → hệ thống đã tự động khôi phục đơn sang <b>PAID (ORDER_RESTORED)</b>.
                  </p>
                ) : (
                  <p className="mt-1">
                    Khoản thanh toán đến sau khi đơn đã hủy và kho đã hết hàng → hệ thống đã kích hoạt hoàn tiền tự động (<b>AUTO_REFUND_INITIATED</b>). Dự kiến 1–3 ngày làm việc (Ví) hoặc 5–14 ngày làm việc (Thẻ).
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : null}

        {order.order_status === 'FAILED_DELIVERY' ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
            <p className="text-sm font-bold">Giao hàng thất bại tối đa 3/3 lần (EX-07)</p>
            <p className="mt-1">
              {order.refund_policy_note ??
                'Kiện hàng đang chuyển hoàn về kho. Tiền thanh toán trước sẽ được hoàn sau khi kho xác nhận nhập hoàn.'}
            </p>
          </div>
        ) : null}

        {order.cancel_request_status === 'PENDING_APPROVAL' ? (
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-xs text-indigo-900">
            <p className="font-semibold">
              Yêu cầu hủy đơn đang chờ bộ phận Kho / Người bán phê duyệt (BR-07).
            </p>
            {order.cancel_reason ? <p className="mt-0.5">Lý do: {order.cancel_reason}</p> : null}
          </div>
        ) : order.cancel_request_status === 'REJECTED' ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
            Yêu cầu hủy đơn của bạn đã bị bộ phận Kho từ chối. Đơn hàng tiếp tục được xử lý.
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {/* Danh sách sản phẩm */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">
              Sản phẩm (Price Snapshot — BR-03)
            </h2>
            <div className="divide-y divide-slate-100">
              {order.items.map((item) => (
                <div key={item.item_id} className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-100">
                    <ProductImage
                      src={item.image_snapshot}
                      alt={item.product_name_snapshot}
                      seed={item.sku_id}
                      className="h-16 w-16"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {item.product_name_snapshot}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatVariantAttributes(item.variant_snapshot)} • SL: {item.quantity}
                    </p>
                  </div>
                  <div className="text-right">
                    <MoneyText
                      amount={item.unit_price}
                      originalAmount={item.original_price}
                      className="text-sm font-semibold text-slate-900"
                    />
                    <p className="text-xs text-slate-500">Thành tiền: {formatVnd(item.line_total)}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Giao dịch thanh toán & hoàn tiền */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">
              Giao dịch thanh toán &amp; hoàn tiền
            </h2>
            {order.payment_transactions.length === 0 ? (
              <p className="text-xs text-slate-500">Chưa có bản ghi giao dịch nào.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-3 font-semibold">Mã giao dịch</th>
                      <th className="py-2 pr-3 font-semibold">Loại</th>
                      <th className="py-2 pr-3 font-semibold">Cổng</th>
                      <th className="py-2 pr-3 font-semibold">Trạng thái</th>
                      <th className="py-2 text-right font-semibold">Số tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {order.payment_transactions.map((t) => (
                      <tr key={t.merchant_txn_ref}>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-800">
                          {t.merchant_txn_ref}
                        </td>
                        <td className="py-2.5 pr-3 font-medium">{t.txn_type}</td>
                        <td className="py-2.5 pr-3">{t.provider}</td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              t.status === 'SUCCESS'
                                ? 'bg-emerald-50 text-emerald-700'
                                : t.status === 'PENDING'
                                ? 'bg-amber-50 text-amber-700'
                                : t.status === 'CONFLICT'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-semibold text-slate-900">
                          {formatVnd(t.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Lịch sử trạng thái */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
              <History className="h-4 w-4 text-indigo-600" />
              Nhật ký trạng thái bất biến (Audit Trail)
            </h2>
            <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
              {order.status_histories.map((h, i) => (
                <li key={i} className="relative text-xs">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-indigo-600" />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {h.from_status ? `${h.from_status} → ` : ''}
                      {h.to_status}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {h.actor_type}
                    </span>
                    <span className="text-slate-400">{formatDateTime(h.created_at)}</span>
                  </div>
                  {h.reason ? <p className="mt-0.5 text-slate-600">{h.reason}</p> : null}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-5 lg:col-span-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
              <MapPin className="h-4 w-4 text-indigo-600" />
              Địa chỉ nhận hàng
            </h2>
            <p className="text-sm font-semibold text-slate-900">
              {order.shipping_address_snapshot.recipient_name}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">{order.shipping_address_snapshot.phone}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {order.shipping_address_snapshot.full_address ||
                order.shipping_address_snapshot.street_address}
            </p>
            {order.shipping_address_snapshot.note ? (
              <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                Ghi chú: {order.shipping_address_snapshot.note}
              </p>
            ) : null}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Truck className="h-4 w-4 text-indigo-600" />
              Vận chuyển (3PL)
            </h2>
            <div className="space-y-1.5 text-xs text-slate-600">
              <p>
                Hãng: <b className="text-slate-900">{order.shipping.carrier_code ?? '—'}</b>
              </p>
              <p>
                Mã vận đơn:{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-900">
                  {order.shipping.tracking_code ?? 'Chưa tạo'}
                </code>
              </p>
              <p>
                Số lần giao thất bại:{' '}
                <b className="text-slate-900">
                  {order.shipping.delivery_attempts} / {order.shipping.max_delivery_attempts}
                </b>
              </p>
              {order.shipping.pod_url ? (
                <a
                  href={order.shipping.pod_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-block font-medium text-indigo-600 hover:underline"
                >
                  Xem bằng chứng giao hàng (POD) ↗
                </a>
              ) : null}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">Tổng kết tiền hàng</h2>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Tạm tính</span>
                <span>{formatVnd(order.pricing.subtotal)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Giảm giá sản phẩm</span>
                <span>−{formatVnd(order.pricing.product_discount_amount)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Voucher đơn hàng</span>
                <span>−{formatVnd(order.pricing.order_voucher_discount)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Phí vận chuyển</span>
                <span>{formatVnd(order.pricing.shipping_fee)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Giảm phí ship</span>
                <span>−{formatVnd(order.pricing.shipping_voucher_discount)}</span>
              </div>
              <div className="flex items-baseline justify-between border-t border-slate-200 pt-2.5">
                <span className="text-sm font-semibold text-slate-900">Tổng thanh toán</span>
                <span className="text-lg font-bold text-indigo-700">
                  {formatVnd(order.pricing.total_amount)}
                </span>
              </div>
            </div>
          </section>
        </aside>
      </div>

      {/* Modal Hủy đơn */}
      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={
          order.permissions.can_cancel_directly
            ? 'Xác nhận hủy đơn hàng'
            : 'Gửi yêu cầu hủy đơn (BR-07)'
        }
        subtitle={
          order.permissions.can_cancel_directly
            ? 'Đơn sẽ được hủy ngay và giải phóng tồn kho. Nếu đã thanh toán online sẽ tự động khởi tạo hoàn tiền.'
            : 'Đơn đang được chuẩn bị/giao vận nên yêu cầu hủy sẽ cần bộ phận Kho phê duyệt.'
        }
        footer={
          <>
            <button
              type="button"
              disabled={cancelling}
              onClick={() => setCancelOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={cancelling}
              onClick={handleCancelSubmit}
              className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {cancelling ? 'Đang gửi...' : 'Xác nhận hủy'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Lý do hủy</label>
            <select
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-indigo-500 focus:outline-none"
            >
              {CANCEL_REASON_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Chi tiết thêm (tùy chọn)
            </label>
            <textarea
              rows={3}
              maxLength={300}
              value={reasonDetail}
              onChange={(e) => setReasonDetail(e.target.value)}
              placeholder="Ghi chú thêm lý do hủy đơn..."
              className="w-full rounded-lg border border-slate-200 p-2.5 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      </Modal>
    </main>
  );
}
