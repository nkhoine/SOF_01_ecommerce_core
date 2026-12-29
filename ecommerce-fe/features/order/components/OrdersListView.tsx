'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Package, Search } from 'lucide-react';
import { listOrders } from '@/features/order/api';
import type { OrderListItem } from '@/features/order/types';
import type { ApiPagination } from '@/lib/api-types';
import { formatDateTime } from '@/lib/format';
import { ApiClientError } from '@/lib/http';
import { MoneyText } from '@/components/MoneyText';
import { OrderStatusBadge, PaymentStatusBadge } from '@/components/StatusBadge';
import { Pagination } from '@/components/Pagination';
import { ProductImage } from '@/components/ProductImage';
import { EmptyState, LoadingSpinner } from '@/components/Feedback';

const STATUS_TABS = [
  { key: '', label: 'Tất cả' },
  { key: 'PENDING_PAYMENT', label: 'Chờ thanh toán' },
  { key: 'PENDING_CONFIRMATION', label: 'Chờ xác nhận' },
  { key: 'PAID', label: 'Đã thanh toán' },
  { key: 'PROCESSING', label: 'Đang chuẩn bị' },
  { key: 'SHIPPING', label: 'Đang giao' },
  { key: 'DELIVERED', label: 'Đã giao' },
  { key: 'COMPLETED', label: 'Hoàn tất' },
  { key: 'CANCELLED', label: 'Đã hủy' },
  { key: 'FAILED_DELIVERY', label: 'Giao thất bại' },
  { key: 'REFUNDED', label: 'Đã hoàn tiền' },
];

export function OrdersListView() {
  const router = useRouter();
  const [status, setStatus] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<OrderListItem[]>([]);
  const [pagination, setPagination] = useState<ApiPagination | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    listOrders({
      status: status || undefined,
      payment_method: paymentMethod || undefined,
      keyword: appliedKeyword || undefined,
      page,
      page_size: 10,
    })
      .then((res) => {
        if (!active) return;
        setItems(res.data.items);
        setPagination(res.meta.pagination ?? null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiClientError && err.status === 401) {
          router.push('/login?next=/orders');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [status, paymentMethod, appliedKeyword, page, router]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Đơn hàng</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Theo dõi trạng thái xử lý, thanh toán, vận chuyển và lịch sử hoàn tiền.
          </p>
        </div>
      </div>

      <div className="mb-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
        <div className="flex w-max gap-1">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setStatus(t.key);
                setPage(1);
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                status === t.key
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setAppliedKeyword(keyword.trim());
            setPage(1);
          }}
          className="flex flex-1 gap-2"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm theo mã đơn ORD-... hoặc mã vận đơn..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="h-9 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Tìm
          </button>
        </form>

        <select
          value={paymentMethod}
          onChange={(e) => {
            setPaymentMethod(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
        >
          <option value="">Tất cả phương thức TT</option>
          <option value="VNPAY">VNPay</option>
          <option value="MOMO">MoMo</option>
          <option value="ZALOPAY">ZaloPay</option>
          <option value="CARD">Thẻ</option>
          <option value="COD">COD</option>
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Đang tải danh sách đơn hàng..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title="Chưa có đơn hàng nào"
          description="Thay đổi bộ lọc hoặc tạo đơn hàng mới từ cửa hàng."
          action={
            <Link
              href="/"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Mua sắm ngay
            </Link>
          }
        />
      ) : (
        <>
          <div className="space-y-3">
            {items.map((o) => (
              <Link
                key={o.order_code}
                href={`/orders/${encodeURIComponent(o.order_code)}`}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-indigo-300 hover:shadow-sm sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-100">
                    <ProductImage
                      src={o.first_thumbnail}
                      alt={o.order_code}
                      seed={o.item_count}
                      className="h-16 w-16"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="font-mono text-sm font-bold text-slate-900">
                        {o.order_code}
                      </code>
                      <OrderStatusBadge status={o.order_status} />
                      <PaymentStatusBadge status={o.payment_status} />
                      {o.has_payment_conflict ? (
                        <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          EX-04
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {o.item_count} dòng sản phẩm • {o.payment_method}
                      {o.tracking_code ? ` • Vận đơn: ${o.tracking_code}` : ''}
                      {' • '}
                      {formatDateTime(o.created_at)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500">Tổng thanh toán</p>
                    <MoneyText
                      amount={o.total_amount}
                      className="text-base font-bold text-indigo-700"
                    />
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400" />
                </div>
              </Link>
            ))}
          </div>

          <Pagination pagination={pagination} onPageChange={(p) => setPage(p)} />
        </>
      )}
    </main>
  );
}
