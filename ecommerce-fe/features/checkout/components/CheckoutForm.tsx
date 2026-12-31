'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  ShieldAlert,
  Sparkles,
  Tag,
  Truck,
} from 'lucide-react';
import { getCart } from '@/features/cart/api';
import { createOrder, previewCheckout } from '@/features/checkout/api';
import type { CheckoutPreviewResponse, CreateOrderRequest } from '@/features/checkout/types';
import { VoucherPickerModal } from '@/features/checkout/components/VoucherPickerModal';
import {
  Ex01OutOfStockModal,
  Ex05PriceChangedModal,
} from '@/features/checkout/components/CheckoutModals';
import { useAuth } from '@/features/auth/AuthProvider';
import { useToast } from '@/components/ToastProvider';
import { useIdempotencyKey } from '@/hooks/useIdempotencyKey';
import type {
  CarrierCode,
  CheckoutSelectedItem,
  Ex01OutOfStockDetails,
  Ex05PriceChangedDetails,
  PaymentMethod,
  SavedAddress,
  VoucherMinOrderDetails,
} from '@/lib/api-types';
import {
  CARRIER_OPTIONS,
  CHECKOUT_STORAGE_KEY,
  PAYMENT_METHOD_LABELS,
  PROVINCE_PRESETS,
} from '@/lib/constants';
import { formatDate, formatVariantAttributes, formatVnd } from '@/lib/format';
import { ApiClientError } from '@/lib/http';
import { dispatchUiAction } from '@/lib/ui-action-registry';
import { MoneyText } from '@/components/MoneyText';
import { ProductImage } from '@/components/ProductImage';
import { EmptyState, LoadingSpinner } from '@/components/Feedback';

const EMPTY_ADDRESS: SavedAddress = {
  recipient_name: '',
  phone: '',
  province_code: '79',
  district_code: '764',
  ward_code: '26881',
  street_address: '',
};

const PAYMENT_METHODS: PaymentMethod[] = ['VNPAY', 'COD', 'MOMO', 'ZALOPAY', 'CARD'];
const COMING_SOON_METHODS: ReadonlySet<PaymentMethod> = new Set(['MOMO', 'ZALOPAY', 'CARD']);

