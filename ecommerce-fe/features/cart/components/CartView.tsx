'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRight,
  Loader2,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { deleteCartItem, getCart, updateCartItemQty } from '@/features/cart/api';
import { validateCheckout } from '@/features/checkout/api';
import { useAuth } from '@/features/auth/AuthProvider';
import { useToast } from '@/components/ToastProvider';
import type { CartItem, Ex01OutOfStockDetails, Ex01OutOfStockItem } from '@/lib/api-types';
import { CHECKOUT_STORAGE_KEY } from '@/lib/constants';
import { formatVariantAttributes } from '@/lib/format';
import { ApiClientError } from '@/lib/http';
import { dispatchUiAction } from '@/lib/ui-action-registry';
import { MoneyText } from '@/components/MoneyText';
import { ProductImage } from '@/components/ProductImage';
import { Modal } from '@/components/Modal';
import { EmptyState, LoadingSpinner } from '@/components/Feedback';

export function CartView() {
  const router = useRouter();
  const { user, setCartCount } = useAuth();
  const toast = useToast();

  const [items, setItems] = useState<CartItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [validating, setValidating] = useState(false);

  const [ex01Items, setEx01Items] = useState<Ex01OutOfStockItem[] | null>(null);
  const [unavailableMsg, setUnavailableMsg] = useState<string | null>(null);

  const loadCart = useCallback(
    async (preserveSelection = false) => {
      try {
        const res = await getCart();
        const nextItems = res.data.items;
        setItems(nextItems);
        setCartCount(res.data.total_quantity ?? 0);

        setSelectedIds((prev) => {
          if (preserveSelection && prev.size > 0) {
            const validIds = new Set(nextItems.map((i) => i.cart_item_id));
            return new Set([...prev].filter((id) => validIds.has(id)));
          }
          return new Set(nextItems.filter((i) => i.is_purchasable).map((i) => i.cart_item_id));
        });
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          router.push('/login?next=/cart');
          return;
        }
        toast.error('Không tải được giỏ hàng', err instanceof Error ? err.message : undefined);
      } finally {
        setLoading(false);
      }
    },
    [router, setCartCount, toast]
  );

  useEffect(() => {
    let active = true;
    getCart()
      .then((res) => {
        if (!active) return;
        const nextItems = res.data.items;
        setItems(nextItems);
        setCartCount(res.data.total_quantity ?? 0);
        setSelectedIds(new Set(nextItems.filter((i) => i.is_purchasable).map((i) => i.cart_item_id)));
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiClientError && err.status === 401) {
          router.push('/login?next=/cart');
          return;
        }
        toast.error('Không tải được giỏ hàng', err instanceof Error ? err.message : undefined);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router, setCartCount, toast]);

  const purchasableItems = useMemo(() => items.filter((i) => i.is_purchasable), [items]);

  const allPurchasableSelected =
    purchasableItems.length > 0 && purchasableItems.every((i) => selectedIds.has(i.cart_item_id));

  const selectedItems = useMemo(
    () => items.filter((i) => selectedIds.has(i.cart_item_id)),
    [items, selectedIds]
  );

  const selectedTotal = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.sale_price * item.quantity, 0),
    [selectedItems]
  );

  const toggleItem = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (allPurchasableSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(purchasableItems.map((i) => i.cart_item_id)));
    }
  };

  const handleUpdateQty = async (item: CartItem, newQty: number) => {
    if (newQty <= 0) return;
    setBusyId(item.cart_item_id);
    try {
      await updateCartItemQty(item.cart_item_id, newQty);
      await loadCart(true);
    } catch (err) {
      if (err instanceof ApiClientError) {
        toast.error('Không cập nhật được số lượng', err.message);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (cartItemId: number) => {
    setBusyId(cartItemId);
    try {
      await deleteCartItem(cartItemId);
      await loadCart(true);
      toast.info('Đã xóa sản phẩm khỏi giỏ');
    } catch (err) {
      toast.error('Không thể xóa sản phẩm', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const handleProceedCheckout = async () => {
    if (selectedItems.length === 0) {
      toast.warning('Vui lòng chọn ít nhất 1 sản phẩm để đặt hàng.');
      return;
    }

    setValidating(true);
    try {
      const res = await validateCheckout(
        selectedItems.map((i) => ({
          sku_id: i.sku_id,
          quantity: i.quantity,
          client_unit_price: i.sale_price,
        }))
      );

      const checkoutList = res.data.validated_items.map((vi) => ({
        sku_id: vi.sku_id,
        sku_code: vi.sku_code,
        product_name: vi.product_name,
        variant_attributes: vi.variant_attributes,
        thumbnail_url: vi.thumbnail_url,
        quantity: vi.quantity,
        base_price: vi.base_price,
        sale_price: vi.sale_price,
        available_stock: vi.available_stock,
        weight_grams: vi.weight_grams,
      }));

      sessionStorage.setItem(CHECKOUT_STORAGE_KEY, JSON.stringify(checkoutList));
      router.push('/checkout');
    } catch (err) {
      if (err instanceof ApiClientError) {
        dispatchUiAction(err, {
          onAdjustCartQuantities: (e) => {
            const details = e.details as Ex01OutOfStockDetails | undefined;
            setEx01Items(details?.items ?? []);
          },
          onRemoveInvalidItems: (e) => {
            setUnavailableMsg(e.message);
          },
          onRedirectLogin: () => router.push('/login?next=/cart'),
          onFallback: (e) => toast.error('Không thể tiến hành đặt hàng', e.message),
        });
      } else {
        toast.error('Đã xảy ra lỗi khi kiểm tra giỏ hàng.');
      }
    } finally {
      setValidating(false);
    }
  };

  const applyEx01FixForItem = async (exItem: Ex01OutOfStockItem) => {
    const cartRow = items.find((i) => i.sku_id === exItem.sku_id);
    if (!cartRow) return;

    setBusyId(cartRow.cart_item_id);
    try {
      if (exItem.available_qty > 0) {
        await updateCartItemQty(cartRow.cart_item_id, exItem.available_qty);
        toast.success(`Đã giảm ${exItem.product_name ?? 'sản phẩm'} về ${exItem.available_qty}`);
      } else {
        await deleteCartItem(cartRow.cart_item_id);
        toast.info(`Đã xóa ${exItem.product_name ?? 'sản phẩm'} hết hàng khỏi giỏ`);
      }
      setEx01Items((prev) => prev?.filter((x) => x.sku_id !== exItem.sku_id) ?? null);
      await loadCart(true);
    } catch (err) {
      toast.error('Cập nhật thất bại', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  if (user && user.role !== 'BUYER') {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10">
        <EmptyState
          title="Chức năng chỉ dành cho tài khoản BUYER"
          description={`Bạn đang đăng nhập bằng vai trò ${user.role}. Vui lòng dùng tài khoản người mua để xem giỏ hàng.`}
          action={
            <Link
              href="/wms"
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
            >
              Mở cổng Kho WMS
            </Link>
          }
        />
      </main>
    );
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8">
        <LoadingSpinner label="Đang tải giỏ hàng..." />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Giỏ hàng của bạn</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Dữ liệu giá và tồn kho khả dụng luôn được lấy trực tiếp (không cache).
          </p>
        </div>
        <Link href="/" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
          ← Tiếp tục mua sắm
        </Link>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<ShoppingCart className="h-6 w-6" />}
          title="Giỏ hàng đang trống"
          description="Hãy chọn thêm sản phẩm yêu thích để tiến hành đặt hàng."
          action={
            <Link
              href="/"
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Khám phá sản phẩm
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-8">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
              <label className="flex cursor-pointer items-center gap-2.5 font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={allPurchasableSelected}
                  onChange={toggleAll}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Chọn tất cả sản phẩm hợp lệ ({purchasableItems.length})
              </label>
              <span className="text-xs text-slate-500">Tổng {items.length} dòng</span>
            </div>

            {items.map((item) => {
              const isBusy = busyId === item.cart_item_id;
              const isChecked = selectedIds.has(item.cart_item_id);
              const variantText = formatVariantAttributes(item.variant_attributes);
              const isOut = item.warning_code === 'OUT_OF_STOCK';
              const isInsuff = item.warning_code === 'INSUFFICIENT_STOCK';
              const isUnavail = item.warning_code === 'SKU_UNAVAILABLE';

              return (
                <div
                  key={item.cart_item_id}
                  className={`rounded-2xl border bg-white p-4 shadow-xs transition ${
                    isOut || isUnavail
                      ? 'border-rose-200 bg-rose-50/20'
                      : isInsuff
                      ? 'border-amber-200 bg-amber-50/20'
                      : isChecked
                      ? 'border-indigo-300'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start gap-3 sm:gap-4">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleItem(item.cart_item_id)}
                      className="mt-1.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      aria-label={`Chọn ${item.product_name}`}
                    />

                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-100">
                      <ProductImage
                        src={item.thumbnail_url}
                        alt={item.product_name}
                        seed={item.product_id}
                        className="h-20 w-20"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-slate-900">
                            {item.product_name}
                          </h3>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {variantText ? `${variantText} • ` : ''}
                            <span className="font-mono">{item.sku_code}</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(item.cart_item_id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                          title="Xóa khỏi giỏ"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <MoneyText
                            amount={item.sale_price}
                            originalAmount={item.base_price}
                            className="text-sm font-bold text-indigo-700"
                          />
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Tồn khả dụng: <span className="font-semibold text-slate-700">{item.available_stock}</span>
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                            <button
                              type="button"
                              disabled={isBusy || item.quantity <= 1}
                              onClick={() => handleUpdateQty(item, item.quantity - 1)}
                              className="flex h-8 w-8 items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                              aria-label="Giảm số lượng"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="flex h-8 min-w-9 items-center justify-center border-x border-slate-200 px-2 text-xs font-semibold">
                              {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={isBusy || item.available_stock <= item.quantity}
                              onClick={() => handleUpdateQty(item, item.quantity + 1)}
                              className="flex h-8 w-8 items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                              aria-label="Tăng số lượng"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="hidden w-28 text-right sm:block">
                            <MoneyText
                              amount={item.sale_price * item.quantity}
                              className="text-sm font-bold text-slate-900"
                            />
                          </div>
                        </div>
                      </div>

                      {item.warning_code ? (
                        <div
                          className={`mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs ${
                            isOut || isUnavail
                              ? 'bg-rose-100/80 text-rose-900'
                              : 'bg-amber-100/80 text-amber-900'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            {isOut && 'Hết hàng — vui lòng xóa khỏi đơn.'}
                            {isInsuff && `Chỉ còn ${item.available_stock} sản phẩm trong kho (đang chọn ${item.quantity}).`}
                            {isUnavail && 'Sản phẩm đã ngừng kinh doanh hoặc tạm ẩn.'}
                          </span>

                          {isInsuff ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleUpdateQty(item, item.available_stock)}
                              className="rounded-md bg-amber-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-800"
                            >
                              Giảm về {item.available_stock}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDelete(item.cart_item_id)}
                              className="rounded-md bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-800"
                            >
                              Xóa khỏi giỏ
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <aside className="lg:col-span-4">
            <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">Tóm tắt giỏ hàng</h2>

              <div className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Sản phẩm đã chọn</span>
                  <span className="font-medium text-slate-900">{selectedItems.length} dòng</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tạm tính tiền hàng</span>
                  <MoneyText amount={selectedTotal} className="font-semibold text-slate-900" />
                </div>
              </div>

              <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                Phí vận chuyển và mã giảm giá (ORDER / SHIPPING) sẽ được tính chính xác ở bước Checkout.
              </p>

              <button
                type="button"
                disabled={validating || selectedItems.length === 0}
                onClick={handleProceedCheckout}
                className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {validating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Đang kiểm tra tồn kho...
                  </>
                ) : (
                  <>
                    Tiến hành đặt hàng
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Modal EX-01 khi bấm Tiến hành đặt hàng mà thiếu/hết tồn */}
      <Modal
        open={ex01Items !== null && ex01Items.length > 0}
        onClose={() => setEx01Items(null)}
        title="Không đủ số lượng tồn kho (EX-01)"
        subtitle="Một số sản phẩm bạn chọn vừa thay đổi tồn khả dụng. Hãy cập nhật nhanh bên dưới."
        footer={
          <button
            type="button"
            onClick={() => setEx01Items(null)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Đóng
          </button>
        }
      >
        <div className="space-y-3">
          {ex01Items?.map((exItem) => (
            <div
              key={exItem.sku_id}
              className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/50 p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {exItem.product_name ?? `SKU #${exItem.sku_id}`}
                </p>
                <p className="text-xs text-slate-600">
                  {exItem.variant_text ? `${exItem.variant_text} • ` : ''}
                  Đặt <b>{exItem.requested_qty}</b> / Còn lại <b>{exItem.available_qty}</b>
                </p>
              </div>
              <button
                type="button"
                onClick={() => applyEx01FixForItem(exItem)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold text-white ${
                  exItem.available_qty > 0
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {exItem.available_qty > 0 ? `Giảm về ${exItem.available_qty}` : 'Xóa'}
              </button>
            </div>
          ))}
        </div>
      </Modal>

      <Modal
        open={unavailableMsg !== null}
        onClose={() => setUnavailableMsg(null)}
        title="Sản phẩm ngừng kinh doanh"
        footer={
          <button
            type="button"
            onClick={() => setUnavailableMsg(null)}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
          >
            Đã hiểu
          </button>
        }
      >
        <p className="text-sm text-slate-700">{unavailableMsg}</p>
        <p className="mt-2 text-xs text-slate-500">
          Vui lòng bỏ chọn hoặc xóa sản phẩm ngừng kinh doanh khỏi giỏ hàng rồi thử lại.
        </p>
      </Modal>
    </main>
  );
}
