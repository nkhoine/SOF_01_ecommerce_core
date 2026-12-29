'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, LayoutGrid, Search, ShieldCheck, Truck, Zap } from 'lucide-react';
import { listCategories, listProducts } from '@/features/catalog/api';
import { PRODUCT_CATEGORIES } from '@/lib/constants';
import type { ApiPagination, ProductListItem } from '@/lib/api-types';
import { MoneyText } from '@/components/MoneyText';
import { Pagination } from '@/components/Pagination';
import { ProductImage } from '@/components/ProductImage';
import { EmptyState, LoadingSpinner } from '@/components/Feedback';
import { Modal } from '@/components/Modal';

export function CatalogView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialKeyword = searchParams.get('keyword') ?? '';
  const initialCategory = searchParams.get('category') ?? 'Tất cả';
  const denied = searchParams.get('denied');

  const urlKw = searchParams.get('keyword') ?? '';
  const [keyword, setKeyword] = useState(initialKeyword);
  const [appliedKeyword, setAppliedKeyword] = useState(initialKeyword);
  const [prevUrlKw, setPrevUrlKw] = useState(urlKw);
  const [category, setCategory] = useState(initialCategory);
  const [page, setPage] = useState(1);

  if (urlKw !== prevUrlKw) {
    setPrevUrlKw(urlKw);
    setKeyword(urlKw);
    setAppliedKeyword(urlKw);
    setPage(1);
  }

  const [categories, setCategories] = useState<string[]>([...PRODUCT_CATEGORIES]);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [items, setItems] = useState<ProductListItem[]>([]);
  const [pagination, setPagination] = useState<ApiPagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listCategories()
      .then((res) => {
        if (!active) return;
        const dynamicCats = res.data.items;
        if (dynamicCats.length > 0) {
          setCategories(['Tất cả', ...dynamicCats]);
        }
      })
      .catch(() => {
        // Giữ fallback PRODUCT_CATEGORIES nếu lỗi
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    listProducts({
      keyword: appliedKeyword || undefined,
      category: category !== 'Tất cả' ? category : undefined,
      page,
      page_size: 12,
    })
      .then((res) => {
        if (!active) return;
        setItems(res.data.items);
        setPagination(res.meta.pagination ?? null);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Không tải được danh sách sản phẩm.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [appliedKeyword, category, page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keyword.trim();
    setAppliedKeyword(trimmed);
    setPage(1);
    const params = new URLSearchParams();
    if (trimmed) params.set('keyword', trimmed);
    if (category !== 'Tất cả') params.set('category', category);
    router.replace(params.toString() ? `/?${params.toString()}` : '/');
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {denied === 'wms' ? (
        <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>Tài khoản BUYER không có quyền truy cập cổng Kho WMS.</span>
        </div>
      ) : null}

      <section className="mb-6 overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-sky-700 px-6 py-7 text-white shadow-sm sm:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur-sm">
              <Zap className="h-3.5 w-3.5" /> Đặt hàng chuẩn ACID • Giữ chỗ tồn kho 15 phút
            </p>
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              Cửa hàng E-Commerce Core
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-indigo-100">
              Chọn biến thể SKU, áp voucher đơn hàng & vận chuyển, kiểm chứng đầy đủ ngoại lệ EX-01 đến EX-07.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-2">
            <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 backdrop-blur-sm">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>Chống oversell &amp; Idempotency</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 backdrop-blur-sm">
              <Truck className="h-4 w-4 shrink-0 text-amber-300" />
              <span>4 hãng vận chuyển 3PL</span>
            </div>
          </div>
        </div>
      </section>

      <section className="mb-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
                setPage(1);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                category === cat
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCatModalOpen(true)}
            className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Xem tất cả ({Math.max(0, categories.length - 1)})
          </button>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex gap-2 lg:w-72">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm tên sản phẩm..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="h-9 rounded-lg bg-slate-900 px-3.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            Lọc
          </button>
        </form>
      </section>

      {loading ? (
        <LoadingSpinner label="Đang tải danh sách sản phẩm..." />
      ) : errorMsg ? (
        <EmptyState
          title="Không tải được sản phẩm"
          description={errorMsg}
          action={
            <button
              type="button"
              onClick={() => setPage(1)}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Thử lại
            </button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="Không tìm thấy sản phẩm phù hợp"
          description="Thử xóa bộ lọc danh mục hoặc tìm với từ khóa khác."
          action={
            <button
              type="button"
              onClick={() => {
                setKeyword('');
                setAppliedKeyword('');
                setCategory('Tất cả');
                setPage(1);
                router.replace('/');
              }}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Xem tất cả sản phẩm
            </button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((product) => {
              const samePrice = product.min_sale_price === product.max_sale_price;
              return (
                <Link
                  key={product.product_id}
                  href={`/products/${product.slug}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
                >
                  <div className="relative aspect-[4/3] overflow-hidden border-b border-slate-100">
                    <ProductImage
                      src={product.thumbnail_url}
                      alt={product.product_name}
                      seed={product.product_id}
                    />
                    {product.category_name ? (
                      <span className="absolute left-2.5 top-2.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 shadow-xs backdrop-blur-sm">
                        {product.category_name}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <h2 className="line-clamp-2 text-sm font-semibold text-slate-900 group-hover:text-indigo-700">
                      {product.product_name}
                    </h2>
                    {product.description ? (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                        {product.description}
                      </p>
                    ) : null}

                    <div className="mt-auto flex items-end justify-between gap-2 pt-4">
                      <div>
                        {samePrice ? (
                          <MoneyText
                            amount={product.min_sale_price}
                            className="text-base font-bold text-indigo-700"
                          />
                        ) : (
                          <span className="text-sm font-bold text-indigo-700">
                            <MoneyText amount={product.min_sale_price} className="font-bold text-indigo-700" />
                            {' – '}
                            <MoneyText amount={product.max_sale_price} className="font-bold text-indigo-700" />
                          </span>
                        )}
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                          product.total_available_stock > 0
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {product.total_available_stock > 0
                          ? `Còn ${product.total_available_stock}`
                          : 'Hết hàng'}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          <Pagination pagination={pagination} onPageChange={(p) => setPage(p)} />
        </>
      )}

      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={`Tất cả danh mục (${Math.max(0, categories.length - 1)})`}
        subtitle="Chọn một danh mục để lọc danh sách sản phẩm."
        maxWidthClass="max-w-lg"
      >
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {categories.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  setPage(1);
                  setCatModalOpen(false);
                }}
                className={`rounded-xl border px-3 py-3 text-center text-xs font-semibold transition ${
                  active
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </Modal>
    </main>
  );
}
