'use client';

import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Edit3,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  createAdminProduct,
  createAdminSku,
  deleteAdminProduct,
  deleteAdminSku,
  listAdminCategories,
  listAdminProducts,
  updateAdminProduct,
  updateAdminSku,
  type AdminCategory,
  type AdminProduct,
  type AdminSku,
  type CatalogStatus,
} from '@/features/catalog/admin-api';
import { listCategories } from '@/features/catalog/api';
import { uploadSkuImage } from '@/features/wms/api';
import { PRODUCT_CATEGORIES } from '@/lib/constants';
import type { ApiPagination } from '@/lib/api-types';
import { formatVariantAttributes, formatVnd } from '@/lib/format';
import { ApiClientError } from '@/lib/http';
import { useToast } from '@/components/ToastProvider';
import { ProductImage } from '@/components/ProductImage';
import { Pagination } from '@/components/Pagination';
import { Modal } from '@/components/Modal';
import { EmptyState, LoadingSpinner } from '@/components/Feedback';

const STATUS_BADGE: Record<CatalogStatus, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  HIDDEN: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  DISCONTINUED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
};

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

type AttrPair = { key: string; value: string };

const ATTR_PRESETS: Array<{ label: string; pairs: AttrPair[] }> = [
  { label: 'Thời trang (Màu / Size)', pairs: [{ key: 'color', value: '' }, { key: 'size', value: '' }] },
  { label: 'Đồ ăn (Vị / Khối lượng)', pairs: [{ key: 'flavor', value: '' }, { key: 'weight', value: '' }] },
  { label: 'Công nghệ (Màu / Cấu hình)', pairs: [{ key: 'color', value: '' }, { key: 'spec', value: '' }] },
  { label: 'Không biến thể', pairs: [] },
];

function pairsToObject(pairs: AttrPair[]): Record<string, string> {
  const obj: Record<string, string> = {};
  for (const p of pairs) {
    const k = p.key.trim();
    const v = p.value.trim();
    if (k && v) {
      obj[k] = v;
    }
  }
  return obj;
}

function objectToPairs(obj: Record<string, string> | undefined | null): AttrPair[] {
  if (!obj || typeof obj !== 'object') return [];
  return Object.entries(obj).map(([key, value]) => ({ key, value: String(value ?? '') }));
}

