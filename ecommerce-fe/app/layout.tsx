import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { ToastProvider } from '@/components/ToastProvider';
import { SiteHeader } from '@/components/SiteHeader';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'ECom Core — Thương mại điện tử',
  description: 'Hệ thống Đặt hàng, Giữ chỗ Tồn kho, Thanh toán & Vận hành Kho WMS',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="vi"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        <ToastProvider>
          <AuthProvider>
            <Suspense fallback={<div className="h-16 border-b border-slate-200 bg-white" />}>
              <SiteHeader />
            </Suspense>
            <div className="flex-1">{children}</div>
            <footer className="mt-12 border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
              E-Commerce Core • Next.js App Router BFF + PHP REST API • MySQL & Redis
            </footer>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
