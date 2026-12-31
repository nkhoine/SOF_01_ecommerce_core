import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'expo-router';
import { Home, Package, ShoppingCart, User } from 'lucide-react-native';
import React from 'react';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiFetch } from '@/lib/api-client';
import type { CartResponse } from '@/lib/api-types';
import { useAppTheme } from '@/lib/useTheme';
import { useAuthStore } from '@/stores/auth.store';

export default function TabsLayout() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const token = useAuthStore((s) => s.token);

  const { data: cartData } = useQuery({
    queryKey: ['cart'],
    queryFn: async () => (await apiFetch<CartResponse>('/cart')).data,
    enabled: Boolean(token),
  });

  const cartCount = cartData?.total_quantity ?? 0;
  const bottomPad = Math.max(insets.bottom, 6);

  return (
    <Tabs
      screenOptions={{
        headerStyle: {
          backgroundColor: theme.colors.surface,
          elevation: 0,
          shadowOpacity: 0,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.colors.hairline,
        },
        headerTintColor: theme.colors.text,
        headerTitleStyle: {
          fontSize: theme.fs(18),
          fontWeight: '700',
        },
        tabBarStyle: {
          backgroundColor: theme.colors.tabBar,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: theme.colors.hairline,
          elevation: 0,
          shadowOpacity: 0,
          height: 52 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: theme.fs(11),
          fontWeight: '500',
        },
        tabBarActiveTintColor: theme.colors.text,
        tabBarInactiveTintColor: theme.colors.textMuted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Trang chủ',
          headerShown: false,
          tabBarIcon: ({ color, size, focused }) => (
            <Home size={size - 1} color={color} strokeWidth={focused ? 2.4 : 1.75} />
          ),
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: 'Giỏ hàng',
          tabBarBadge: cartCount > 0 ? (cartCount > 99 ? '99+' : cartCount) : undefined,
          tabBarBadgeStyle: {
            backgroundColor: theme.colors.primary,
            color: '#FFFFFF',
            fontSize: 10,
            fontWeight: '700',
            minWidth: 18,
            height: 18,
            lineHeight: 17,
          },
          tabBarIcon: ({ color, size, focused }) => (
            <ShoppingCart size={size - 1} color={color} strokeWidth={focused ? 2.4 : 1.75} />
          ),
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: 'Đơn hàng',
          tabBarIcon: ({ color, size, focused }) => (
            <Package size={size - 1} color={color} strokeWidth={focused ? 2.4 : 1.75} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Cá nhân',
          tabBarIcon: ({ color, size, focused }) => (
            <User size={size - 1} color={color} strokeWidth={focused ? 2.4 : 1.75} />
          ),
        }}
      />
    </Tabs>
  );
}
