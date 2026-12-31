import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Be_Vietnam_Pro, Bricolage_Grotesque, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { ToastProvider } from '@/components/ToastProvider';
import { SiteHeader } from '@/components/SiteHeader';
import { ChatbotWidget } from '@/features/chat/components/ChatbotWidget';

const bricolageGrotesque = Bricolage_Grotesque({
  variable: '--font-bricolage-grotesque',
  subsets: ['latin', 'vietnamese'],
  weight: ['700'],
  display: 'swap',
});

const beVietnamPro = Be_Vietnam_Pro({
  variable: '--font-be-vietnam-pro',
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains-mono',
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ECom Core — Thương mại điện tử',
  description: 'Hệ thống Đặt hàng, Giữ chỗ Tồn kho, Thanh toán & Vận hành Kho WMS',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="vi"
      className={`${bricolageGrotesque.variable} ${beVietnamPro.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-canvas text-ink font-sans">
        <ToastProvider>
          <AuthProvider>
            <Suspense fallback={<div className="h-16 border-b border-line bg-surface/90 backdrop-blur-[8px]" />}>
              <SiteHeader />
            </Suspense>
            <div className="flex-1">{children}</div>
            <footer className="mt-16 border-t border-line bg-surface">
              <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-ink-muted sm:flex-row sm:px-6">
                <span className="font-mono tabular-nums">ECOM_CORE // MODERN TECHNICAL BLUEPRINT</span>
                <span>Next.js App Router BFF • PHP REST API • MySQL & Redis</span>
              </div>
            </footer>
            <Suspense fallback={null}>
              <ChatbotWidget />
            </Suspense>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
