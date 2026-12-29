import { ApiClientError, apiFetch } from '@/lib/http';
import type { ApiEnvelope, ApiErrorDetail, ApiSuccess } from '@/lib/api-types';
import type { AuthUser, LoginBffResponse, LoginPayload } from '@/features/auth/types';

export async function loginWithBff(payload: LoginPayload): Promise<ApiSuccess<LoginBffResponse>> {
  const corrId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `login-${Date.now()}`;

  const res = await fetch('/api/bff/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Correlation-ID': corrId,
    },
    body: JSON.stringify(payload),
    credentials: 'same-origin',
    cache: 'no-store',
  });

  const respCorrId = res.headers.get('x-correlation-id') ?? corrId;
  const text = await res.text();
  let json: ApiEnvelope<LoginBffResponse>;
  try {
    json = JSON.parse(text) as ApiEnvelope<LoginBffResponse>;
  } catch {
    throw new ApiClientError(
      res.status,
      { code: 'ERR_INVALID_RESPONSE', message: 'Phản hồi đăng nhập không hợp lệ.' },
      respCorrId
    );
  }

  if (!res.ok || !json.success) {
    const errDetail: ApiErrorDetail = json.success
      ? { code: 'ERR_LOGIN_FAILED', message: 'Đăng nhập thất bại.' }
      : json.error;
    throw new ApiClientError(res.status, errDetail, json.meta?.correlation_id ?? respCorrId);
  }

  return json;
}

export async function logoutWithBff(): Promise<void> {
  await fetch('/api/bff/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
  });
}

export function fetchMe() {
  return apiFetch<AuthUser>('/auth/me');
}

export function registerAccount(payload: {
  email: string;
  phone: string;
  full_name: string;
  password: string;
}) {
  return apiFetch<{ access_token: string; token_type: string; expires_in: number; user: AuthUser }>('/auth/register', {
    method: 'POST',
    body: payload,
  });
}

export function updateProfile(payload: { full_name?: string; phone?: string }) {
  return apiFetch<AuthUser>('/auth/me', {
    method: 'PATCH',
    body: payload,
  });
}

export function changePassword(payload: { current_password: string; new_password: string }) {
  return apiFetch<{ changed: boolean }>('/auth/change-password', {
    method: 'POST',
    body: payload,
  });
}

export function updateSavedAddresses(saved_addresses: AuthUser['saved_addresses']) {
  return apiFetch<{ saved_addresses: AuthUser['saved_addresses'] }>('/auth/addresses', {
    method: 'PUT',
    body: { saved_addresses },
  });
}
