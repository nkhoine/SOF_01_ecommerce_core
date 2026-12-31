'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowRight,
  Loader2,
  LogOut,
  Package,
  Search,
  ShoppingBag,
  ShoppingCart,
  User as UserIcon,
  Warehouse,
} from 'lucide-react';
import { useAuth } from '@/features/auth/AuthProvider';
import { useToast } from '@/components/ToastProvider';
import { listProducts } from '@/features/catalog/api';
import type { ProductListItem } from '@/lib/api-types';
import { ProductImage } from '@/components/ProductImage';
import { MoneyText } from '@/components/MoneyText';

const ROLE_BADGE_COLORS: Record<string, string> = {
  BUYER: 'border-accent/25 bg-accent/5 text-accent',
  WAREHOUSE: 'border-warning/25 bg-warning/5 text-warning',
  SELLER: 'border-ink/20 bg-ink/5 text-ink',
  ADMIN: 'border-danger/25 bg-danger/5 text-danger',
};

export function SiteHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading, cartCount, logout } = useAuth();
  const toast = useToast();
  const [keyword, setKeyword] = useState('');
  const [suggestions, setSuggestions] = useState<ProductListItem[]>([]);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const isWmsAllowed = user && ['WAREHOUSE', 'SELLER', 'ADMIN'].includes(user.role);

  useEffect(() => {
    const trimmed = keyword.trim();
    if (!trimmed) {
      setSuggestions([]);
      setSuggestLoading(false);
      return;
    }

    let active = true;
    setSuggestLoading(true);
    const timer = window.setTimeout(() => {
      listProducts({ keyword: trimmed, page: 1, page_size: 6 })
        .then((res) => {
          if (!active) return;
          setSuggestions(res.data.items);
        })
        .catch(() => {
          if (!active) return;
          setSuggestions([]);
        })
        .finally(() => {
          if (active) setSuggestLoading(false);
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [keyword]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSuggestOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSuggestOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keyword.trim();
    setSuggestOpen(false);
    router.push(trimmed ? `/?keyword=${encodeURIComponent(trimmed)}` : '/');
  };

  const handleLogout = async () => {
    await logout();
    toast.info('Đã đăng xuất');
    router.push('/login');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/85 backdrop-blur-[8px]">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="group flex shrink-0 items-center gap-2.5 text-ink">
          <span className="bp-tactile flex h-9 w-9 items-center justify-center rounded-[6px] bg-accent text-white">
            <ShoppingBag className="h-4.5 w-4.5" strokeWidth={1.75} />
          </span>
          <span className="hidden font-display text-base font-bold tracking-[-0.02em] text-ink sm:inline">
            ECom <span className="text-accent">Core</span>
          </span>
        </Link>

        <div ref={searchBoxRef} className="relative hidden max-w-md flex-1 md:block">
          <form onSubmit={handleSearch} className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              strokeWidth={1.75}
            />
            <input
              type="search"
              value={keyword}
              onFocus={() => {
                if (keyword.trim()) setSuggestOpen(true);
              }}
              onChange={(e) => {
                setKeyword(e.target.value);
                setSuggestOpen(Boolean(e.target.value.trim()));
              }}
              placeholder="Tìm áo thun, giày, laptop, bàn phím..."
              className="bp-input h-9 w-full pl-9 pr-4 text-sm"
              autoComplete="off"
            />
          </form>

          {suggestOpen && keyword.trim().length > 0 ? (
            <div className="bp-card absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden">
              {suggestLoading ? (
                <div className="flex items-center gap-2 px-4 py-3 text-xs text-ink-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" strokeWidth={1.75} />
                  <span>Đang tìm gợi ý...</span>
                </div>
              ) : suggestions.length === 0 ? (
                <div className="px-4 py-3 text-xs text-ink-muted">
                  Không thấy sản phẩm phù hợp.
                </div>
              ) : (
                <div className="divide-y divide-line">
                  {suggestions.map((item) => (
                    <Link
                      key={item.product_id}
                      href={`/products/${item.slug}`}
                      onClick={() => setSuggestOpen(false)}
                      className="flex items-center gap-3 px-3 py-2.5 transition-colors duration-150 hover:bg-canvas"
                    >
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-[6px] border border-line bg-canvas">
                        <ProductImage
                          src={item.thumbnail_url}
                          alt={item.product_name}
                          seed={item.product_id}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink">
                          {item.product_name}
                        </p>
                        <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                          <MoneyText
                            amount={item.min_sale_price}
                            className="font-medium text-accent"
                          />
                          {item.total_available_stock <= 0 ? (
                            <span className="text-[11px] text-danger">Hết hàng</span>
                          ) : null}
                        </div>
                      </div>
                    </Link>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = keyword.trim();
                      setSuggestOpen(false);
                      router.push(`/?keyword=${encodeURIComponent(trimmed)}`);
                    }}
                    className="flex w-full items-center justify-between bg-canvas px-3 py-2.5 text-xs font-medium text-accent transition-colors duration-150 hover:bg-accent/5"
                  >
                    <span className="truncate">
                      Xem tất cả cho &ldquo;{keyword.trim()}&rdquo;
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </div>

        <nav className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link
            href="/"
            className={`rounded-[6px] border px-2.5 py-1.5 text-sm font-medium transition-colors duration-150 ${
              pathname === '/'
                ? 'border-accent/25 bg-accent/5 text-accent'
                : 'border-transparent text-ink-muted hover:border-line hover:bg-canvas hover:text-ink'
            }`}
          >
            Sản phẩm
          </Link>

          {(!user || user.role === 'BUYER') && (
            <Link
              href="/cart"
              className={`relative inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1.5 text-sm font-medium transition-colors duration-150 ${
                pathname.startsWith('/cart')
                  ? 'border-accent/25 bg-accent/5 text-accent'
                  : 'border-transparent text-ink-muted hover:border-line hover:bg-canvas hover:text-ink'
              }`}
            >
              <ShoppingCart
                className={`h-4 w-4 ${pathname.startsWith('/cart') ? 'text-accent' : 'text-ink'}`}
                strokeWidth={1.75}
              />
              <span className="hidden sm:inline">Giỏ hàng</span>
              {cartCount > 0 ? (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-[4px] border border-ink bg-accent px-1.5 font-mono text-[11px] font-medium tabular-nums text-white">
                  {cartCount}
                </span>
              ) : null}
            </Link>
          )}

          {user ? (
            <Link
              href="/orders"
              className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1.5 text-sm font-medium transition-colors duration-150 ${
                pathname.startsWith('/orders')
                  ? 'border-accent/25 bg-accent/5 text-accent'
                  : 'border-transparent text-ink-muted hover:border-line hover:bg-canvas hover:text-ink'
              }`}
            >
              <Package
                className={`h-4 w-4 ${pathname.startsWith('/orders') ? 'text-accent' : 'text-ink'}`}
                strokeWidth={1.75}
              />
              <span className="hidden sm:inline">Đơn mua</span>
            </Link>
          ) : null}

          {isWmsAllowed ? (
            <Link
              href="/wms"
              className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1.5 text-sm font-medium transition-colors duration-150 ${
                pathname.startsWith('/wms')
                  ? 'border-warning/40 bg-warning/10 text-warning'
                  : 'border-transparent text-warning hover:border-warning/25 hover:bg-warning/5'
              }`}
            >
              <Warehouse className="h-4 w-4" strokeWidth={1.75} />
              <span className="hidden sm:inline">Kho WMS</span>
            </Link>
          ) : null}

          <div className="mx-1 hidden h-5 w-px bg-line sm:block" />

          {loading ? (
            <div className="h-8 w-20 animate-pulse rounded-[6px] border border-line bg-canvas" />
          ) : user ? (
            <div className="flex items-center gap-2">
              <Link
                href="/profile"
                className="hidden flex-col items-end leading-tight transition-opacity duration-150 hover:opacity-80 lg:flex"
                title="Xem hồ sơ & địa chỉ"
              >
                <span className="max-w-[140px] truncate text-xs font-semibold text-ink">
                  {user.full_name}
                </span>
                <span
                  className={`mt-0.5 rounded-[4px] border px-1.5 py-px font-mono text-[10px] font-medium tabular-nums ${
                    ROLE_BADGE_COLORS[user.role] ?? 'border-line bg-canvas text-ink-muted'
                  }`}
                >
                  {user.role}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="bp-tactile inline-flex items-center gap-1.5 rounded-[6px] bg-surface px-2.5 py-1.5 text-xs font-medium text-ink"
                title="Đăng xuất"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span className="hidden sm:inline">Thoát</span>
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="bp-tactile inline-flex items-center gap-1.5 rounded-[6px] bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-hover"
            >
              <UserIcon className="h-4 w-4" strokeWidth={1.75} />
              <span>Đăng nhập</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
