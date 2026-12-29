import type { AuthUser, UserSummary } from '@/lib/api-types';

export type { AuthUser, UserSummary };

export interface LoginPayload {
  email: string;
  password: string;
}

export interface LoginBffResponse {
  user: UserSummary;
}
