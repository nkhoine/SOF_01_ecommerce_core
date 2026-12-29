import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { getBeApiBaseUrl } from '@/lib/env';

const DEFAULT_CARRIER_SECRETS: Record<string, string> = {
  GHN: 'ghn_webhook_secret_dev',
  GHTK: 'ghtk_webhook_secret_dev',
  VIETTEL_POST: 'vtp_webhook_secret_dev',
  JT: 'jt_webhook_secret_dev',
};

const ALLOWED_EVENTS = new Set([
  'PICKED_UP',
  'IN_TRANSIT',
  'DELIVERY_FAILED',
  'DELIVERED',
  'RETURNED',
]);

export async function POST(req: NextRequest): Promise<Response> {
  const corrId = req.headers.get('x-correlation-id') ?? crypto.randomUUID();

  if (process.env.NODE_ENV === 'production') {
    return Response.json(
      {
        success: false,
        error: { code: 'ERR_NOT_FOUND', message: 'Endpoint chỉ dùng cho môi trường dev.' },
        meta: { correlation_id: corrId, timestamp: new Date().toISOString() },
      },
      { status: 404, headers: { 'X-Correlation-ID': corrId } }
    );
  }

  let input: {
    carrier_code?: string;
    tracking_code?: string;
    order_code?: string;
    event_type?: string;
    pod_url?: string;
    cod_collected_amount?: number;
    failure_reason?: string;
  };
  try {
    input = (await req.json()) as typeof input;
  } catch {
    return Response.json(
      {
        success: false,
        error: { code: 'ERR_INVALID_JSON', message: 'Payload JSON không hợp lệ.' },
        meta: { correlation_id: corrId, timestamp: new Date().toISOString() },
      },
      { status: 400, headers: { 'X-Correlation-ID': corrId } }
    );
  }

  const carrier = String(input.carrier_code || 'GHN').toUpperCase();
  const eventType = String(input.event_type || '').toUpperCase();
  const orderCode = String(input.order_code || '').trim();

  if (!orderCode || !ALLOWED_EVENTS.has(eventType)) {
    return Response.json(
      {
        success: false,
        error: { code: 'ERR_VALIDATION', message: 'Thiếu order_code hoặc event_type không hợp lệ.' },
        meta: { correlation_id: corrId, timestamp: new Date().toISOString() },
      },
      { status: 400, headers: { 'X-Correlation-ID': corrId } }
    );
  }

  const secretEnvKey = `WEBHOOK_SECRET_${carrier}`;
  const secret = process.env[secretEnvKey] || DEFAULT_CARRIER_SECRETS[carrier] || '';
  if (!secret) {
    return Response.json(
      {
        success: false,
        error: { code: 'ERR_VALIDATION', message: `Hãng vận chuyển ${carrier} không được hỗ trợ.` },
        meta: { correlation_id: corrId, timestamp: new Date().toISOString() },
      },
      { status: 400, headers: { 'X-Correlation-ID': corrId } }
    );
  }

  const eventId = `SIM-${carrier}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const webhookPayload = {
    carrier_code: carrier,
    tracking_code: input.tracking_code ?? null,
    order_code: orderCode,
    event_id: eventId,
    event_type: eventType,
    event_time: new Date().toISOString(),
    pod_url:
      eventType === 'DELIVERED'
        ? input.pod_url || `https://placehold.co/600x400/png?text=POD+${encodeURIComponent(orderCode)}`
        : null,
    cod_collected_amount: input.cod_collected_amount ?? 0,
    failure_reason:
      eventType === 'DELIVERY_FAILED'
        ? input.failure_reason || 'Không liên lạc được với người nhận (mô phỏng)'
        : null,
  };

  const rawBody = JSON.stringify(webhookPayload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature =
    'sha256=' + crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');

  const carrierSlug = carrier.toLowerCase();
  const targetUrl = `${getBeApiBaseUrl()}/api/v1/webhooks/shipping/${carrierSlug}`;

  try {
    const beRes = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Correlation-ID': corrId,
        'X-Timestamp': timestamp,
        'X-Signature': signature,
      },
      body: rawBody,
      cache: 'no-store',
    });

    const text = await beRes.text();
    return new Response(text, {
      status: beRes.status,
      headers: {
        'Content-Type': beRes.headers.get('content-type') ?? 'application/json',
        'X-Correlation-ID': beRes.headers.get('x-correlation-id') ?? corrId,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return Response.json(
      {
        success: false,
        error: { code: 'ERR_BE_UNAVAILABLE', message: 'Không kết nối được tới BE để mô phỏng webhook 3PL.' },
        meta: { correlation_id: corrId, timestamp: new Date().toISOString() },
      },
      { status: 502, headers: { 'X-Correlation-ID': corrId } }
    );
  }
}
