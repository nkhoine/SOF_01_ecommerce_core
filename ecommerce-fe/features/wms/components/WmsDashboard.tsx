'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eye,
  LayoutGrid,
  Package,
  PackageCheck,
  RefreshCcw,
  RotateCcw,
  Search,
  Send,
  Tag,
  Truck,
  Undo2,
  Users,
  Warehouse,
} from 'lucide-react';
import {
  confirmWmsOrder,
  confirmWmsReturnStock,
  createAdminRefund,
  decideWmsCancelRequest,
  listWmsOrders,
  simulate3plEvent,
} from '@/features/wms/api';
import { listOrders } from '@/features/order/api';
import { ProductManager } from '@/features/wms/components/ProductManager';
import { CategoryManager } from '@/features/wms/components/CategoryManager';
import { VoucherManager } from '@/features/wms/components/VoucherManager';
import { UserManager } from '@/features/wms/components/UserManager';
import type { WmsOrderItem } from '@/features/wms/types';
import { useAuth } from '@/features/auth/AuthProvider';
import { useToast } from '@/components/ToastProvider';
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey';
import type { ApiPagination } from '@/lib/api-types';
import { formatDateTime, formatVnd } from '@/lib/format';
import { ApiClientError } from '@/lib/http';
import { OrderStatusBadge, PaymentStatusBadge } from '@/components/StatusBadge';
import { Pagination } from '@/components/Pagination';
import { Modal } from '@/components/Modal';
import { EmptyState, LoadingSpinner } from '@/components/Feedback';

type WmsTab =
  | 'ALL'
  | 'READY_TO_CONFIRM'
  | 'CANCEL_REQUESTS'
  | 'PROCESSING'
  | 'SHIPPING'
  | 'RETURN_PENDING'
  | 'CONFLICT'
  | 'SKU_IMAGES'
  | 'CATEGORIES'
  | 'VOUCHERS'
  | 'USERS';

const WMS_TABS: Array<{ key: WmsTab; label: string; roles?: string[] }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'READY_TO_CONFIRM', label: 'Chờ xác nhận & đóng gói' },
  { key: 'CANCEL_REQUESTS', label: 'Yêu cầu hủy chờ duyệt' },
  { key: 'PROCESSING', label: 'Đang chuẩn bị' },
  { key: 'SHIPPING', label: 'Đang giao hàng' },
  { key: 'RETURN_PENDING', label: 'Chờ nhập hoàn kho' },
  { key: 'CONFLICT', label: 'Xung đột TT (EX-04)', roles: ['WAREHOUSE', 'ADMIN'] },
  { key: 'SKU_IMAGES', label: 'Quản lý sản phẩm & ảnh', roles: ['SELLER', 'ADMIN'] },
  { key: 'CATEGORIES', label: 'Danh mục', roles: ['SELLER', 'ADMIN'] },
  { key: 'VOUCHERS', label: 'Quản lý Voucher', roles: ['SELLER', 'ADMIN'] },
  { key: 'USERS', label: 'Người dùng & COD', roles: ['ADMIN'] },
];

