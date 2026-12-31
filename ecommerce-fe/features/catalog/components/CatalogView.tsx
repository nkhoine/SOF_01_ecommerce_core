'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, LayoutGrid, Search } from 'lucide-react';
import { listCategories, listProducts } from '@/features/catalog/api';
import { PRODUCT_CATEGORIES } from '@/lib/constants';
import type { ApiPagination, ProductListItem } from '@/lib/api-types';
import { MoneyText } from '@/components/MoneyText';
import { Pagination } from '@/components/Pagination';
import { ProductImage } from '@/components/ProductImage';
import { EmptyState, LoadingSpinner } from '@/components/Feedback';
import { Modal } from '@/components/Modal';
import { Button, Card, CrosshairFrame, Input } from '@/components/ui';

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
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {denied === 'wms' ? (
        <div className="mb-6 flex items-center gap-2.5 rounded-[8px] border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-warning">
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>Tài khoản BUYER không có quyền truy cập cổng Kho WMS.</span>
        </div>
      ) : null}

      {/* 01 — Hero (Asymmetric Grid 7/5) */}
      <CrosshairFrame allCorners className="mb-8">
        <Card className="grid grid-cols-1 overflow-hidden md:grid-cols-12">
          <div className="flex flex-col justify-center p-6 sm:p-8 md:col-span-7 md:border-r md:border-line">
            <div className="flex items-center gap-2">
              <span className="bp-index text-accent">01</span>
              <span className="h-px w-6 bg-line" />
              <span className="font-mono text-xs font-medium uppercase tracking-wider text-ink-muted">
                Catalog
              </span>
            </div>

            <h1 className="mt-3 font-display text-3xl font-bold tracking-[-0.02em] text-ink sm:text-4xl">
              Cửa hàng E-Commerce Core
            </h1>
            <p className="mt-2 max-w-md text-base text-ink-muted">
              Chọn sản phẩm, áp voucher và đặt hàng nhanh.
            </p>
          </div>

          <div className="bp-grid-bg relative flex items-center justify-center border-t border-line p-6 md:col-span-5 md:border-t-0">
            <svg
              viewBox="0 0 260 200"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="h-44 w-full max-w-[260px]"
              aria-hidden="true"
            >
              {/* Minimalist Isometric Package Blueprint (1.5px stroke) */}
              <path
                d="M130 28L212 72V150L130 192L48 150V72L130 28Z"
                fill="#FFFFFF"
                stroke="#09090B"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M48 72L130 114L212 72"
                stroke="#09090B"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M130 114V192"
                stroke="#09090B"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M89 50L171 92"
                stroke="#1D4ED8"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              <path
                d="M171 50L89 92"
                stroke="#1D4ED8"
                strokeWidth="1.5"
                strokeOpacity="0.45"
              />
              <circle cx="130" cy="28" r="3" fill="#1D4ED8" />
              <circle cx="212" cy="72" r="3" fill="#09090B" />
              <circle cx="48" cy="72" r="3" fill="#09090B" />
              <circle cx="130" cy="114" r="3.5" fill="#1D4ED8" />
            </svg>
          </div>
        </Card>
      </CrosshairFrame>

      {/* 02 — Filter & Search Bar */}
      <section className="mb-8">
        <div className="mb-3 flex items-center gap-2">
          <span className="bp-index text-accent">02</span>
          <span className="h-px w-6 bg-line" />
          <span className="font-mono text-xs font-medium uppercase tracking-wider text-ink-muted">
            Bộ lọc danh mục
          </span>
        </div>

        <Card className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {categories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategory(cat);
                    setPage(1);
                  }}
                  className={`rounded-[6px] border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                    active
                      ? 'border-ink bg-accent text-white'
                      : 'border-line bg-canvas text-ink-muted hover:border-ink/40 hover:text-ink'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
            <Button
              variant="secondary"
              size="sm"
              tactile={false}
              onClick={() => setCatModalOpen(true)}
              className="border border-accent/30 bg-accent/5 text-accent hover:bg-accent/10"
            >
              <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="font-mono tabular-nums">
                Xem tất cả ({Math.max(0, categories.length - 1)})
              </span>
            </Button>
          </div>

          <form onSubmit={handleSearchSubmit} className="flex gap-2 lg:w-80">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                strokeWidth={1.75}
              />
              <Input
                type="search"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="Tìm tên sản phẩm..."
                className="h-9 pl-9"
              />
            </div>
            <Button type="submit" size="sm" className="h-9 px-4">
              Lọc
            </Button>
          </form>
        </Card>
      </section>

      {/* 03 — Product Grid */}
      <section>
        <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
          <div className="flex items-center gap-2">
            <span className="bp-index text-accent">03</span>
            <span className="h-px w-6 bg-line" />
            <span className="font-mono text-xs font-medium uppercase tracking-wider text-ink-muted">
              Danh sách sản phẩm
            </span>
          </div>
          {!loading && !errorMsg && items.length > 0 ? (
            <span className="font-mono text-xs tabular-nums text-ink-muted">
              {items.length} hiển thị
            </span>
          ) : null}
        </div>

        {loading ? (
          <LoadingSpinner label="Đang tải danh sách sản phẩm..." />
        ) : errorMsg ? (
          <EmptyState
            title="Không tải được sản phẩm"
            description={errorMsg}
            action={
              <Button onClick={() => setPage(1)}>
                Thử lại
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            title="Không tìm thấy sản phẩm phù hợp"
            description="Thử xóa bộ lọc danh mục hoặc tìm với từ khóa khác."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setKeyword('');
                  setAppliedKeyword('');
                  setCategory('Tất cả');
                  setPage(1);
                  router.replace('/');
                }}
              >
                Xem tất cả sản phẩm
              </Button>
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
                    className="group flex flex-col overflow-hidden rounded-[8px] border border-line bg-surface transition-colors duration-150 hover:border-accent"
                  >
                    <div className="relative aspect-[4/3] overflow-hidden border-b border-line bg-canvas">
                      <ProductImage
                        src={product.thumbnail_url}
                        alt={product.product_name}
                        seed={product.product_id}
                      />
                      {product.category_name ? (
                        <span className="absolute left-2.5 top-2.5 rounded-[4px] border border-line bg-surface/95 px-2 py-0.5 font-mono text-[11px] font-medium text-ink">
                          {product.category_name}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <h2 className="line-clamp-2 font-sans text-base font-semibold leading-snug text-ink transition-colors duration-150 group-hover:text-accent">
                        {product.product_name}
                      </h2>
                      {product.description ? (
                        <p className="mt-1.5 line-clamp-2 text-xs text-ink-muted">
                          {product.description}
                        </p>
                      ) : null}

                      <div className="mt-auto flex items-end justify-between gap-2 border-t border-line pt-3">
                        <div className="font-mono tabular-nums">
                          {samePrice ? (
                            <MoneyText
                              amount={product.min_sale_price}
                              className="text-sm font-medium text-ink"
                            />
                          ) : (
                            <span className="text-sm font-medium text-ink">
                              <MoneyText
                                amount={product.min_sale_price}
                                className="font-medium text-ink"
                              />
                              {' – '}
                              <MoneyText
                                amount={product.max_sale_price}
                                className="font-medium text-ink"
                              />
                            </span>
                          )}
                        </div>
                        <span
                          className={`shrink-0 rounded-[4px] border px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
                            product.total_available_stock > 0
                              ? 'border-success/25 bg-success/5 text-success'
                              : 'border-danger/25 bg-danger/5 text-danger'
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
      </section>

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
                className={`rounded-[6px] border px-3 py-3 text-center text-xs font-semibold transition-colors duration-150 ${
                  active
                    ? 'border-ink bg-accent text-white'
                    : 'border-line bg-canvas text-ink hover:border-accent hover:text-accent'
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
