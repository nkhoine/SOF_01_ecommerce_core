import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { AUTH_COOKIE_NAME } from '@/lib/auth-cookie';

interface JwtPayload {
  sub?: string;
  role?: string;
  exp?: number;
}

function parseJwtPayload(token: string | undefined): JwtPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4;
    const padded = pad ? base64 + '='.repeat(4 - pad) : base64;
    const json = atob(padded);
    return JSON.parse(json) as JwtPayload;
  } catch {
    return null;
  }
}

const PROTECTED_PREFIXES = ['/cart', '/checkout', '/orders', '/wms'];
const WMS_ROLES = new Set(['WAREHOUSE', 'SELLER', 'ADMIN']);

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const needsAuth = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!needsAuth) {
    return NextResponse.next();
  }

  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const payload = parseJwtPayload(token);
  const nowSec = Math.floor(Date.now() / 1000);
  const isExpired = !payload?.exp || payload.exp <= nowSec;

  if (!payload || !payload.sub || isExpired) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname === '/wms' || pathname.startsWith('/wms/')) {
    const role = (payload.role || '').toUpperCase();
    if (!WMS_ROLES.has(role)) {
      const homeUrl = new URL('/', request.url);
      homeUrl.searchParams.set('denied', 'wms');
      return NextResponse.redirect(homeUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/cart/:path*', '/checkout/:path*', '/orders/:path*', '/wms/:path*'],
};
