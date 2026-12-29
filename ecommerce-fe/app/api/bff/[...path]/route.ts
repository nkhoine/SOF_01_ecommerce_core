import { NextRequest } from 'next/server';
import { getBeApiBaseUrl } from '@/lib/env';
import { AUTH_COOKIE_NAME } from '@/lib/auth-cookie';

type RouteContext = { params: Promise<{ path: string[] }> };

const SAFE_SEGMENT = /^[a-zA-Z0-9_-]+$/;

const ALLOWED_PREFIXES = new Set([
  'health',
  'auth',
  'products',
  'cart',
  'checkout',
  'vouchers',
  'orders',
  'wms',
  'admin',
]);

if (process.env.NODE_ENV !== 'production') {
  ALLOWED_PREFIXES.add('dev');
}

function errorJson(status: number, code: string, message: string, correlationId: string): Response {
  return Response.json(
    {
      success: false,
      error: { code, message, ui_action: 'NONE' },
      meta: { correlation_id: correlationId, timestamp: new Date().toISOString() },
    },
    { status, headers: { 'X-Correlation-ID': correlationId } }
  );
}

async function proxyToBe(req: NextRequest, context: RouteContext): Promise<Response> {
  const corrId = req.headers.get('x-correlation-id') ?? crypto.randomUUID();
  const { path } = await context.params;

  if (!path.length || path.some((seg) => !SAFE_SEGMENT.test(seg))) {
    return errorJson(400, 'ERR_INVALID_PATH', 'Đường dẫn API không hợp lệ.', corrId);
  }

  const rootPrefix = path[0].toLowerCase();
  if (rootPrefix === 'webhooks' || !ALLOWED_PREFIXES.has(rootPrefix)) {
    return errorJson(
      403,
      'ERR_BFF_FORBIDDEN_PATH',
      `Đường dẫn /api/bff/${path.join('/')} không được phép truy cập từ trình duyệt.`,
      corrId
    );
  }

  const targetUrl = `${getBeApiBaseUrl()}/api/v1/${path.join('/')}${req.nextUrl.search}`;

  const headers = new Headers();
  headers.set('X-Correlation-ID', corrId);

  const contentType = req.headers.get('content-type');
  if (contentType) headers.set('Content-Type', contentType);

  const idemKey = req.headers.get('idempotency-key');
  if (idemKey) headers.set('Idempotency-Key', idemKey);

  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let body: BodyInit | undefined;
  if (!['GET', 'HEAD'].includes(req.method)) {
    const isMultipart = (contentType ?? '').toLowerCase().includes('multipart/form-data');
    if (isMultipart) {
      const buf = await req.arrayBuffer();
      if (buf.byteLength > 0) body = buf;
    } else {
      const rawBody = await req.text();
      if (rawBody.length > 0) body = rawBody;
    }
  }

  let beRes: Response;
  try {
    beRes = await fetch(targetUrl, {
      method: req.method,
      headers,
      body,
      cache: 'no-store',
    });
  } catch {
    return errorJson(502, 'ERR_BE_UNAVAILABLE', 'Không kết nối được tới máy chủ API.', corrId);
  }

  const outHeaders = new Headers();
  const beContentType = beRes.headers.get('content-type');
  if (beContentType) outHeaders.set('Content-Type', beContentType);

  outHeaders.set('X-Correlation-ID', beRes.headers.get('x-correlation-id') ?? corrId);
  outHeaders.set('Cache-Control', 'no-store');

  const replayed = beRes.headers.get('x-idempotency-replayed');
  if (replayed) outHeaders.set('X-Idempotency-Replayed', replayed);

  const resBody = beRes.status === 204 || beRes.status === 304 ? null : await beRes.text();
  return new Response(resBody, { status: beRes.status, headers: outHeaders });
}

export const GET = proxyToBe;
export const POST = proxyToBe;
export const PATCH = proxyToBe;
export const PUT = proxyToBe;
export const DELETE = proxyToBe;
