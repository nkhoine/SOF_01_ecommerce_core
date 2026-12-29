'use client';

import React, { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { KeyRound, Loader2, LogIn, ShieldCheck } from 'lucide-react';
import { loginWithBff } from '@/features/auth/api';
import { useAuth } from '@/features/auth/AuthProvider';
import { useToast } from '@/components/ToastProvider';
import { DEMO_ACCOUNTS } from '@/lib/constants';
import { ApiClientError } from '@/lib/http';

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshUser } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState('an.buyer@test.vn');
  const [password, setPassword] = useState('password');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const performLogin = async (loginEmail: string, loginPassword: string) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await loginWithBff({ email: loginEmail, password: loginPassword });
      await refreshUser();

      toast.success('Đăng nhập thành công', `Xin chào ${res.data.user.full_name} (${res.data.user.role})`);

      const nextUrl = searchParams.get('next');
      if (nextUrl && nextUrl.startsWith('/') && !nextUrl.startsWith('//')) {
        router.push(nextUrl);
      } else if (res.data.user.role === 'WAREHOUSE' || res.data.user.role === 'SELLER') {
        router.push('/wms');
      } else {
        router.push('/');
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(
          err.status === 429
            ? 'Bạn thử đăng nhập quá nhiều lần. Vui lòng đợi 1 phút rồi thử lại.'
            : err.message
        );
      } else {
        setErrorMsg('Không thể kết nối tới máy chủ đăng nhập.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performLogin(email.trim(), password);
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 lg:col-span-6">
          <div className="mb-6">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
              <ShieldCheck className="h-3.5 w-3.5" /> Cookie HttpOnly • Bảo mật JWT
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
              Đăng nhập hệ thống
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              JWT được cất an toàn trong cookie HttpOnly bởi Next.js BFF, không lưu vào localStorage.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-xs font-semibold text-slate-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="an.buyer@test.vn"
                className="h-10 w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-xs font-semibold text-slate-700">
                Mật khẩu
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="h-10 w-full rounded-xl border border-slate-200 px-3.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            {errorMsg ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                {errorMsg}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang đăng nhập...
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  Đăng nhập
                </>
              )}
            </button>
          </form>

          <p className="mt-4 text-center text-xs text-slate-500">
            Chưa có tài khoản?{' '}
            <a href="/register" className="font-semibold text-indigo-600 hover:underline">
              Đăng ký ngay
            </a>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-6">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Đăng nhập nhanh tài khoản Demo (seed.sql)
            </h2>
          </div>
          <p className="mb-4 text-xs text-slate-500">
            Mật khẩu chung: <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700">password</code>. Bấm 1 chạm để điền &amp; đăng nhập kiểm thử từng kịch bản.
          </p>

          <div className="space-y-2">
            {DEMO_ACCOUNTS.map((acc) => {
              const roleClass = {
                BUYER: 'bg-sky-50 text-sky-700',
                WAREHOUSE: 'bg-amber-50 text-amber-700',
                SELLER: 'bg-violet-50 text-violet-700',
                ADMIN: 'bg-rose-50 text-rose-700',
              }[acc.role];

              return (
                <button
                  key={acc.email}
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword('password');
                    void performLogin(acc.email, 'password');
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left transition hover:border-indigo-300 hover:bg-indigo-50/50 disabled:opacity-50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{acc.label}</p>
                    <p className="truncate text-xs text-slate-500">
                      {acc.email} • {acc.note}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${roleClass}`}>
                    {acc.role}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </main>
  );
}
