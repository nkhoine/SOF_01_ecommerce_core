import { NextRequest, NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from '@/lib/auth-cookie';

export async function POST(req: NextRequest) {
  const corrId = req.headers.get('x-correlation-id') ?? crypto.randomUUID();
  const res = NextResponse.json(
    {
      success: true,
      data: { logged_out: true },
      meta: { correlation_id: corrId, timestamp: new Date().toISOString() },
    },
    { status: 200, headers: { 'X-Correlation-ID': corrId } }
  );

  res.cookies.set(AUTH_COOKIE_NAME, '', getAuthCookieOptions(0));
  return res;
}
