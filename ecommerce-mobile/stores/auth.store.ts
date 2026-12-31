import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import type { AuthUser } from '@/lib/api-types';

const TOKEN_STORAGE_KEY = 'ecommerce_buyer_jwt_token';

interface AuthState {
  token: string | null;
  user: AuthUser | null;
  isHydrated: boolean;
  setAuth: (token: string, user: AuthUser) => Promise<void>;
  setUser: (user: AuthUser) => void;
  hydrate: () => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  user: null,
  isHydrated: false,

  setAuth: async (token, user) => {
    await SecureStore.setItemAsync(TOKEN_STORAGE_KEY, token);
    set({ token, user, isHydrated: true });
  },

  setUser: (user) => {
    set({ user });
  },

  hydrate: async () => {
    try {
      const token = await SecureStore.getItemAsync(TOKEN_STORAGE_KEY);
      set({ token: token || null, isHydrated: true });
    } catch {
      set({ token: null, isHydrated: true });
    }
  },

  logout: async () => {
    try {
      await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY);
    } catch {
      // ignore storage errors on clear
    }
    set({ token: null, user: null, isHydrated: true });
  },
}));

export async function getStoredToken(): Promise<string | null> {
  const cached = useAuthStore.getState().token;
  if (cached) return cached;
  try {
    return await SecureStore.getItemAsync(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}
