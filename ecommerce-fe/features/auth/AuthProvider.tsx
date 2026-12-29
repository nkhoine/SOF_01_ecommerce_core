'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchMe, logoutWithBff } from '@/features/auth/api';
import { getCart } from '@/features/cart/api';
import type { AuthUser } from '@/features/auth/types';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  cartCount: number;
  refreshUser: () => Promise<AuthUser | null>;
  refreshCartCount: () => Promise<number>;
  setCartCount: (count: number) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [cartCount, setCartCount] = useState<number>(0);

  const refreshCartCount = useCallback(async (role?: string): Promise<number> => {
    const activeRole = role ?? user?.role;
    if (activeRole !== 'BUYER') {
      setCartCount(0);
      return 0;
    }
    try {
      const res = await getCart();
      const count = res.data.total_quantity ?? 0;
      setCartCount(count);
      return count;
    } catch {
      return 0;
    }
  }, [user?.role]);

  const refreshUser = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const res = await fetchMe();
      setUser(res.data);
      if (res.data.role === 'BUYER') {
        void getCart()
          .then((c) => setCartCount(c.data.total_quantity ?? 0))
          .catch(() => setCartCount(0));
      } else {
        setCartCount(0);
      }
      return res.data;
    } catch {
      setUser(null);
      setCartCount(0);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchMe()
      .then((res) => {
        if (!active) return;
        setUser(res.data);
        if (res.data.role === 'BUYER') {
          void getCart()
            .then((c) => {
              if (active) setCartCount(c.data.total_quantity ?? 0);
            })
            .catch(() => {
              if (active) setCartCount(0);
            });
        } else {
          setCartCount(0);
        }
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setCartCount(0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    await logoutWithBff();
    setUser(null);
    setCartCount(0);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        cartCount,
        refreshUser,
        refreshCartCount: () => refreshCartCount(user?.role),
        setCartCount,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth phải được dùng bên trong AuthProvider.');
  }
  return ctx;
}
