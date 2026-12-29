import type { ApiEnvelope, ApiErrorDetail, ApiSuccess } from '@/lib/api-types';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly uiAction?: string;
  readonly exceptionRef?: string;
  readonly details?: Record<string, unknown>;
  readonly correlationId?: string;

  constructor(status: number, error: ApiErrorDetail, correlationId?: string) {
    super(error.message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = error.code;
    this.uiAction = error.ui_action;
    this.exceptionRef = error.exception_ref;
    this.details = error.details;
    this.correlationId = correlationId;
  }
}

export interface ApiFetchOptions extends Omit<RequestInit, 'body' | 'headers'> {
  body?: unknown;
  headers?: Record<string, string>;
  idempotencyKey?: string;
  correlationId?: string;
}

function createCorrelationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `corr-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<ApiSuccess<T>> {
  const { body, headers: extraHeaders, idempotencyKey, correlationId, ...rest } = options;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const reqCorrId = correlationId ?? createCorrelationId();

  const headers = new Headers(extraHeaders);
  headers.set('X-Correlation-ID', reqCorrId);

  if (idempotencyKey) {
    headers.set('Idempotency-Key', idempotencyKey);
  }

  let serializedBody: BodyInit | undefined;
  if (body instanceof FormData) {
    // Để trình duyệt tự gắn Content-Type: multipart/form-data; boundary=...
    headers.delete('Content-Type');
    serializedBody = body;
  } else if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
    serializedBody = JSON.stringify(body);
  }

  const res = await fetch(`/api/bff${normalizedPath}`, {
    ...rest,
    headers,
    body: serializedBody,
    credentials: 'same-origin',
    cache: 'no-store',
  });

  const respCorrId = res.headers.get('x-correlation-id') ?? reqCorrId;
  const rawText = await res.text();

  let payload: ApiEnvelope<T> | null = null;
  if (rawText.length > 0) {
    try {
      payload = JSON.parse(rawText) as ApiEnvelope<T>;
    } catch {
      throw new ApiClientError(
        res.status,
        { code: 'ERR_INVALID_RESPONSE', message: 'Phản hồi từ máy chủ không đúng định dạng JSON.' },
        respCorrId
      );
    }
  }

  if (!payload || typeof payload !== 'object' || typeof payload.success !== 'boolean') {
    throw new ApiClientError(
      res.status,
      { code: 'ERR_INVALID_RESPONSE', message: 'Phản hồi API không theo chuẩn Envelope.' },
      respCorrId
    );
  }

  if (!res.ok || !payload.success) {
    const errorDetail: ApiErrorDetail = payload.success
      ? { code: 'ERR_HTTP_ERROR', message: `Yêu cầu thất bại (HTTP ${res.status}).` }
      : payload.error;
    throw new ApiClientError(res.status, errorDetail, payload.meta?.correlation_id ?? respCorrId);
  }

  return payload;
}
