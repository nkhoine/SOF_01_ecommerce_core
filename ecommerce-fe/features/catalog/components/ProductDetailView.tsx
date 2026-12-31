'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Box, Check, Minus, Plus, Scale, ShoppingCart, Zap } from 'lucide-react';
import { getProductDetail, getRelatedProducts } from '@/features/catalog/api';
import { addCartItem } from '@/features/cart/api';
import { useAuth } from '@/features/auth/AuthProvider';
import { useToast } from '@/components/ToastProvider';
import type { ProductDetail, ProductListItem, ProductSku } from '@/lib/api-types';
import { CHECKOUT_STORAGE_KEY } from '@/lib/constants';
import { formatVariantAttributes } from '@/lib/format';
import { ApiClientError } from '@/lib/http';
import { MoneyText } from '@/components/MoneyText';
import { ProductImage } from '@/components/ProductImage';
import { EmptyState, LoadingSpinner } from '@/components/Feedback';

export function ProductDetailView({ slug }: { slug: string }) {
  const router = useRouter();
  const { user, refreshCartCount } = useAuth();
  const toast = useToast();

  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [selectedSkuId, setSelectedSkuId] = useState<number | null>(null);
  const [qty, setQty] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<ProductListItem[]>([]);
  const [relatedLoading, setRelatedLoading] = useState(false);

  useEffect(() => {
    let active = true;

    getProductDetail(slug)
      .then((res) => {
        if (!active) return;
        setProduct(res.data);
        setErrorMsg(null);
        const firstInStock = res.data.skus.find((s) => s.available_stock > 0) ?? res.data.skus[0];
        setSelectedSkuId(firstInStock?.sku_id ?? null);
        setQty(1);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Không tìm thấy sản phẩm.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!product) {
      setRelatedProducts([]);
      return;
    }
    let active = true;
    setRelatedLoading(true);
    getRelatedProducts(product.product_id, 4)
      .then((res) => {
        if (!active) return;
        setRelatedProducts(res.data.items ?? []);
      })
      .catch(() => {
        if (!active) return;
        setRelatedProducts([]);
      })
      .finally(() => {
        if (active) setRelatedLoading(false);
      });
    return () => {
      active = false;
    };
  }, [product]);

  const selectedSku: ProductSku | null = useMemo(() => {
    if (!product || !selectedSkuId) return null;
    return product.skus.find((s) => s.sku_id === selectedSkuId) ?? null;
  }, [product, selectedSkuId]);

  const maxQty = selectedSku ? Math.max(0, selectedSku.available_stock) : 0;

  const handleSelectSku = (sku: ProductSku) => {
    setSelectedSkuId(sku.sku_id);
    setQty(sku.available_stock > 0 ? 1 : 0);
  };

  const ensureBuyer = (): boolean => {
    if (!user) {
      toast.info('Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng');
      router.push(`/login?next=${encodeURIComponent(`/products/${slug}`)}`);
      return false;
    }
    if (user.role !== 'BUYER') {
      toast.warning('Chỉ tài khoản BUYER mới có thể thêm vào giỏ hàng / đặt mua.');
      return false;
    }
    return true;
  };

  const handleAddToCart = async () => {
    if (!selectedSku || !ensureBuyer()) return;
    if (qty <= 0 || maxQty <= 0) {
      toast.error('Sản phẩm hiện đang hết hàng');
      return;
    }

    setSubmitting(true);
    try {
      await addCartItem(selectedSku.sku_id, qty);
      await refreshCartCount();
      toast.success(
        'Đã thêm vào giỏ hàng',
        `${product?.product_name} (${formatVariantAttributes(selectedSku.variant_attributes)}) x${qty}`
      );
    } catch (err) {
      if (err instanceof ApiClientError) {
        toast.error('Không thể thêm vào giỏ', err.message);
      } else {
        toast.error('Đã xảy ra lỗi khi thêm vào giỏ hàng');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleBuyNow = () => {
    if (!selectedSku || !product || !ensureBuyer()) return;
    if (qty <= 0 || maxQty <= 0) {
      toast.error('Sản phẩm hiện đang hết hàng');
      return;
    }

    sessionStorage.setItem(
      CHECKOUT_STORAGE_KEY,
      JSON.stringify([
        {
          sku_id: selectedSku.sku_id,
          sku_code: selectedSku.sku_code,
          product_name: product.product_name,
          variant_attributes: selectedSku.variant_attributes,
          thumbnail_url: selectedSku.thumbnail_url,
          quantity: qty,
          base_price: selectedSku.base_price,
          sale_price: selectedSku.sale_price,
          available_stock: selectedSku.available_stock,
          weight_grams: selectedSku.weight_grams,
        },
      ])
    );
    router.push('/checkout');
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <LoadingSpinner label="Đang tải thông tin sản phẩm..." />
      </main>
    );
  }

  if (errorMsg || !product) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <EmptyState
          title="Không tìm thấy sản phẩm"
          description={errorMsg ?? undefined}
          action={
            <Link
              href="/"
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Quay lại cửa hàng
            </Link>
          }
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <Link
        href="/"
        className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Quay lại danh sách sản phẩm
      </Link>

      <div className="grid grid-cols-1 gap-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:grid-cols-12 lg:p-8">
        <div className="lg:col-span-5">
          <div className="aspect-square overflow-hidden rounded-2xl border border-slate-100">
            <ProductImage
              src={selectedSku?.thumbnail_url}
              alt={product.product_name}
              seed={product.product_id}
            />
          </div>
        </div>

        <div className="flex flex-col lg:col-span-7">
          {product.category_name ? (
            <span className="w-fit rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
              {product.category_name}
            </span>
          ) : null}

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
            {product.product_name}
          </h1>

          {selectedSku ? (
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span>
                Mã SKU: <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700">{selectedSku.sku_code}</code>
              </span>
              <span
                className={`rounded-md px-2 py-0.5 font-medium ${
                  maxQty > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                }`}
              >
                {maxQty > 0 ? `Tồn khả dụng: ${maxQty}` : 'Hết hàng'}
              </span>
            </div>
          ) : null}

          <div className="mt-5 rounded-xl bg-slate-50 p-4">
            {selectedSku ? (
              <MoneyText
                amount={selectedSku.sale_price}
                originalAmount={selectedSku.base_price}
                className="text-3xl font-bold text-indigo-700"
                originalClassName="text-base text-slate-400 line-through"
              />
            ) : (
              <span className="text-sm text-slate-500">Vui lòng chọn biến thể</span>
            )}
          </div>

          <div className="mt-6">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Chọn biến thể (SKU)
            </h2>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {product.skus.map((sku) => {
                const isSelected = sku.sku_id === selectedSkuId;
                const isOut = sku.available_stock <= 0;
                const label = formatVariantAttributes(sku.variant_attributes) || sku.sku_code;
                return (
                  <button
                    key={sku.sku_id}
                    type="button"
                    onClick={() => handleSelectSku(sku)}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className={`truncate font-medium ${isOut ? 'text-slate-400' : 'text-slate-900'}`}>
                        {label}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {isOut ? 'Hết hàng' : `Còn ${sku.available_stock}`}
                      </p>
                    </div>
                    {isSelected ? <Check className="h-4 w-4 shrink-0 text-indigo-600" /> : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Số lượng
              </p>
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white">
                <button
                  type="button"
                  disabled={qty <= 1 || maxQty <= 0}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="flex h-10 w-10 items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  aria-label="Giảm số lượng"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="number"
                  min={maxQty > 0 ? 1 : 0}
                  max={maxQty}
                  value={qty}
                  disabled={maxQty <= 0}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (!Number.isFinite(v)) return;
                    setQty(Math.max(1, Math.min(maxQty, Math.floor(v))));
                  }}
                  className="h-10 w-14 border-x border-slate-200 text-center text-sm font-semibold text-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={qty >= maxQty || maxQty <= 0}
                  onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                  className="flex h-10 w-10 items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  aria-label="Tăng số lượng"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {selectedSku ? (
              <div className="flex flex-wrap gap-4 pt-5 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Scale className="h-4 w-4 text-slate-400" />
                  {selectedSku.weight_grams}g
                </span>
                {selectedSku.dimensions_cm ? (
                  <span className="inline-flex items-center gap-1">
                    <Box className="h-4 w-4 text-slate-400" />
                    {selectedSku.dimensions_cm.l}×{selectedSku.dimensions_cm.w}×{selectedSku.dimensions_cm.h} cm
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={submitting || !selectedSku || maxQty <= 0}
              onClick={handleAddToCart}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-indigo-600 bg-indigo-50 px-5 py-3 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 sm:flex-none"
            >
              <ShoppingCart className="h-4 w-4" />
              {maxQty <= 0 ? 'Hết hàng' : submitting ? 'Đang thêm...' : 'Thêm vào giỏ'}
            </button>

            <button
              type="button"
              disabled={submitting || !selectedSku || maxQty <= 0}
              onClick={handleBuyNow}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:flex-none"
            >
              <Zap className="h-4 w-4" />
              Mua ngay
            </button>
          </div>

          {product.description ? (
            <div className="mt-8 border-t border-slate-100 pt-5">
              <h2 className="text-sm font-semibold text-slate-900">Mô tả sản phẩm</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{product.description}</p>
            </div>
          ) : null}
        </div>
      </div>

      {relatedLoading || relatedProducts.length > 0 ? (
        <section className="mt-10">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              Sản phẩm tương tự
            </h2>
          </div>

          {relatedLoading ? (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {relatedProducts.map((item) => (
                <Link
                  key={item.product_id}
                  href={`/products/${encodeURIComponent(item.slug)}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:border-indigo-300 hover:shadow-md"
                >
                  <div className="relative aspect-square overflow-hidden border-b border-slate-100 bg-slate-50">
                    <ProductImage
                      src={item.thumbnail_url}
                      alt={item.product_name}
                      seed={item.product_id}
                      className="h-full w-full transition duration-300 group-hover:scale-105"
                    />
                    {item.total_available_stock <= 0 ? (
                      <span className="absolute right-2.5 top-2.5 rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                        Hết hàng
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-1 flex-col p-3.5">
                    {item.category_name ? (
                      <span className="mb-1 text-[11px] font-medium text-indigo-600">
                        {item.category_name}
                      </span>
                    ) : null}
                    <h3 className="line-clamp-2 text-sm font-semibold text-slate-900 group-hover:text-indigo-700">
                      {item.product_name}
                    </h3>
                    <div className="mt-auto pt-2.5">
                      <MoneyText
                        amount={item.min_sale_price}
                        className="text-sm font-bold text-indigo-700"
                      />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </main>
  );
}