export function CheckoutForm() {
  const router = useRouter();
  const { user, refreshCartCount } = useAuth();
  const toast = useToast();
  const { idempotencyKey, getKey, regenerate } = useIdempotencyKey();

  const [items, setItems] = useState<CheckoutSelectedItem[]>([]);
  const [initLoading, setInitLoading] = useState(true);

  const [selectedAddrIdx, setSelectedAddrIdx] = useState<number>(0);
  const [useCustomAddr, setUseCustomAddr] = useState(false);
  const [customAddr, setCustomAddr] = useState<SavedAddress>(EMPTY_ADDRESS);

  const [carrierCode, setCarrierCode] = useState<CarrierCode>('GHN');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('VNPAY');
  const [orderVoucherCode, setOrderVoucherCode] = useState('');
  const [shippingVoucherCode, setShippingVoucherCode] = useState('');
  const [note, setNote] = useState('');

  const [preview, setPreview] = useState<CheckoutPreviewResponse | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [voucherError, setVoucherError] = useState<string | null>(null);

  const [pickerScope, setPickerScope] = useState<'ORDER' | 'SHIPPING' | null>(null);

  const [placing, setPlacing] = useState(false);
  const [placingLabel, setPlacingLabel] = useState('Đang xử lý đơn hàng...');
  const [ex01Details, setEx01Details] = useState<Ex01OutOfStockDetails | null>(null);
  const [ex05Details, setEx05Details] = useState<Ex05PriceChangedDetails | null>(null);

  const previewAbortRef = useRef<AbortController | null>(null);

  // Nạp item từ sessionStorage (fallback về cart API nếu F5 trực tiếp)
  useEffect(() => {
    let active = true;

    const loadInitial = async () => {
      try {
        const stored = sessionStorage.getItem(CHECKOUT_STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as CheckoutSelectedItem[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            if (active) {
              setItems(parsed);
              setInitLoading(false);
            }
            return;
          }
        }

        const cartRes = await getCart();
        const valid = cartRes.data.items
          .filter((i) => i.is_purchasable)
          .map((i) => ({
            sku_id: i.sku_id,
            sku_code: i.sku_code,
            product_name: i.product_name,
            variant_attributes: i.variant_attributes,
            thumbnail_url: i.thumbnail_url,
            quantity: i.quantity,
            base_price: i.base_price,
            sale_price: i.sale_price,
            available_stock: i.available_stock,
          }));
        if (active) setItems(valid);
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          router.push('/login?next=/checkout');
          return;
        }
      } finally {
        if (active) setInitLoading(false);
      }
    };

    void loadInitial();
    return () => {
      active = false;
    };
  }, [router]);

  const [addrInitializedForUser, setAddrInitializedForUser] = useState<number | null>(null);
  if (user && addrInitializedForUser !== user.user_id) {
    setAddrInitializedForUser(user.user_id);
    if (user.saved_addresses && user.saved_addresses.length > 0) {
      const defIdx = user.saved_addresses.findIndex((a) => a.is_default);
      setSelectedAddrIdx(defIdx >= 0 ? defIdx : 0);
      setUseCustomAddr(false);
    } else {
      setUseCustomAddr(true);
      setCustomAddr({
        ...EMPTY_ADDRESS,
        recipient_name: user.full_name,
        phone: user.phone,
      });
    }
  }

  const activeAddress: SavedAddress = useMemo(() => {
    if (!useCustomAddr && user?.saved_addresses?.[selectedAddrIdx]) {
      return user.saved_addresses[selectedAddrIdx];
    }
    return customAddr;
  }, [useCustomAddr, user, selectedAddrIdx, customAddr]);

  const addressReady = useMemo(() => {
    return (
      activeAddress.recipient_name.trim().length > 0 &&
      /^0\d{9}$/.test(activeAddress.phone.trim()) &&
      activeAddress.province_code.trim().length > 0 &&
      activeAddress.district_code.trim().length > 0 &&
      activeAddress.ward_code.trim().length > 0 &&
      activeAddress.street_address.trim().length > 0
    );
  }, [activeAddress]);

  const merchandiseAmount = useMemo(
    () => items.reduce((sum, i) => sum + i.sale_price * i.quantity, 0),
    [items]
  );

  const skuIds = useMemo(() => items.map((i) => i.sku_id), [items]);

  const runPreview = useCallback(async () => {
    if (items.length === 0 || !addressReady) return;

    previewAbortRef.current?.abort();
    const controller = new AbortController();
    previewAbortRef.current = controller;

    setPreviewLoading(true);
    setPreviewError(null);
    setVoucherError(null);

    try {
      const res = await previewCheckout(
        {
          items: items.map((i) => ({ sku_id: i.sku_id, quantity: i.quantity })),
          shipping_address: {
            recipient_name: activeAddress.recipient_name.trim(),
            phone: activeAddress.phone.trim(),
            province_code: activeAddress.province_code.trim(),
            district_code: activeAddress.district_code.trim(),
            ward_code: activeAddress.ward_code.trim(),
            street_address: activeAddress.street_address.trim(),
          },
          carrier_code: carrierCode,
          order_voucher_code: orderVoucherCode.trim() || null,
          shipping_voucher_code: shippingVoucherCode.trim() || null,
          payment_method: paymentMethod,
        },
        controller.signal
      );

      setPreview(res.data);

      // Tự động chuyển khỏi COD nếu bị khóa hoặc vượt hạn mức 5tr
      if (!res.data.payment_method_status.cod_allowed && paymentMethod === 'COD') {
        setPaymentMethod('VNPAY');
        toast.warning(
          'Phương thức COD không khả dụng',
          res.data.payment_method_status.cod_disabled_reason === 'ACCOUNT_COD_BLOCKED'
            ? 'Tài khoản bị khóa COD. Đã chuyển sang VNPay.'
            : `Đơn vượt hạn mức COD (${formatVnd(res.data.payment_method_status.max_cod_amount)}). Đã chuyển sang VNPay.`
        );
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof ApiClientError) {
        dispatchUiAction(err, {
          onShowVoucherCondition: (e) => {
            const d = e.details as VoucherMinOrderDetails | undefined;
            const msg = d
              ? `Mã ${d.code}: cần mua thêm ${formatVnd(d.shortfall_amount)} (tối thiểu ${formatVnd(d.min_order_value)}).`
              : e.message;
            setVoucherError(msg);
          },
          onClearVoucherInput: (e) => setVoucherError(e.message),
          onRemoveVoucherAndRefresh: (e) => setVoucherError(e.message),
          onSelectSingleVoucherPerScope: (e) => setVoucherError(e.message),
          onRedirectLogin: () => router.push('/login?next=/checkout'),
          onFallback: (e) => setPreviewError(e.message),
        });
      } else {
        setPreviewError('Không thể tính toán tổng tiền. Vui lòng thử lại.');
      }
    } finally {
      setPreviewLoading(false);
    }
  }, [
    items,
    addressReady,
    activeAddress,
    carrierCode,
    orderVoucherCode,
    shippingVoucherCode,
    paymentMethod,
    router,
    toast,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runPreview();
    }, 220);
    return () => window.clearTimeout(timer);
  }, [runPreview]);

  const submitOrderRequest = async (
    payload: CreateOrderRequest,
    keyToUse: string,
    retryAttempt = 0
  ) => {
    setPlacing(true);
    setPlacingLabel(
      retryAttempt > 0
        ? `Yêu cầu đang xử lý, đang đồng bộ (${retryAttempt}/3)...`
        : 'Đang xử lý đơn hàng...'
    );

    try {
      const res = await createOrder(payload, keyToUse);
      const data = res.data;

      sessionStorage.removeItem(CHECKOUT_STORAGE_KEY);
      void refreshCartCount();

      if (res.meta.idempotency_replayed) {
        toast.info('Đã khôi phục đơn hàng vừa tạo (Idempotency Replay)');
      } else {
        toast.success('Đặt hàng thành công!', `Mã đơn: ${data.order_code}`);
      }

      if (!data.payment_action) {
        router.push(`/orders/${encodeURIComponent(data.order_code)}`);
        return;
      }

      if (data.payment_action.type === 'VIETQR') {
        const sepayPayload = {
          order_code: data.order_code,
          txn_ref: data.payment_action.merchant_txn_ref,
          provider: data.payment_action.provider,
          amount: data.total_amount,
          payment_url: data.payment_action.payment_url,
          payment_expires_at: data.payment_expires_at,
          qr_info: data.payment_action.qr_info ?? null,
        };
        sessionStorage.setItem(`sepay_payment_${data.order_code}`, JSON.stringify(sepayPayload));
        router.push(`/checkout/sepay?order_code=${encodeURIComponent(data.order_code)}`);
        return;
      }

      const qs = new URLSearchParams({
        order_code: data.order_code,
        txn_ref: data.payment_action.merchant_txn_ref,
        provider: data.payment_action.provider,
        amount: String(data.total_amount),
        payment_url: data.payment_action.payment_url,
      });
      if (data.payment_expires_at) qs.set('expires_at', data.payment_expires_at);
      router.push(`/checkout/mock-gateway?${qs.toString()}`);
    } catch (err) {
      if (err instanceof ApiClientError) {
        dispatchUiAction(err, {
          onKeepLoadingAndRetry: (e) => {
            if (retryAttempt >= 3) {
              setPlacing(false);
              toast.warning('Hệ thống vẫn đang xử lý đơn hàng của bạn. Vui lòng kiểm tra mục Đơn mua.');
              return;
            }
            const delay = Number(e.details?.retry_after_ms ?? 1500);
            window.setTimeout(() => {
              void submitOrderRequest(payload, keyToUse, retryAttempt + 1);
            }, delay);
          },
          onRegenerateIdempotencyKey: (e) => {
            regenerate();
            setPlacing(false);
            toast.warning('Đã làm mới mã chống trùng', e.message);
          },
          onAdjustCartQuantities: (e) => {
            setPlacing(false);
            setEx01Details((e.details as Ex01OutOfStockDetails | undefined) ?? { items: [] });
          },
          onConfirmNewPrices: (e) => {
            setPlacing(false);
            setEx05Details((e.details as Ex05PriceChangedDetails | undefined) ?? null);
          },
          onSwitchPaymentMethod: (e) => {
            setPlacing(false);
            setPaymentMethod('VNPAY');
            toast.warning('Chuyển sang VNPay', e.message);
          },
          onDisableCodOption: (e) => {
            setPlacing(false);
            setPaymentMethod('VNPAY');
            toast.error('COD bị khóa', e.message);
          },
          onShowVoucherCondition: (e) => {
            setPlacing(false);
            setVoucherError(e.message);
            toast.error('Voucher không hợp lệ', e.message);
          },
          onClearVoucherInput: (e) => {
            setPlacing(false);
            setVoucherError(e.message);
            toast.error('Voucher không hợp lệ', e.message);
          },
          onRemoveVoucherAndRefresh: (e) => {
            setPlacing(false);
            setVoucherError(e.message);
            toast.error('Voucher hết lượt', e.message);
          },
          onRedirectLogin: () => {
            setPlacing(false);
            router.push('/login?next=/checkout');
          },
          onFallback: (e) => {
            setPlacing(false);
            toast.error('Đặt hàng thất bại', e.message);
          },
        });
      } else {
        setPlacing(false);
        toast.error('Lỗi mạng khi đặt hàng', 'Vui lòng bấm thử lại (hệ thống giữ nguyên Idempotency-Key).');
      }
    }
  };

  const handlePlaceOrder = () => {
    if (!addressReady) {
      toast.warning('Vui lòng nhập đầy đủ địa chỉ nhận hàng và số điện thoại 10 số.');
      return;
    }
    if (!preview) {
      toast.warning('Vui lòng đợi hệ thống tính tổng tiền hoặc kiểm tra lại mã giảm giá.');
      return;
    }
    if (voucherError) {
      toast.warning('Vui lòng gỡ hoặc sửa mã giảm giá không hợp lệ trước khi đặt hàng.');
      return;
    }

    const payload: CreateOrderRequest = {
      items: items.map((i) => ({
        sku_id: i.sku_id,
        quantity: i.quantity,
        client_unit_price: i.sale_price,
      })),
      shipping_address: {
        recipient_name: activeAddress.recipient_name.trim(),
        phone: activeAddress.phone.trim(),
        province_code: activeAddress.province_code.trim(),
        district_code: activeAddress.district_code.trim(),
        ward_code: activeAddress.ward_code.trim(),
        street_address: activeAddress.street_address.trim(),
      },
      carrier_code: carrierCode,
      payment_method: paymentMethod,
      order_voucher_code: orderVoucherCode.trim() || null,
      shipping_voucher_code: shippingVoucherCode.trim() || null,
      expected_total_amount: preview.pricing.total_amount,
      pricing_token: preview.pricing_token,
      note: note.trim() || null,
    };

    void submitOrderRequest(payload, getKey(), 0);
  };

  const handleApplyEx01 = (exItems: Ex01OutOfStockDetails['items']) => {
    const map = new Map(exItems.map((x) => [x.sku_id, x.available_qty]));
    const updated = items
      .map((item) => {
        if (!map.has(item.sku_id)) return item;
        const avail = map.get(item.sku_id) ?? 0;
        if (avail <= 0) return null;
        return { ...item, quantity: avail, available_stock: avail };
      })
      .filter((x): x is CheckoutSelectedItem => x !== null);

    setEx01Details(null);
    regenerate();

    if (updated.length === 0) {
      sessionStorage.removeItem(CHECKOUT_STORAGE_KEY);
      toast.info('Tất cả sản phẩm đã hết hàng, quay lại giỏ hàng.');
      router.push('/cart');
      return;
    }

    setItems(updated);
    sessionStorage.setItem(CHECKOUT_STORAGE_KEY, JSON.stringify(updated));
    toast.info('Đã cập nhật số lượng và tính lại giá.');
  };

  const handleConfirmEx05 = (details: Ex05PriceChangedDetails) => {
    const diffMap = new Map(details.price_diffs.map((d) => [d.sku_id, d.new_price]));
    const updatedItems = items.map((item) =>
      diffMap.has(item.sku_id) ? { ...item, sale_price: diffMap.get(item.sku_id)! } : item
    );

    setItems(updatedItems);
    sessionStorage.setItem(CHECKOUT_STORAGE_KEY, JSON.stringify(updatedItems));
    setEx05Details(null);

    const newKey = regenerate();
    const payload: CreateOrderRequest = {
      items: updatedItems.map((i) => ({
        sku_id: i.sku_id,
        quantity: i.quantity,
        client_unit_price: i.sale_price,
      })),
      shipping_address: {
        recipient_name: activeAddress.recipient_name.trim(),
        phone: activeAddress.phone.trim(),
        province_code: activeAddress.province_code.trim(),
        district_code: activeAddress.district_code.trim(),
        ward_code: activeAddress.ward_code.trim(),
        street_address: activeAddress.street_address.trim(),
      },
      carrier_code: carrierCode,
      payment_method: paymentMethod,
      order_voucher_code: orderVoucherCode.trim() || null,
      shipping_voucher_code: shippingVoucherCode.trim() || null,
      expected_total_amount: details.recalculated_total,
      pricing_token: details.new_pricing_token,
      note: note.trim() || null,
    };

    void submitOrderRequest(payload, newKey, 0);
  };

  if (initLoading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8">
        <LoadingSpinner label="Đang chuẩn bị trang thanh toán..." />
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10">
        <EmptyState
          title="Chưa có sản phẩm nào để thanh toán"
          description="Hãy quay lại giỏ hàng và chọn sản phẩm bạn muốn đặt."
          action={
            <Link
              href="/cart"
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Về giỏ hàng
            </Link>
          }
        />
      </main>
    );
  }

  const codAllowed = preview?.payment_method_status.cod_allowed ?? !(user?.is_cod_blocked ?? false);
  const codReason =
    preview?.payment_method_status.cod_disabled_reason ??
    (user?.is_cod_blocked ? 'ACCOUNT_COD_BLOCKED' : null);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Xác nhận đặt hàng</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Idempotency-Key phiên hiện tại:{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700">
              {idempotencyKey}
            </code>
          </p>
        </div>
        <Link href="/cart" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
          ← Quay lại giỏ hàng
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {/* 1. Địa chỉ nhận hàng */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
                <MapPin className="h-4 w-4 text-indigo-600" />
                1. Địa chỉ nhận hàng
              </h2>
              {user?.saved_addresses?.length ? (
                <button
                  type="button"
                  onClick={() => setUseCustomAddr((v) => !v)}
                  className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                >
                  {useCustomAddr ? 'Chọn từ địa chỉ đã lưu' : '+ Nhập địa chỉ mới'}
                </button>
              ) : null}
            </div>

            {!useCustomAddr && user?.saved_addresses?.length ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {user.saved_addresses.map((addr, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedAddrIdx(idx)}
                    className={`rounded-xl border p-3.5 text-left text-xs transition ${
                      selectedAddrIdx === idx
                        ? 'border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-600'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {addr.recipient_name} ({addr.label || 'Địa chỉ'})
                      </span>
                      {addr.is_default ? (
                        <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                          Mặc định
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-slate-600">{addr.phone}</p>
                    <p className="mt-0.5 text-slate-500">
                      {addr.street_address} (Tỉnh {addr.province_code})
                    </p>
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {PROVINCE_PRESETS.map((preset) => (
                    <button
                      key={preset.province_code}
                      type="button"
                      onClick={() =>
                        setCustomAddr((a) => ({
                          ...a,
                          province_code: preset.province_code,
                          district_code: preset.district_code,
                          ward_code: preset.ward_code,
                        }))
                      }
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                        customAddr.province_code === preset.province_code
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    placeholder="Họ tên người nhận"
                    value={customAddr.recipient_name}
                    onChange={(e) => setCustomAddr({ ...customAddr, recipient_name: e.target.value })}
                    className="h-9 rounded-lg border border-slate-200 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Số điện thoại (10 số, VD: 0909123456)"
                    value={customAddr.phone}
                    onChange={(e) => setCustomAddr({ ...customAddr, phone: e.target.value })}
                    className="h-9 rounded-lg border border-slate-200 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Số nhà, tên đường, phường/xã..."
                  value={customAddr.street_address}
                  onChange={(e) => setCustomAddr({ ...customAddr, street_address: e.target.value })}
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            )}
          </section>

          {/* 2. Danh sách sản phẩm */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">
              2. Sản phẩm đặt mua ({items.length} dòng)
            </h2>
            <div className="divide-y divide-slate-100">
              {items.map((item) => (
                <div key={item.sku_id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-100">
                    <ProductImage
                      src={item.thumbnail_url}
                      alt={item.product_name}
                      seed={item.sku_id}
                      className="h-14 w-14"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-900">{item.product_name}</p>
                    <p className="text-xs text-slate-500">
                      {formatVariantAttributes(item.variant_attributes)} • SL: {item.quantity}
                    </p>
                  </div>
                  <div className="text-right">
                    <MoneyText
                      amount={item.sale_price * item.quantity}
                      originalAmount={item.base_price * item.quantity}
                      className="text-sm font-semibold text-slate-900"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4">
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Ghi chú cho đơn hàng (tối đa 500 ký tự)
              </label>
              <input
                type="text"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Giao giờ hành chính..."
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </section>

          {/* 3. Đơn vị vận chuyển */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Truck className="h-4 w-4 text-indigo-600" />
              3. Đơn vị vận chuyển (3PL)
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {CARRIER_OPTIONS.map((c) => {
                const selected = carrierCode === c.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => setCarrierCode(c.code)}
                    className={`rounded-xl border p-3 text-left transition ${
                      selected
                        ? 'border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-600'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <p className="text-sm font-semibold text-slate-900">{c.name}</p>
                    <p className="text-xs text-slate-500">{c.desc}</p>
                  </button>
                );
              })}
            </div>
            {preview?.shipping_quote ? (
              <p className="mt-3 text-xs text-slate-600">
                Dự kiến giao:{' '}
                <b className="text-slate-900">{formatDate(preview.shipping_quote.estimated_delivery_date)}</b>
                {' • '}Tổng khối lượng: <b>{preview.shipping_quote.total_weight_grams}g</b>
              </p>
            ) : null}
          </section>

          {/* 4. Mã giảm giá */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Tag className="h-4 w-4 text-indigo-600" />
              4. Mã giảm giá (BR-04)
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Voucher Đơn hàng (ORDER)</span>
                  <button
                    type="button"
                    onClick={() => setPickerScope('ORDER')}
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    Chọn mã
                  </button>
                </div>
                <input
                  type="text"
                  value={orderVoucherCode}
                  onChange={(e) => setOrderVoucherCode(e.target.value.toUpperCase())}
                  placeholder="VD: GIAM50K, GIAM10PT..."
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs uppercase focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="rounded-xl border border-slate-200 p-3">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Voucher Vận chuyển (SHIPPING)</span>
                  <button
                    type="button"
                    onClick={() => setPickerScope('SHIPPING')}
                    className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    Chọn mã
                  </button>
                </div>
                <input
                  type="text"
                  value={shippingVoucherCode}
                  onChange={(e) => setShippingVoucherCode(e.target.value.toUpperCase())}
                  placeholder="VD: FREESHIP30K..."
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs uppercase focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            {voucherError ? (
              <div className="mt-3 flex items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
                  {voucherError}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOrderVoucherCode('');
                    setShippingVoucherCode('');
                    setVoucherError(null);
                  }}
                  className="shrink-0 font-semibold underline"
                >
                  Xóa mã
                </button>
              </div>
            ) : null}
          </section>

          {/* 5. Phương thức thanh toán */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-slate-900">
              <CreditCard className="h-4 w-4 text-indigo-600" />
              5. Phương thức thanh toán
            </h2>

            {preview?.payment_method_status.is_zero_amount_order ? (
              <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                <Sparkles className="h-4 w-4 shrink-0 text-emerald-600" />
                Đơn hàng 0 ₫ — Hệ thống sẽ tự động xác nhận thanh toán không cần qua cổng thanh toán.
              </div>
            ) : null}

            <div className="space-y-2">
              {PAYMENT_METHODS.map((pm) => {
                const comingSoon = COMING_SOON_METHODS.has(pm);
                const disabled = comingSoon || (pm === 'COD' && !codAllowed);
                const selected = paymentMethod === pm;
                return (
                  <label
                    key={pm}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition ${
                      disabled
                        ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                        : selected
                        ? 'cursor-pointer border-indigo-600 bg-indigo-50/60 ring-1 ring-indigo-600'
                        : 'cursor-pointer border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="payment_method"
                        value={pm}
                        checked={selected}
                        disabled={disabled}
                        onChange={() => setPaymentMethod(pm)}
                        className="h-4 w-4 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="font-medium">{PAYMENT_METHOD_LABELS[pm]}</span>
                    </div>

                    {comingSoon ? (
                      <span className="inline-flex items-center rounded bg-slate-200/80 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                        Sắp ra mắt
                      </span>
                    ) : disabled ? (
                      <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-800">
                        <ShieldAlert className="h-3 w-3" />
                        {codReason === 'ACCOUNT_COD_BLOCKED'
                          ? 'Tài khoản bị khóa COD'
                          : 'Vượt hạn mức COD 5.000.000đ'}
                      </span>
                    ) : null}
                  </label>
                );
              })}
            </div>
          </section>
        </div>

        {/* 6. Tóm tắt thanh toán */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Chi tiết thanh toán</h2>
              {previewLoading ? <Loader2 className="h-4 w-4 animate-spin text-indigo-600" /> : null}
            </div>

            {previewError ? (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                {previewError}
              </div>
            ) : null}

            {preview ? (
              <div className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Tạm tính (giá gốc)</span>
                  <span>{formatVnd(preview.pricing.subtotal)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Giảm giá sản phẩm</span>
                  <span>−{formatVnd(preview.pricing.product_discount_amount)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Voucher đơn hàng</span>
                  <span>−{formatVnd(preview.pricing.order_voucher_discount)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Phí vận chuyển ({preview.shipping_quote.carrier_code})</span>
                  <span>{formatVnd(preview.pricing.shipping_fee)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Giảm phí vận chuyển</span>
                  <span>−{formatVnd(preview.pricing.shipping_voucher_discount)}</span>
                </div>

                <div className="border-t border-slate-200 pt-3">
                  <div className="flex items-baseline justify-between">
                    <span className="font-semibold text-slate-900">Tổng thanh toán</span>
                    <span className="text-2xl font-bold text-indigo-700">
                      {formatVnd(preview.pricing.total_amount)}
                    </span>
                  </div>
                  {preview.pricing.total_discount_amount > 0 ? (
                    <p className="mt-1 text-right text-xs text-emerald-700">
                      Tiết kiệm {formatVnd(preview.pricing.total_discount_amount)}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="mt-4 text-xs text-slate-500">
                {addressReady
                  ? 'Đang tính toán...'
                  : 'Nhập đầy đủ địa chỉ nhận hàng để xem phí ship và tổng thanh toán.'}
              </p>
            )}

            <button
              type="button"
              disabled={placing || previewLoading || !preview || !addressReady || Boolean(voucherError)}
              onClick={handlePlaceOrder}
              className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {placing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {placingLabel}
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Đặt hàng ngay
                </>
              )}
            </button>

            <p className="mt-2.5 text-center text-[11px] text-slate-400">
              Bảo vệ chống bấm đúp (EX-06) • Đối chiếu giá (EX-05) • Khóa tồn kho 15 phút
            </p>
          </div>
        </aside>
      </div>

      {pickerScope ? (
        <VoucherPickerModal
          open={pickerScope !== null}
          onClose={() => setPickerScope(null)}
          scope={pickerScope}
          merchandiseAmount={merchandiseAmount}
          skuIds={skuIds}
          selectedCode={pickerScope === 'ORDER' ? orderVoucherCode : shippingVoucherCode}
          onSelect={(code) => {
            if (pickerScope === 'ORDER') setOrderVoucherCode(code);
            else setShippingVoucherCode(code);
          }}
        />
      ) : null}

      <Ex01OutOfStockModal
        details={ex01Details}
        onClose={() => setEx01Details(null)}
        onApplyFixes={handleApplyEx01}
      />

      <Ex05PriceChangedModal
        details={ex05Details}
        submitting={placing}
        onClose={() => setEx05Details(null)}
        onConfirmNewPrices={handleConfirmEx05}
      />
    </main>
  );
}
