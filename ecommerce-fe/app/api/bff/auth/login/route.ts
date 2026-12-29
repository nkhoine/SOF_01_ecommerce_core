import { NextRequest, NextResponse } from 'next/server';
import { getBeApiBaseUrl } from '@/lib/env';
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from '@/lib/auth-cookie';
import type { ApiEnvelope } from '@/lib/api-types';

interface LoginResponseData {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: Record<string, unknown>;
}

function makeErrorResponse(
  status: number,
  code: string,
  message: string,
  correlationId: string
): NextResponse {
  return NextResponse.json(
    {
      success: false,
      error: { code, message },
      meta: { correlation_id: correlationId, timestamp: new Date().toISOString() },
    },
    { status, headers: { 'X-Correlation-ID': correlationId } }
  );
}

export async function POST(req: NextRequest) {
  const corrId = req.headers.get('x-correlation-id') ?? crypto.randomUUID();
  const body = await req.text();

  let beRes: Response;
  try {
    beRes = await fetch(`${getBeApiBaseUrl()}/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Correlation-ID': corrId,
      },
      body,
      cache: 'no-store',
    });
  } catch {
    return makeErrorResponse(502, 'ERR_BE_UNAVAILABLE', 'Không kết nối được tới máy chủ API.', corrId);
  }

  const beCorrId = beRes.headers.get('x-correlation-id') ?? corrId;
  const rawText = await beRes.text();

  let payload: ApiEnvelope<LoginResponseData>;
  try {
    payload = JSON.parse(rawText) as ApiEnvelope<LoginResponseData>;
  } catch {
    return makeErrorResponse(
      502,
      'ERR_BE_INVALID_RESPONSE',
      'Phản hồi đăng nhập từ BE không phải JSON hợp lệ.',
      beCorrId
    );
  }

  if (!payload || typeof payload !== 'object' || typeof payload.success !== 'boolean') {
    return makeErrorResponse(
      502,
      'ERR_BE_INVALID_RESPONSE',
      'Cấu trúc phản hồi đăng nhập từ BE không hợp lệ.',
      beCorrId
    );
  }

  if (!beRes.ok || !payload.success) {
    return NextResponse.json(payload, {
      status: beRes.status,
      headers: { 'X-Correlation-ID': beCorrId },
    });
  }

  const { access_token, expires_in, user } = payload.data;
  if (typeof access_token !== 'string' || access_token.length === 0) {
    return makeErrorResponse(502, 'ERR_BE_INVALID_RESPONSE', 'BE không trả về access_token hợp lệ.', beCorrId);
  }

  const maxAge = Number.isFinite(expires_in) && expires_in > 0 ? Math.floor(expires_in) : 3600;
  const res = NextResponse.json(
    { success: true, data: { user }, meta: payload.meta },
    { status: 200, headers: { 'X-Correlation-ID': beCorrId } }
  );

  res.cookies.set(AUTH_COOKIE_NAME, access_token, getAuthCookieOptions(maxAge));
  return res;
}
