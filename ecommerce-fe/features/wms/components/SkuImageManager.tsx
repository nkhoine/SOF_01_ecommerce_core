'use client';

import React, { useEffect, useState } from 'react';
import { ImagePlus, Loader2, RefreshCcw, Upload } from 'lucide-react';
import { getProductDetail, listProducts } from '@/features/catalog/api';
import { uploadSkuImage } from '@/features/wms/api';
import type { ProductDetail } from '@/lib/api-types';
import { formatVariantAttributes, formatVnd } from '@/lib/format';
import { ApiClientError } from '@/lib/http';
import { useToast } from '@/components/ToastProvider';
import { ProductImage } from '@/components/ProductImage';
import { EmptyState, LoadingSpinner } from '@/components/Feedback';

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function SkuImageManager() {
  const toast = useToast();
  const [products, setProducts] = useState<ProductDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [uploadingSkuId, setUploadingSkuId] = useState<number | null>(null);
  const [previews, setPreviews] = useState<Record<number, string>>({});

  useEffect(() => {
    let active = true;

    const loadAll = async () => {
      try {
        const listRes = await listProducts({ page: 1, page_size: 50 });
        const details = await Promise.all(
          listRes.data.items.map((p) => getProductDetail(p.slug).then((r) => r.data))
        );
        if (active) {
          setProducts(details);
        }
      } catch (err) {
        if (active) {
          toast.error('Không tải được danh sách SKU', err instanceof Error ? err.message : undefined);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadAll();
    return () => {
      active = false;
    };
  }, [reloadTick, toast]);

  useEffect(() => {
    return () => {
      Object.values(previews).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [previews]);

  const handleFileChange = async (skuId: number, skuCode: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Định dạng không hỗ trợ', 'Chỉ chấp nhận ảnh JPG, PNG hoặc WebP.');
      return;
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      toast.error('Ảnh quá lớn', 'Dung lượng tối đa cho phép là 2MB.');
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setPreviews((prev) => {
      if (prev[skuId]) URL.revokeObjectURL(prev[skuId]);
      return { ...prev, [skuId]: previewUrl };
    });

    setUploadingSkuId(skuId);
    try {
      const res = await uploadSkuImage(skuId, file);
      const newUrl = res.data.thumbnail_url;

      setProducts((prev) =>
        prev.map((prod) => ({
          ...prod,
          skus: prod.skus.map((s) =>
            s.sku_id === skuId ? { ...s, thumbnail_url: newUrl } : s
          ),
        }))
      );

      setPreviews((prev) => {
        const next = { ...prev };
        if (next[skuId]) {
          URL.revokeObjectURL(next[skuId]);
          delete next[skuId];
        }
        return next;
      });

      toast.success(`Đã cập nhật ảnh cho ${skuCode}`, newUrl);
    } catch (err) {
      setPreviews((prev) => {
        const next = { ...prev };
        if (next[skuId]) {
          URL.revokeObjectURL(next[skuId]);
          delete next[skuId];
        }
        return next;
      });
      toast.error(
        'Tải ảnh lên thất bại',
        err instanceof ApiClientError ? err.message : 'Vui lòng thử lại.'
      );
    } finally {
      setUploadingSkuId(null);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Đang tải danh sách sản phẩm & SKU..." />;
  }

  if (products.length === 0) {
    return <EmptyState title="Không có sản phẩm nào" />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
        <p className="inline-flex items-center gap-2">
          <ImagePlus className="h-4 w-4 text-indigo-600" />
          Chấp nhận <b>JPG, PNG, WebP</b> (tối đa <b>2MB</b>). File lưu tại{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-800">
            BE/public/uploads/skus/
          </code>
          .
        </p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            setReloadTick((n) => n + 1);
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCcw className="h-3.5 w-3.5" />
          Tải lại
        </button>
      </div>

      {products.map((product) => (
        <section
          key={product.product_id}
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
        >
          <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-900">
              {product.product_name}
              {product.category_name ? (
                <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200">
                  {product.category_name}
                </span>
              ) : null}
            </h2>
          </div>

          <div className="divide-y divide-slate-100">
            {product.skus.map((sku) => {
              const isUploading = uploadingSkuId === sku.sku_id;
              const previewSrc = previews[sku.sku_id];
              const displayUrl = previewSrc ?? sku.thumbnail_url;
              const variantText = formatVariantAttributes(sku.variant_attributes);

              return (
                <div
                  key={sku.sku_id}
                  className="flex flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      {previewSrc ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={previewSrc}
                          alt={sku.sku_code}
                          className="h-16 w-16 object-cover"
                        />
                      ) : (
                        <ProductImage
                          src={sku.thumbnail_url}
                          alt={sku.sku_code}
                          seed={sku.sku_id}
                          className="h-16 w-16"
                        />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-900">
                          {sku.sku_code}
                        </code>
                        <span className="text-xs font-medium text-slate-600">
                          #{sku.sku_id} {variantText ? `• ${variantText}` : ''}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Giá: <b>{formatVnd(sku.sale_price)}</b> • Tồn khả dụng: <b>{sku.available_stock}</b>
                      </p>
                      <p className="mt-0.5 max-w-md truncate font-mono text-[11px] text-slate-400">
                        {displayUrl ?? 'Chưa có ảnh'}
                      </p>
                    </div>
                  </div>

                  <label
                    className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                      isUploading
                        ? 'cursor-wait border-slate-200 bg-slate-100 text-slate-500'
                        : 'border-indigo-600 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                    }`}
                  >
                    {isUploading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Đang tải lên...
                      </>
                    ) : (
                      <>
                        <Upload className="h-3.5 w-3.5" />
                        Tải ảnh lên
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingSkuId !== null}
                      onChange={(e) => void handleFileChange(sku.sku_id, sku.sku_code, e)}
                      className="sr-only"
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
