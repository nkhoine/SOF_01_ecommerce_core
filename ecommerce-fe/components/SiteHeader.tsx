'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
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

const ROLE_BADGE_COLORS: Record<string, string> = {
  BUYER: 'bg-sky-50 text-sky-700',
  WAREHOUSE: 'bg-amber-50 text-amber-700',
  SELLER: 'bg-violet-50 text-violet-700',
  ADMIN: 'bg-rose-50 text-rose-700',
};

export function SiteHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, loading, cartCount, logout } = useAuth();
  const toast = useToast();
  const [keyword, setKeyword] = useState('');

  const isWmsAllowed = user && ['WAREHOUSE', 'SELLER', 'ADMIN'].includes(user.role);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keyword.trim();
    router.push(trimmed ? `/?keyword=${encodeURIComponent(trimmed)}` : '/');
  };

  const handleLogout = async () => {
    await logout();
    toast.info('Đã đăng xuất');
    router.push('/login');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2 text-indigo-600">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <ShoppingBag className="h-5 w-5" />
          </span>
          <span className="hidden text-base font-bold tracking-tight text-slate-900 sm:inline">
            ECom <span className="text-indigo-600">Core</span>
          </span>
        </Link>

        <form onSubmit={handleSearch} className="relative hidden max-w-md flex-1 md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm áo thun, giày, laptop, bàn phím..."
            className="h-9 w-full rounded-full border border-slate-200 bg-slate-50 pl-9 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </form>

        <nav className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link
            href="/"
            className={`rounded-lg px-2.5 py-1.5 text-sm font-medium transition ${
              pathname === '/'
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            Sản phẩm
          </Link>

          {(!user || user.role === 'BUYER') && (
            <Link
              href="/cart"
              className={`relative inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition ${
                pathname.startsWith('/cart')
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <ShoppingCart className="h-4 w-4" />
              <span className="hidden sm:inline">Giỏ hàng</span>
              {cartCount > 0 ? (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1.5 text-[11px] font-bold text-white">
                  {cartCount}
                </span>
              ) : null}
            </Link>
          )}

          {user ? (
            <Link
              href="/orders"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition ${
                pathname.startsWith('/orders')
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Package className="h-4 w-4" />
              <span className="hidden sm:inline">Đơn mua</span>
            </Link>
          ) : null}

          {isWmsAllowed ? (
            <Link
              href="/wms"
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition ${
                pathname.startsWith('/wms')
                  ? 'bg-amber-100 text-amber-900'
                  : 'text-amber-800 hover:bg-amber-50'
              }`}
            >
              <Warehouse className="h-4 w-4" />
              <span className="hidden sm:inline">Kho WMS</span>
            </Link>
          ) : null}

          <div className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />

          {loading ? (
            <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-100" />
          ) : user ? (
            <div className="flex items-center gap-2">
              <Link
                href="/profile"
                className="hidden flex-col items-end leading-tight hover:opacity-80 lg:flex"
                title="Xem hồ sơ & địa chỉ"
              >
                <span className="max-w-[140px] truncate text-xs font-semibold text-slate-900">
                  {user.full_name}
                </span>
                <span
                  className={`mt-0.5 rounded px-1.5 py-px text-[10px] font-semibold ${
                    ROLE_BADGE_COLORS[user.role] ?? 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {user.role}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                title="Đăng xuất"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Thoát</span>
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
            >
              <UserIcon className="h-4 w-4" />
              <span>Đăng nhập</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