function VariantPairsEditor({
  pairs,
  onChange,
}: {
  pairs: AttrPair[];
  onChange: (next: AttrPair[]) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold text-slate-700">Thuộc tính biến thể (tùy chọn)</label>
        <div className="flex flex-wrap gap-1">
          {ATTR_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onChange(preset.pairs.map((p) => ({ ...p })))}
              className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {pairs.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
          Chưa có thuộc tính (phù hợp sản phẩm không có phân loại).
        </p>
      ) : (
        <div className="space-y-1.5">
          {pairs.map((pair, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type="text"
                value={pair.key}
                onChange={(e) => {
                  const next = pairs.map((p, i) => (i === idx ? { ...p, key: e.target.value } : p));
                  onChange(next);
                }}
                placeholder="Tên thuộc tính (vd: flavor, weight, color...)"
                className="h-8 w-2/5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
              />
              <input
                type="text"
                value={pair.value}
                onChange={(e) => {
                  const next = pairs.map((p, i) => (i === idx ? { ...p, value: e.target.value } : p));
                  onChange(next);
                }}
                placeholder="Giá trị (vd: Cay, 500g, Đen...)"
                className="h-8 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
              />
              <button
                type="button"
                onClick={() => onChange(pairs.filter((_, i) => i !== idx))}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                title="Xóa thuộc tính"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => onChange([...pairs, { key: '', value: '' }])}
        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
      >
        <Plus className="h-3 w-3" />
        Thêm thuộc tính
      </button>
    </div>
  );
}

export function ProductManager({ onOpenCategories }: { onOpenCategories?: () => void } = {}) {
  const toast = useToast();

  const [categoryOptions, setCategoryOptions] = useState<string[]>([...PRODUCT_CATEGORIES]);
  const [adminCategories, setAdminCategories] = useState<AdminCategory[]>([]);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [category, setCategory] = useState('Tất cả');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [reloadTick, setReloadTick] = useState(0);

  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [pagination, setPagination] = useState<ApiPagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [uploadingSkuId, setUploadingSkuId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    listCategories()
      .then((res) => {
        if (!active) return;
        const merged = Array.from(
          new Set([...PRODUCT_CATEGORIES.filter((c) => c !== 'Tất cả'), ...res.data.items])
        );
        setCategoryOptions(['Tất cả', ...merged]);
      })
      .catch(() => {});
    listAdminCategories()
      .then((res) => {
        if (!active) return;
        setAdminCategories(res.data.items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const [initLen, setInitLen] = useState('');
  const [initWid, setInitWid] = useState('');
  const [initHei, setInitHei] = useState('');
  const [skuLen, setSkuLen] = useState('');
  const [skuWid, setSkuWid] = useState('');
  const [skuHei, setSkuHei] = useState('');
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodSlug, setProdSlug] = useState('');
  const [prodCategoryId, setProdCategoryId] = useState<number | ''>('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodStatus, setProdStatus] = useState<CatalogStatus>('ACTIVE');
  // SKU đầu tiên khi tạo sản phẩm mới
  const [initSkuCode, setInitSkuCode] = useState('');
  const [initAttrs, setInitAttrs] = useState<AttrPair[]>([]);
  const [initBasePrice, setInitBasePrice] = useState(250000);
  const [initSalePrice, setInitSalePrice] = useState(199000);
  const [initOnHand, setInitOnHand] = useState(10);
  const [initWeight, setInitWeight] = useState(250);

  // Modal SKU (Tạo / Sửa)
  const [skuModalProduct, setSkuModalProduct] = useState<AdminProduct | null>(null);
  const [editingSku, setEditingSku] = useState<AdminSku | null>(null);
  const [skuCode, setSkuCode] = useState('');
  const [skuAttrs, setSkuAttrs] = useState<AttrPair[]>([]);
  const [skuBasePrice, setSkuBasePrice] = useState(0);
  const [skuSalePrice, setSkuSalePrice] = useState(0);
  const [skuWeight, setSkuWeight] = useState(250);
  const [skuOnHand, setSkuOnHand] = useState(0);
  const [skuStatus, setSkuStatus] = useState<CatalogStatus>('ACTIVE');

  // Modal Xóa mềm
  const [softDeleteTarget, setSoftDeleteTarget] = useState<
    | { kind: 'product'; item: AdminProduct }
    | { kind: 'sku'; item: AdminSku }
    | null
  >(null);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const res = await listAdminProducts({
          keyword: appliedKeyword || undefined,
          category: category !== 'Tất cả' ? category : undefined,
          status: status || undefined,
          page,
          page_size: 10,
        });
        if (!active) return;
        setProducts(res.data.items);
        setPagination(res.meta.pagination ?? null);
        if (res.data.items.length > 0) {
          setExpandedIds((prev) => (prev.size > 0 ? prev : new Set([res.data.items[0].product_id])));
        }
      } catch (err) {
        if (active) {
          toast.error('Không tải được danh sách sản phẩm', err instanceof Error ? err.message : undefined);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [appliedKeyword, category, status, page, reloadTick, toast]);

  const refresh = () => {
    setLoading(true);
    setReloadTick((n) => n + 1);
  };

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openCreateProduct = () => {
    setEditingProduct(null);
    setProdName('');
    setProdSlug('');
    setProdCategoryId(adminCategories[0]?.category_id ?? '');
    setProdDesc('');
    setProdStatus('ACTIVE');
    setInitSkuCode('');
    setInitAttrs([]);
    setInitBasePrice(250000);
    setInitSalePrice(199000);
    setInitOnHand(10);
    setInitWeight(250);
    setProductModalOpen(true);
  };

  const openEditProduct = (p: AdminProduct) => {
    setEditingProduct(p);
    setProdName(p.product_name);
    setProdSlug(p.slug);
    setProdCategoryId(p.category_id ?? '');
    setProdDesc(p.description ?? '');
    setProdStatus(p.status);
    setProductModalOpen(true);
  };

  const openCreateSku = (p: AdminProduct) => {
    setSkuModalProduct(p);
    setEditingSku(null);
    setSkuCode('');
    setSkuAttrs([]);
    setSkuBasePrice(200000);
    setSkuSalePrice(180000);
    setSkuWeight(250);
    setSkuLen('');
    setSkuWid('');
    setSkuHei('');
    setSkuOnHand(10);
    setSkuStatus('ACTIVE');
  };

  const openEditSku = (p: AdminProduct, s: AdminSku) => {
    setSkuModalProduct(p);
    setEditingSku(s);
    setSkuCode(s.sku_code);
    setSkuAttrs(objectToPairs(s.variant_attributes));
    setSkuBasePrice(s.base_price);
    setSkuSalePrice(s.sale_price);
    setSkuWeight(s.weight_grams);
    setSkuLen(s.dimensions_cm?.l != null ? String(s.dimensions_cm.l) : '');
    setSkuWid(s.dimensions_cm?.w != null ? String(s.dimensions_cm.w) : '');
    setSkuHei(s.dimensions_cm?.h != null ? String(s.dimensions_cm.h) : '');
    setSkuOnHand(s.on_hand);
    setSkuStatus(s.status);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) {
      toast.warning('Vui lòng nhập tên sản phẩm.');
      return;
    }

    if (!editingProduct && initSkuCode.trim()) {
      if (initSalePrice > initBasePrice) {
        toast.warning('Giá bán không được lớn hơn giá gốc.');
        return;
      }
    }

    setBusy(true);
    try {
      if (editingProduct) {
        await updateAdminProduct(editingProduct.product_id, {
          product_name: prodName.trim(),
          slug: prodSlug.trim() || undefined,
          category_id: prodCategoryId === '' ? null : Number(prodCategoryId),
          description: prodDesc.trim() || null,
          status: prodStatus,
        });
        toast.success('Đã cập nhật sản phẩm');
      } else {
        const res = await createAdminProduct({
          product_name: prodName.trim(),
          slug: prodSlug.trim() || undefined,
          category_id: prodCategoryId === '' ? null : Number(prodCategoryId),
          description: prodDesc.trim() || null,
          status: prodStatus,
          skus: initSkuCode.trim()
            ? [
                {
                  sku_code: initSkuCode.trim().toUpperCase(),
                  variant_attributes: pairsToObject(initAttrs),
                  base_price: Math.max(0, Number(initBasePrice)),
                  sale_price: Math.max(0, Number(initSalePrice)),
                  weight_grams: Math.max(0, Number(initWeight)),
                  dimensions_cm:
                    initLen && initWid && initHei
                      ? { l: Number(initLen), w: Number(initWid), h: Number(initHei) }
                      : null,
                  on_hand: Math.max(0, Number(initOnHand)),
                  status: 'ACTIVE',
                },
              ]
            : [],
        });
        setExpandedIds((prev) => new Set(prev).add(res.data.product_id));
        toast.success('Đã tạo sản phẩm mới', res.data.slug);
      }
      setProductModalOpen(false);
      refresh();
    } catch (err) {
      toast.error(
        'Lưu sản phẩm thất bại',
        err instanceof ApiClientError ? err.message : undefined
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSku = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skuModalProduct || !skuCode.trim()) {
      toast.warning('Vui lòng nhập mã SKU.');
      return;
    }
    if (skuSalePrice > skuBasePrice) {
      toast.warning('Giá bán (sale_price) không được lớn hơn giá gốc (base_price).');
      return;
    }
    if (editingSku && skuOnHand < editingSku.reserved) {
      toast.warning(`Tồn vật lý (on_hand) không được nhỏ hơn số đang giữ chỗ (${editingSku.reserved}).`);
      return;
    }

    const variantObj = pairsToObject(skuAttrs);

    const dims =
      skuLen.trim() && skuWid.trim() && skuHei.trim()
        ? { l: Number(skuLen), w: Number(skuWid), h: Number(skuHei) }
        : null;

    setBusy(true);
    try {
      if (editingSku) {
        await updateAdminSku(editingSku.sku_id, {
          sku_code: skuCode.trim().toUpperCase(),
          variant_attributes: variantObj,
          base_price: Math.max(0, Number(skuBasePrice)),
          sale_price: Math.max(0, Number(skuSalePrice)),
          weight_grams: Math.max(0, Number(skuWeight)),
          dimensions_cm: dims,
          on_hand: Math.max(0, Number(skuOnHand)),
          status: skuStatus,
        });
        toast.success('Đã cập nhật SKU', skuCode.toUpperCase());
      } else {
        await createAdminSku(skuModalProduct.product_id, {
          sku_code: skuCode.trim().toUpperCase(),
          variant_attributes: variantObj,
          base_price: Math.max(0, Number(skuBasePrice)),
          sale_price: Math.max(0, Number(skuSalePrice)),
          weight_grams: Math.max(0, Number(skuWeight)),
          dimensions_cm: dims,
          on_hand: Math.max(0, Number(skuOnHand)),
          status: skuStatus,
        });
        toast.success('Đã thêm SKU mới', skuCode.toUpperCase());
      }
      setSkuModalProduct(null);
      setEditingSku(null);
      refresh();
    } catch (err) {
      toast.error('Lưu SKU thất bại', err instanceof ApiClientError ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSoftDelete = async () => {
    if (!softDeleteTarget) return;
    setBusy(true);
    try {
      if (softDeleteTarget.kind === 'product') {
        await deleteAdminProduct(softDeleteTarget.item.product_id);
        toast.success('Đã ngừng bán sản phẩm (DISCONTINUED)');
      } else {
        await deleteAdminSku(softDeleteTarget.item.sku_id);
        toast.success('Đã ngừng bán SKU (DISCONTINUED)');
      }
      setSoftDeleteTarget(null);
      refresh();
    } catch (err) {
      toast.error('Xóa mềm thất bại', err instanceof ApiClientError ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadImage = async (sku: AdminSku, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_MIME.includes(file.type)) {
      toast.error('Chỉ chấp nhận JPG, PNG hoặc WebP.');
      return;
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      toast.error('Dung lượng ảnh tối đa là 2MB.');
      return;
    }

    setUploadingSkuId(sku.sku_id);
    try {
      const res = await uploadSkuImage(sku.sku_id, file);
      setProducts((prev) =>
        prev.map((p) => ({
          ...p,
          skus: p.skus.map((s) =>
            s.sku_id === sku.sku_id ? { ...s, thumbnail_url: res.data.thumbnail_url } : s
          ),
        }))
      );
      toast.success(`Đã cập nhật ảnh cho ${sku.sku_code}`);
    } catch (err) {
      toast.error('Tải ảnh thất bại', err instanceof ApiClientError ? err.message : undefined);
    } finally {
      setUploadingSkuId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setLoading(true);
            setAppliedKeyword(keyword.trim());
            setPage(1);
          }}
          className="flex flex-1 flex-wrap gap-2"
        >
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm tên sản phẩm, slug hoặc mã SKU..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={category}
            onChange={(e) => {
              setLoading(true);
              setCategory(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
          >
            {categoryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(e) => {
              setLoading(true);
              setStatus(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="HIDDEN">HIDDEN</option>
            <option value="DISCONTINUED">DISCONTINUED</option>
          </select>
          <button
            type="submit"
            className="h-9 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Lọc
          </button>
        </form>

        <button
          type="button"
          onClick={openCreateProduct}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Thêm sản phẩm
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Đang tải danh sách sản phẩm..." />
      ) : products.length === 0 ? (
        <EmptyState title="Không có sản phẩm nào phù hợp" />
      ) : (
        <>
          <div className="space-y-3">
            {products.map((product) => {
              const expanded = expandedIds.has(product.product_id);
              const coverImg = product.skus.find((s) => s.thumbnail_url)?.thumbnail_url ?? null;

              return (
                <section
                  key={product.product_id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleExpand(product.product_id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      {expanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200">
                        <ProductImage
                          src={coverImg}
                          alt={product.product_name}
                          className="h-12 w-12"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {product.product_name}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${STATUS_BADGE[product.status]}`}
                          >
                            {product.status}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          #{product.product_id} • <code className="font-mono">{product.slug}</code>
                          {product.category_name ? ` • ${product.category_name}` : ''} •{' '}
                          {product.skus.length} SKU
                        </p>
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openCreateSku(product)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        <Plus className="h-3 w-3" />
                        Thêm SKU
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditProduct(product)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3 w-3" />
                        Sửa
                      </button>
                      {product.status !== 'DISCONTINUED' ? (
                        <button
                          type="button"
                          onClick={() => setSoftDeleteTarget({ kind: 'product', item: product })}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="h-3 w-3" />
                          Ngừng bán
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {expanded ? (
                    <div className="border-t border-slate-100 bg-slate-50/40 px-4 py-3">
                      {product.skus.length === 0 ? (
                        <p className="py-3 text-center text-xs text-slate-500">
                          Sản phẩm chưa có SKU nào. Bấm &quot;+ Thêm SKU&quot; để bắt đầu bán.
                        </p>
                      ) : (
                        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                          <table className="w-full min-w-[780px] text-left text-xs">
                            <thead className="border-b border-slate-100 bg-slate-50 text-slate-600">
                              <tr>
                                <th className="px-3 py-2 font-semibold">Ảnh</th>
                                <th className="px-3 py-2 font-semibold">SKU / Biến thể</th>
                                <th className="px-3 py-2 text-right font-semibold">Giá gốc / Giá bán</th>
                                <th className="px-3 py-2 text-center font-semibold">Kho (Thực / Giữ / Bán)</th>
                                <th className="px-3 py-2 font-semibold">Trạng thái</th>
                                <th className="px-3 py-2 text-right font-semibold">Thao tác</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {product.skus.map((sku) => {
                                const isUp = uploadingSkuId === sku.sku_id;
                                return (
                                  <tr key={sku.sku_id}>
                                    <td className="px-3 py-2">
                                      <div className="h-12 w-12 overflow-hidden rounded-lg border border-slate-200">
                                        <ProductImage
                                          src={sku.thumbnail_url}
                                          alt={sku.sku_code}
                                          className="h-12 w-12"
                                        />
                                      </div>
                                    </td>
                                    <td className="px-3 py-2">
                                      <code className="font-mono font-bold text-slate-900">
                                        {sku.sku_code}
                                      </code>
                                      <p className="text-[11px] text-slate-500">
                                        #{sku.sku_id} • {formatVariantAttributes(sku.variant_attributes) || 'Mặc định'} • {sku.weight_grams}g
                                      </p>
                                    </td>
                                    <td className="px-3 py-2 text-right">
                                      <p className="font-bold text-indigo-700">{formatVnd(sku.sale_price)}</p>
                                      {sku.base_price > sku.sale_price ? (
                                        <p className="text-[11px] text-slate-400 line-through">
                                          {formatVnd(sku.base_price)}
                                        </p>
                                      ) : null}
                                    </td>
                                    <td className="px-3 py-2 text-center font-mono text-[11px]">
                                      <span className="font-semibold text-slate-900">{sku.on_hand}</span>
                                      {' / '}
                                      <span className="text-amber-700">{sku.reserved}</span>
                                      {' / '}
                                      <span className="font-bold text-emerald-700">{sku.available_stock}</span>
                                    </td>
                                    <td className="px-3 py-2">
                                      <span
                                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${STATUS_BADGE[sku.status]}`}
                                      >
                                        {sku.status}
                                      </span>
                                    </td>
                                    <td className="px-3 py-2">
                                      <div className="flex justify-end gap-1.5">
                                        <label
                                          className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium ${
                                            isUp
                                              ? 'border-slate-200 bg-slate-100 text-slate-500'
                                              : 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                                          }`}
                                        >
                                          {isUp ? (
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                          ) : (
                                            <Upload className="h-3 w-3" />
                                          )}
                                          Ảnh
                                          <input
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp"
                                            disabled={uploadingSkuId !== null}
                                            onChange={(e) => void handleUploadImage(sku, e)}
                                            className="sr-only"
                                          />
                                        </label>
                                        <button
                                          type="button"
                                          onClick={() => openEditSku(product, sku)}
                                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                        >
                                          Sửa
                                        </button>
                                        {sku.status !== 'DISCONTINUED' ? (
                                          <button
                                            type="button"
                                            onClick={() => setSoftDeleteTarget({ kind: 'sku', item: sku })}
                                            className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
                                          >
                                            Ẩn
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
                      )}
                    </div>
                  ) : null}
                </section>
              );
            })}
          </div>

          <Pagination
            pagination={pagination}
            onPageChange={(p) => {
              setLoading(true);
              setPage(p);
            }}
          />
        </>
      )}

      {/* Modal Thêm / Sửa Sản phẩm */}
      <Modal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? `Sửa sản phẩm #${editingProduct.product_id}` : 'Thêm sản phẩm mới'}
        maxWidthClass="max-w-xl"
        footer={
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => setProductModalOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="admin-product-form"
              disabled={busy}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {busy ? 'Đang lưu...' : editingProduct ? 'Lưu thay đổi' : 'Tạo sản phẩm'}
            </button>
          </>
        }
      >
        <form id="admin-product-form" onSubmit={(e) => void handleSaveProduct(e)} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Tên sản phẩm *</label>
            <input
              type="text"
              required
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="VD: Áo Hoodie Nỉ Bông Cao Cấp"
              className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Slug (trống = tự sinh)
              </label>
              <input
                type="text"
                value={prodSlug}
                onChange={(e) => setProdSlug(e.target.value)}
                placeholder="ao-hoodie-ni-bong"
                className="h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Danh mục</label>
              <select
                value={prodCategoryId}
                onChange={(e) =>
                  setProdCategoryId(e.target.value === '' ? '' : Number(e.target.value))
                }
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none"
              >
                <option value="">-- Chọn danh mục --</option>
                {adminCategories.map((c) => (
                  <option key={c.category_id} value={c.category_id}>
                    {c.name}
                    {!c.is_active ? ' (Đang ẩn)' : ''}
                  </option>
                ))}
              </select>
              {onOpenCategories ? (
                <button
                  type="button"
                  onClick={() => {
                    setProductModalOpen(false);
                    onOpenCategories();
                  }}
                  className="mt-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
                >
                  Chưa có danh mục? Thêm ở tab Danh mục
                </button>
              ) : null}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Mô tả</label>
              <textarea
                rows={2}
                value={prodDesc}
                onChange={(e) => setProdDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-200 p-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Trạng thái</label>
              <select
                value={prodStatus}
                onChange={(e) => setProdStatus(e.target.value as CatalogStatus)}
                className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="HIDDEN">HIDDEN</option>
                <option value="DISCONTINUED">DISCONTINUED</option>
              </select>
            </div>
          </div>

          {!editingProduct ? (
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5">
              <p className="mb-2.5 text-xs font-semibold text-indigo-900">
                SKU đầu tiên (tùy chọn — điền mã SKU để tạo kèm luôn)
              </p>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="col-span-2 sm:col-span-2">
                    <label className="text-[10px] text-slate-500">Mã SKU</label>
                    <input
                      type="text"
                      value={initSkuCode}
                      onChange={(e) => setInitSkuCode(e.target.value)}
                      placeholder="VD: SNACK-CAY-500G"
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">Giá gốc</label>
                    <input
                      type="number"
                      min={0}
                      value={initBasePrice}
                      onChange={(e) => setInitBasePrice(Number(e.target.value))}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">Giá bán</label>
                    <input
                      type="number"
                      min={0}
                      value={initSalePrice}
                      onChange={(e) => setInitSalePrice(Number(e.target.value))}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">Tồn kho</label>
                    <input
                      type="number"
                      min={0}
                      value={initOnHand}
                      onChange={(e) => setInitOnHand(Number(e.target.value))}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">Cân nặng (g)</label>
                    <input
                      type="number"
                      min={0}
                      value={initWeight}
                      onChange={(e) => setInitWeight(Number(e.target.value))}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs"
                    />
                  </div>
                </div>
                <VariantPairsEditor pairs={initAttrs} onChange={setInitAttrs} />
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-500">Dài (cm)</label>
                    <input type="number" min={0} value={initLen} onChange={(e) => setInitLen(e.target.value)} placeholder="20" className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs" />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">Rộng (cm)</label>
                    <input type="number" min={0} value={initWid} onChange={(e) => setInitWid(e.target.value)} placeholder="15" className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs" />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500">Cao (cm)</label>
                    <input type="number" min={0} value={initHei} onChange={(e) => setInitHei(e.target.value)} placeholder="5" className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs" />
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </form>
      </Modal>

      {/* Modal Thêm / Sửa SKU */}
      <Modal
        open={skuModalProduct !== null}
        onClose={() => {
          setSkuModalProduct(null);
          setEditingSku(null);
        }}
        title={
          editingSku
            ? `Sửa SKU ${editingSku.sku_code} (#${editingSku.sku_id})`
            : `Thêm SKU cho ${skuModalProduct?.product_name ?? ''}`
        }
        footer={
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setSkuModalProduct(null);
                setEditingSku(null);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              form="admin-sku-form"
              disabled={busy}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {busy ? 'Đang lưu...' : editingSku ? 'Lưu SKU' : 'Thêm SKU'}
            </button>
          </>
        }
      >
        <form id="admin-sku-form" onSubmit={(e) => void handleSaveSku(e)} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Mã SKU *</label>
              <input
                type="text"
                required
                value={skuCode}
                onChange={(e) => setSkuCode(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs uppercase"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Trạng thái</label>
              <select
                value={skuStatus}
                onChange={(e) => setSkuStatus(e.target.value as CatalogStatus)}
                className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="HIDDEN">HIDDEN</option>
                <option value="DISCONTINUED">DISCONTINUED</option>
              </select>
            </div>
          </div>

          <VariantPairsEditor pairs={skuAttrs} onChange={setSkuAttrs} />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Giá gốc (VND)</label>
              <input
                type="number"
                min={0}
                required
                value={skuBasePrice}
                onChange={(e) => setSkuBasePrice(Number(e.target.value))}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Giá bán (≤ giá gốc)
              </label>
              <input
                type="number"
                min={0}
                required
                value={skuSalePrice}
                onChange={(e) => setSkuSalePrice(Number(e.target.value))}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tồn vật lý (on_hand){editingSku ? ` — đang giữ ${editingSku.reserved}` : ''}
              </label>
              <input
                type="number"
                min={editingSku?.reserved ?? 0}
                required
                value={skuOnHand}
                onChange={(e) => setSkuOnHand(Number(e.target.value))}
                className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
              />
            </div>
            <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Cân nặng (gram)</label>
            <input
              type="number"
              min={0}
              value={skuWeight}
              onChange={(e) => setSkuWeight(Number(e.target.value))}
              className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
            />
          </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Dài (cm)</label>
              <input type="number" min={0} value={skuLen} onChange={(e) => setSkuLen(e.target.value)} placeholder="20" className="h-8 w-full rounded-lg border border-slate-200 px-2.5 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Rộng (cm)</label>
              <input type="number" min={0} value={skuWid} onChange={(e) => setSkuWid(e.target.value)} placeholder="15" className="h-8 w-full rounded-lg border border-slate-200 px-2.5 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600">Cao (cm)</label>
              <input type="number" min={0} value={skuHei} onChange={(e) => setSkuHei(e.target.value)} placeholder="5" className="h-8 w-full rounded-lg border border-slate-200 px-2.5 text-xs" />
            </div>
          </div>
          <div className="hidden">
          </div>
        </form>
      </Modal>

      {/* Modal xác nhận xóa mềm */}
      <Modal
        open={softDeleteTarget !== null}
        onClose={() => setSoftDeleteTarget(null)}
        title="Xác nhận ngừng bán (xóa mềm)"
        footer={
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => setSoftDeleteTarget(null)}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirmSoftDelete}
              className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {busy ? 'Đang xử lý...' : 'Xác nhận ngừng bán'}
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          {softDeleteTarget?.kind === 'product'
            ? `Sản phẩm "${softDeleteTarget.item.product_name}" và toàn bộ SKU thuộc nó sẽ chuyển sang trạng thái DISCONTINUED.`
            : `SKU "${softDeleteTarget?.item.sku_code}" sẽ chuyển sang trạng thái DISCONTINUED.`}
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Vì bảng <code>order_items</code> và <code>inventory</code> có khóa ngoại <code>ON DELETE RESTRICT</code>, hệ thống dùng xóa mềm để bảo toàn lịch sử đơn hàng cũ.
        </p>
      </Modal>
    </div>
  );
}