export function WmsDashboard() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const toast = useToast();
  const { getKey, regenerate } = useIdempotencyKey();

  const [tab, setTab] = useState<WmsTab>('ALL');
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<WmsOrderItem[]>([]);
  const [pagination, setPagination] = useState<ApiPagination | null>(null);
  const [loading, setLoading] = useState(true);

  const [confirmTarget, setConfirmTarget] = useState<WmsOrderItem | null>(null);
  const [warehouseId, setWarehouseId] = useState('WH-HCM-01');
  const [pickupShift, setPickupShift] = useState('AFTERNOON');
  const [weightGrams, setWeightGrams] = useState(500);
  const [confirmNote, setConfirmNote] = useState('');

  const [cancelTarget, setCancelTarget] = useState<WmsOrderItem | null>(null);
  const [cancelDecision, setCancelDecision] = useState<'APPROVED' | 'REJECTED'>('APPROVED');
  const [cancelReason, setCancelReason] = useState('Chưa bàn giao tài xế 3PL, đồng ý hủy');

  const [returnTarget, setReturnTarget] = useState<WmsOrderItem | null>(null);
  const [returnCondition, setReturnCondition] = useState<'INTACT' | 'DAMAGED' | 'LOST'>('INTACT');
  const [returnNote, setReturnNote] = useState('Kiện hàng còn nguyên niêm phong');

  const [refundTarget, setRefundTarget] = useState<WmsOrderItem | null>(null);
  const [refundAmount, setRefundAmount] = useState(0);
  const [refundReason, setRefundReason] = useState('Hoàn tiền thủ công xử lý tranh chấp');

  const [simTarget, setSimTarget] = useState<WmsOrderItem | null>(null);
  const [busy, setBusy] = useState(false);

  const isAdmin = user?.role === 'ADMIN';
  const canReturnStock = user?.role === 'WAREHOUSE' || user?.role === 'ADMIN';

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'CONFLICT') {
        const res = await listOrders({
          has_payment_conflict: '1',
          keyword: appliedKeyword || undefined,
          page,
          page_size: 12,
        });
        setItems(
          res.data.items.map((o) => ({
            order_code: o.order_code,
            order_status: o.order_status,
            payment_status: o.payment_status,
            payment_method: o.payment_method,
            total_amount: o.total_amount,
            carrier_code: o.carrier_code,
            tracking_code: o.tracking_code,
            delivery_attempts: 0,
            cancel_request_status: o.cancel_request_status,
            has_payment_conflict: o.has_payment_conflict,
            created_at: o.created_at,
          }))
        );
        setPagination(res.meta.pagination ?? null);
        return;
      }

      const params: Parameters<typeof listWmsOrders>[0] = {
        keyword: appliedKeyword || undefined,
        page,
        page_size: 12,
      };
      if (tab === 'READY_TO_CONFIRM') params.status = 'PAID,PENDING_CONFIRMATION';
      else if (tab === 'CANCEL_REQUESTS') params.cancel_request_status = 'PENDING_APPROVAL';
      else if (tab === 'PROCESSING') params.status = 'PROCESSING';
      else if (tab === 'SHIPPING') params.status = 'SHIPPING';
      else if (tab === 'RETURN_PENDING') params.status = 'FAILED_DELIVERY,CANCELLED';

      const res = await listWmsOrders(params);
      setItems(res.data.items);
      setPagination(res.meta.pagination ?? null);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        router.push('/login?next=/wms');
        return;
      }
      toast.error('Không tải được danh sách đơn kho', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [tab, appliedKeyword, page, router, toast]);

  useEffect(() => {
    if (
      tab === 'SKU_IMAGES' ||
      tab === 'VOUCHERS' ||
      tab === 'USERS' ||
      authLoading ||
      !user ||
      !['WAREHOUSE', 'SELLER', 'ADMIN'].includes(user.role)
    ) {
      return;
    }
    let active = true;
    const run = async () => {
      await Promise.resolve();
      if (active) {
        await loadOrders();
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [tab, authLoading, user, loadOrders]);

  const handleConfirmOrder = async () => {
    if (!confirmTarget) return;
    setBusy(true);
    try {
      const res = await confirmWmsOrder(
        confirmTarget.order_code,
        {
          warehouse_id: warehouseId.trim(),
          pickup_shift: pickupShift,
          package_weight_grams: Math.max(100, Number(weightGrams) || 500),
          note: confirmNote.trim() || undefined,
        },
        getKey()
      );
      regenerate();
      setConfirmTarget(null);
      setConfirmNote('');
      toast.success(
        `Đã xác nhận & tạo vận đơn ${res.data.tracking_code}`,
        `Đơn ${res.data.order_code} chuyển PROCESSING.`
      );
      await loadOrders();
    } catch (err) {
      regenerate();
      toast.error('Xác nhận đơn thất bại', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleCancelDecision = async () => {
    if (!cancelTarget) return;
    setBusy(true);
    try {
      const res = await decideWmsCancelRequest(cancelTarget.order_code, {
        decision: cancelDecision,
        reason: cancelReason.trim(),
      });
      setCancelTarget(null);
      toast.success(
        `Đã ${res.data.cancel_request_status === 'APPROVED' ? 'duyệt hủy' : 'từ chối hủy'}`,
        res.data.inventory_released
          ? 'Tồn kho đã giải phóng.'
          : cancelTarget.order_status === 'SHIPPING' && res.data.cancel_request_status === 'APPROVED'
          ? 'Đã gửi lệnh chuyển hoàn 3PL (chưa nhả kho/hoàn tiền cho tới khi xác nhận nhập hoàn).'
          : undefined
      );
      await loadOrders();
    } catch (err) {
      toast.error('Xử lý yêu cầu hủy thất bại', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleReturnStock = async () => {
    if (!returnTarget) return;
    setBusy(true);
    try {
      const res = await confirmWmsReturnStock(
        returnTarget.order_code,
        { condition: returnCondition, note: returnNote.trim() || undefined },
        getKey()
      );
      regenerate();
      setReturnTarget(null);
      toast.success(
        'Đã xác nhận nhập hoàn kho',
        `Hành động: ${res.data.inventory_action}${
          res.data.refund_initiated ? ` • Đã tạo hoàn tiền ${res.data.refund_txn_ref}` : ''
        }`
      );
      await loadOrders();
    } catch (err) {
      regenerate();
      toast.error('Không thể nhập hoàn kho', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleAdminRefund = async () => {
    if (!refundTarget) return;
    setBusy(true);
    try {
      const res = await createAdminRefund(
        refundTarget.order_code,
        { amount: Math.round(Number(refundAmount)), reason: refundReason.trim() },
        getKey()
      );
      regenerate();
      setRefundTarget(null);
      toast.success(
        `Đã khởi tạo hoàn tiền ${res.data.refund_txn_ref}`,
        `${formatVnd(res.data.amount)} (${res.data.status})`
      );
      await loadOrders();
    } catch (err) {
      regenerate();
      toast.error('Hoàn tiền thủ công thất bại', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleSimulate3pl = async (
    target: WmsOrderItem,
    eventType: 'PICKED_UP' | 'DELIVERY_FAILED' | 'DELIVERED' | 'RETURNED'
  ) => {
    setBusy(true);
    try {
      const res = await simulate3plEvent({
        carrier_code: target.carrier_code || 'GHN',
        tracking_code: target.tracking_code,
        order_code: target.order_code,
        event_type: eventType,
        cod_collected_amount: target.payment_method === 'COD' ? target.total_amount : 0,
      });
      toast.success(
        `Webhook 3PL: ${eventType}`,
        `Đơn ${target.order_code} → ${res.data.order_status ?? ''}${
          res.data.delivery_attempts ? ` (Thất bại lần ${res.data.delivery_attempts}/3)` : ''
        }`
      );
      setSimTarget(null);
      await loadOrders();
    } catch (err) {
      toast.error('Mô phỏng 3PL thất bại', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  if (authLoading) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-8">
        <LoadingSpinner label="Đang kiểm tra quyền truy cập..." />
      </main>
    );
  }

  if (!user || !['WAREHOUSE', 'SELLER', 'ADMIN'].includes(user.role)) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10">
        <EmptyState
          title="Không có quyền truy cập cổng WMS"
          description="Vui lòng đăng nhập bằng tài khoản WAREHOUSE, SELLER hoặc ADMIN."
          action={
            <Link
              href="/login?next=/wms"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Đăng nhập
            </Link>
          }
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <Warehouse className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Cổng Vận hành Kho (WMS) {isAdmin ? '& Admin' : ''}
              </h1>
              <p className="text-xs text-slate-500">
                Xác nhận đơn, tạo vận đơn 3PL, duyệt hủy, nhập hoàn kho EX-07 {isAdmin ? '& hoàn tiền thủ công' : ''}
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadOrders()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCcw className="h-3.5 w-3.5" />
          Làm mới
        </button>
      </div>

      <div className="mb-4 space-y-3">
        {/* Tầng 1: Chọn phân hệ chính */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('ALL');
              setPage(1);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              !['SKU_IMAGES', 'CATEGORIES', 'VOUCHERS', 'USERS'].includes(tab)
                ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Đơn hàng kho
          </button>

          {['SELLER', 'ADMIN'].includes(user.role) ? (
            <button
              type="button"
              onClick={() => {
                setTab('SKU_IMAGES');
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                tab === 'SKU_IMAGES'
                  ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Package className="h-3.5 w-3.5" />
              Sản phẩm &amp; ảnh
            </button>
          ) : null}

          {['SELLER', 'ADMIN'].includes(user.role) ? (
            <button
              type="button"
              onClick={() => {
                setTab('CATEGORIES');
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                tab === 'CATEGORIES'
                  ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.75} />
              Danh mục
            </button>
          ) : null}

          {['SELLER', 'ADMIN'].includes(user.role) ? (
            <button
              type="button"
              onClick={() => {
                setTab('VOUCHERS');
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                tab === 'VOUCHERS'
                  ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Tag className="h-3.5 w-3.5" />
              Voucher
            </button>
          ) : null}

          {user.role === 'ADMIN' ? (
            <button
              type="button"
              onClick={() => {
                setTab('USERS');
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                tab === 'USERS'
                  ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Người dùng &amp; COD
            </button>
          ) : null}
        </div>

        {/* Tầng 2: Bộ lọc trạng thái đơn (chỉ hiện khi ở phân hệ Đơn hàng kho) */}
        {!['SKU_IMAGES', 'CATEGORIES', 'VOUCHERS', 'USERS'].includes(tab) ? (
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
            {WMS_TABS.filter(
              (t) =>
                !['SKU_IMAGES', 'CATEGORIES', 'VOUCHERS', 'USERS'].includes(t.key) &&
                (!t.roles || t.roles.includes(user.role))
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setTab(t.key);
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  tab === t.key
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {tab === 'SKU_IMAGES' ? (
        <ProductManager onOpenCategories={() => setTab('CATEGORIES')} />
      ) : tab === 'CATEGORIES' ? (
        <CategoryManager />
      ) : tab === 'VOUCHERS' ? (
        <VoucherManager />
      ) : tab === 'USERS' ? (
        <UserManager />
      ) : (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedKeyword(keyword.trim());
              setPage(1);
            }}
            className="mb-4 flex max-w-lg gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Tìm mã đơn ORD-... hoặc mã vận đơn..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="h-9 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Tìm
            </button>
          </form>

          {loading ? (
        <LoadingSpinner label="Đang tải danh sách đơn kho..." />
      ) : items.length === 0 ? (
        <EmptyState title="Không có đơn hàng nào trong mục này" />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Mã đơn / Thời gian</th>
                  <th className="px-4 py-3 font-semibold">Trạng thái</th>
                  <th className="px-4 py-3 font-semibold">Thanh toán</th>
                  <th className="px-4 py-3 font-semibold">Vận đơn 3PL</th>
                  <th className="px-4 py-3 text-right font-semibold">Tổng tiền</th>
                  <th className="px-4 py-3 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((o) => {
                  const canConfirm =
                    o.order_status === 'PAID' || o.order_status === 'PENDING_CONFIRMATION';
                  const hasCancelReq = o.cancel_request_status === 'PENDING_APPROVAL';
                  const canReturn =
                    canReturnStock &&
                    (o.order_status === 'FAILED_DELIVERY' || o.order_status === 'CANCELLED');
                  const canSim3pl =
                    process.env.NODE_ENV !== 'production' &&
                    Boolean(o.tracking_code) &&
                    ['PROCESSING', 'SHIPPING', 'FAILED_DELIVERY'].includes(o.order_status);

                  return (
                    <tr key={o.order_code} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <code className="font-mono text-xs font-bold text-slate-900">
                            {o.order_code}
                          </code>
                          {o.has_payment_conflict ? (
                            <span
                              className="inline-flex items-center gap-0.5 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white"
                              title="Xung đột thanh toán đến trễ EX-04"
                            >
                              <AlertTriangle className="h-2.5 w-2.5" />
                              EX-04
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {formatDateTime(o.created_at)}
                        </p>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <OrderStatusBadge status={o.order_status} />
                          {hasCancelReq ? (
                            <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
                              Chờ duyệt hủy
                            </span>
                          ) : null}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <PaymentStatusBadge status={o.payment_status} />
                          <span className="text-[11px] text-slate-500">{o.payment_method}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{o.carrier_code ?? '—'}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {o.tracking_code ?? 'Chưa tạo'}
                          {o.delivery_attempts > 0 ? ` (${o.delivery_attempts}/3 lỗi)` : ''}
                        </p>
                      </td>

                      <td className="px-4 py-3 text-right font-bold text-slate-900">
                        {formatVnd(o.total_amount)}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Link
                            href={`/orders/${encodeURIComponent(o.order_code)}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Eye className="h-3 w-3" />
                            Xem
                          </Link>

                          {canConfirm ? (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmTarget(o);
                                setWeightGrams(500);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                            >
                              <PackageCheck className="h-3 w-3" />
                              Xác nhận kho
                            </button>
                          ) : null}

                          {hasCancelReq ? (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelTarget(o);
                                setCancelDecision('APPROVED');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Duyệt hủy
                            </button>
                          ) : null}

                          {canReturn ? (
                            <button
                              type="button"
                              onClick={() => {
                                setReturnTarget(o);
                                setReturnCondition('INTACT');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-700"
                            >
                              <Undo2 className="h-3 w-3" />
                              Nhập hoàn
                            </button>
                          ) : null}

                          {isAdmin &&
                          o.payment_method !== 'COD' &&
                          ['PAID', 'CANCELLED', 'FAILED_DELIVERY', 'DELIVERED'].includes(o.order_status) ? (
                            <button
                              type="button"
                              onClick={() => {
                                setRefundTarget(o);
                                setRefundAmount(o.total_amount);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-purple-700"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Hoàn tiền
                            </button>
                          ) : null}

                          {canSim3pl ? (
                            <button
                              type="button"
                              onClick={() => setSimTarget(o)}
                              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-sky-400 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100"
                            >
                              <Truck className="h-3 w-3" />
                              3PL Dev
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <Pagination pagination={pagination} onPageChange={(p) => setPage(p)} />
        </>
      )}
        </>
      )}

      {/* Modal 1: Xác nhận đơn & Tạo vận đơn */}
      <Modal
        open={confirmTarget !== null}
        onClose={() => setConfirmTarget(null)}
        title={`Xác nhận kho — ${confirmTarget?.order_code ?? ''}`}
        subtitle="Chuyển đơn sang PROCESSING và gọi API 3PL sinh mã vận đơn."
        footer={
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmOrder}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {busy ? 'Đang xử lý...' : 'Xác nhận & Tạo vận đơn'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Mã kho xuất</label>
            <input
              type="text"
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Ca lấy hàng</label>
              <select
                value={pickupShift}
                onChange={(e) => setPickupShift(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
              >
                <option value="MORNING">MORNING (Sáng)</option>
                <option value="AFTERNOON">AFTERNOON (Chiều)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Cân nặng (gram)</label>
              <input
                type="number"
                min={100}
                value={weightGrams}
                onChange={(e) => setWeightGrams(Number(e.target.value))}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Ghi chú đóng gói</label>
            <input
              type="text"
              value={confirmNote}
              onChange={(e) => setConfirmNote(e.target.value)}
              placeholder="VD: Hàng dễ vỡ..."
              className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
            />
          </div>
        </div>
      </Modal>

      {/* Modal 2: Duyệt yêu cầu hủy */}
      <Modal
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        title={`Duyệt yêu cầu hủy — ${cancelTarget?.order_code ?? ''}`}
        subtitle={`Trạng thái hiện tại: ${cancelTarget?.order_status ?? ''}`}
        footer={
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => setCancelTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleCancelDecision}
              className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {busy ? 'Đang gửi...' : 'Xác nhận quyết định'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {cancelTarget?.order_status === 'SHIPPING' ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <b>Quy tắc bảo vệ kho:</b> Vì đơn đã bàn giao cho 3PL (SHIPPING), duyệt hủy sẽ gửi lệnh chuyển hoàn nhưng <b>CHƯA</b> giải phóng tồn kho <code>reserved</code> và <b>CHƯA</b> hoàn tiền cho tới khi Kho xác nhận nhập hoàn.
            </div>
          ) : null}
          <div className="flex gap-3">
            <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-semibold">
              <input
                type="radio"
                checked={cancelDecision === 'APPROVED'}
                onChange={() => setCancelDecision('APPROVED')}
              />
              APPROVED (Đồng ý hủy)
            </label>
            <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-semibold">
              <input
                type="radio"
                checked={cancelDecision === 'REJECTED'}
                onChange={() => setCancelDecision('REJECTED')}
              />
              REJECTED (Từ chối)
            </label>
          </div>
          <textarea
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            className="w-full rounded-lg border border-slate-200 p-2.5 text-sm"
            placeholder="Nhập lý do quyết định..."
          />
        </div>
      </Modal>

      {/* Modal 3: Nhập hoàn kho EX-07 */}
      <Modal
        open={returnTarget !== null}
        onClose={() => setReturnTarget(null)}
        title={`Xác nhận nhập hoàn kho — ${returnTarget?.order_code ?? ''}`}
        subtitle="Quy chuẩn kế toán kho đã vá (EX-07)."
        footer={
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => setReturnTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleReturnStock}
              className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {busy ? 'Đang xử lý...' : 'Xác nhận nhập hoàn'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Tình trạng kiện hàng</label>
            <select
              value={returnCondition}
              onChange={(e) => setReturnCondition(e.target.value as 'INTACT' | 'DAMAGED' | 'LOST')}
              className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
            >
              <option value="INTACT">INTACT — Nguyên vẹn (chỉ giảm reserved, không cộng thừa on_hand)</option>
              <option value="DAMAGED">DAMAGED — Hư hỏng (trừ đồng thời on_hand &amp; reserved)</option>
              <option value="LOST">LOST — Thất lạc (trừ đồng thời on_hand &amp; reserved)</option>
            </select>
          </div>
          <input
            type="text"
            value={returnNote}
            onChange={(e) => setReturnNote(e.target.value)}
            placeholder="Ghi chú kiểm hàng..."
            className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
          />
        </div>
      </Modal>

      {/* Modal 4: Hoàn tiền thủ công ADMIN */}
      <Modal
        open={refundTarget !== null}
        onClose={() => setRefundTarget(null)}
        title={`Hoàn tiền thủ công (ADMIN) — ${refundTarget?.order_code ?? ''}`}
        subtitle="Hoàn về đúng provider của giao dịch CHARGE gốc."
        footer={
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => setRefundTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleAdminRefund}
              className="rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-700 disabled:opacity-60"
            >
              {busy ? 'Đang gửi...' : 'Khởi tạo hoàn tiền'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Số tiền hoàn (VND)</label>
            <input
              type="number"
              min={1}
              max={refundTarget?.total_amount}
              value={refundAmount}
              onChange={(e) => setRefundAmount(Number(e.target.value))}
              className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Lý do hoàn tiền</label>
            <input
              type="text"
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
            />
          </div>
        </div>
      </Modal>

      {/* Modal 5: Mô phỏng Webhook 3PL (Dev only) */}
      <Modal
        open={simTarget !== null}
        onClose={() => setSimTarget(null)}
        title={`Mô phỏng Webhook 3PL (Dev) — ${simTarget?.order_code ?? ''}`}
        subtitle={`Ký HMAC-SHA256 phía Next.js server → BE /webhooks/shipping/${(simTarget?.carrier_code || 'GHN').toLowerCase()}`}
      >
        {simTarget ? (
          <div className="space-y-2.5">
            <p className="text-xs text-slate-600">
              Vận đơn: <code className="font-mono font-bold">{simTarget.tracking_code}</code> • Trạng thái:{' '}
              <b>{simTarget.order_status}</b> • Lỗi giao: <b>{simTarget.delivery_attempts}/3</b>
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSimulate3pl(simTarget, 'PICKED_UP')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                PICKED_UP (Đang giao)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSimulate3pl(simTarget, 'DELIVERED')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                DELIVERED (Có POD)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSimulate3pl(simTarget, 'DELIVERY_FAILED')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                DELIVERY_FAILED (+1 lỗi)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSimulate3pl(simTarget, 'RETURNED')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-700 px-3 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Undo2 className="h-3.5 w-3.5" />
                RETURNED (Về cổng kho)
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </main>
  );
}
