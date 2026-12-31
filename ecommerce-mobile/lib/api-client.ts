import { router } from 'expo-router';
import type { ApiEnvelope, ApiErrorDetail, ApiSuccess } from '@/lib/api-types';
import { getStoredToken, useAuthStore } from '@/stores/auth.store';

export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');

const PUBLIC_PATHS = ['/auth/login', '/auth/register', '/health'];
const IDEMPOTENT_POST_PATTERNS = [/^\/orders$/, /^\/orders\/[^/]+\/cancel$/];

let isHandling401 = false;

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
  skipAuth?: boolean;
}

export function generateUuidV4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function resolveAssetUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  if (path.includes('cdn.domain.vn')) return undefined;
  if (/^https?:\/\//i.test(path)) {
    // Rewrite localhost / 127.0.0.1 URLs saved by BE so Emulator/real device can reach API_BASE_URL
    if (API_BASE_URL && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(path)) {
      return path.replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i, API_BASE_URL);
    }
    return path;
  }
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

function isPublicEndpoint(path: string): boolean {
  const clean = path.split('?')[0];
  return PUBLIC_PATHS.includes(clean);
}

function requiresIdempotency(method: string, path: string): boolean {
  if (method.toUpperCase() !== 'POST') return false;
  const clean = path.split('?')[0];
  return IDEMPOTENT_POST_PATTERNS.some((re) => re.test(clean));
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<ApiSuccess<T>> {
  const { body, headers: extraHeaders, idempotencyKey, correlationId, skipAuth, method = 'GET', ...rest } = options;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const reqCorrId = correlationId ?? generateUuidV4();

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Correlation-ID': reqCorrId,
    ...extraHeaders,
  };

  if (!skipAuth && !isPublicEndpoint(normalizedPath)) {
    const token = await getStoredToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  } else if (requiresIdempotency(method, normalizedPath)) {
    headers['Idempotency-Key'] = generateUuidV4();
  }

  let serializedBody: BodyInit | undefined;
  if (body instanceof FormData) {
    serializedBody = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    serializedBody = JSON.stringify(body);
  }

  const url = `${API_BASE_URL}/api/v1${normalizedPath}`;
  const res = await fetch(url, {
    ...rest,
    method,
    headers,
    body: serializedBody,
  });

  const respCorrId = res.headers.get('x-correlation-id') ?? reqCorrId;

  if (res.status === 401 && !isPublicEndpoint(normalizedPath) && !isHandling401) {
    isHandling401 = true;
    try {
      await useAuthStore.getState().logout();
      router.replace('/(auth)/login');
    } finally {
      setTimeout(() => {
        isHandling401 = false;
      }, 800);
    }
  }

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
