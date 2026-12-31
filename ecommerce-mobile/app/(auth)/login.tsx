import { router } from 'expo-router';
import { Lock, Mail, ShoppingBag } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import type { AuthUser, LoginResponse } from '@/lib/api-types';
import { DEMO_BUYER_ACCOUNTS } from '@/lib/constants';
import { useAppTheme } from '@/lib/useTheme';
import { useAuthStore } from '@/stores/auth.store';

export default function LoginScreen() {
  const theme = useAppTheme();
  const setAuth = useAuthStore((s) => s.setAuth);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<LoginResponse>('/auth/login', {
        method: 'POST',
        body: { email: email.trim().toLowerCase(), password },
        skipAuth: true,
      });
      await setAuth(res.data.access_token, res.data.user);
      try {
        const me = await apiFetch<AuthUser>('/auth/me');
        useAuthStore.getState().setUser(me.data);
      } catch {
        // fallback to login summary; RootNavigator will retry /auth/me
      }
      router.replace('/(tabs)');
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.message} (${err.code})`
          : 'Không thể kết nối tới máy chủ Backend.';
      Alert.alert('Đăng nhập thất bại', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandBox}>
          <View style={[styles.logoCircle, { backgroundColor: theme.colors.primarySoft }]}>
            <ShoppingBag size={30} color={theme.colors.primary} />
          </View>
          <Text style={[styles.title, { color: theme.colors.text, fontSize: theme.fs(22) }]}>
            Chào mừng trở lại
          </Text>
          <Text style={[styles.subtitle, { color: theme.colors.textMuted, fontSize: theme.fs(13) }]}>
            Đăng nhập bằng tài khoản người mua để đặt hàng & theo dõi đơn
          </Text>
        </View>

        <View
          style={[
            styles.card,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}
        >
          <Text style={[styles.label, { color: theme.colors.textSecondary, fontSize: theme.fs(13) }]}>
            Email
          </Text>
          <View
            style={[
              styles.inputWrap,
              { backgroundColor: theme.colors.inputBg, borderColor: theme.colors.border },
            ]}
          >
            <Mail size={18} color={theme.colors.textMuted} />
            <TextInput
              style={[styles.input, { color: theme.colors.text, fontSize: theme.fs(14) }]}
              placeholder="buyer@example.com"
              placeholderTextColor={theme.colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
          </View>

          <Text style={[styles.label, { color: theme.colors.textSecondary, fontSize: theme.fs(13) }]}>
            Mật khẩu
          </Text>
          <View
            style={[
              styles.inputWrap,
              { backgroundColor: theme.colors.inputBg, borderColor: theme.colors.border },
            ]}
          >
            <Lock size={18} color={theme.colors.textMuted} />
            <TextInput
              style={[styles.input, { color: theme.colors.text, fontSize: theme.fs(14) }]}
              placeholder="Nhập mật khẩu"
              placeholderTextColor={theme.colors.textMuted}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
          </View>

          <Pressable
            onPress={handleLogin}
            disabled={loading}
            style={[styles.submitBtn, { backgroundColor: theme.colors.primary }]}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={[styles.submitText, { fontSize: theme.fs(15) }]}>Đăng nhập</Text>
            )}
          </Pressable>

          <Pressable
            onPress={() => router.push('/(auth)/register')}
            style={styles.linkRow}
          >
            <Text style={[styles.linkText, { color: theme.colors.textMuted, fontSize: theme.fs(13) }]}>
              Chưa có tài khoản?{' '}
              <Text style={{ color: theme.colors.primary, fontWeight: '700' }}>
                Đăng ký ngay
              </Text>
            </Text>
          </Pressable>
        </View>

        {__DEV__ ? (
          <View
            style={[
              styles.card,
              { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
            ]}
          >
            <Text style={[styles.devTitle, { color: theme.colors.text, fontSize: theme.fs(13) }]}>
              Chọn nhanh tài khoản test (__DEV__)
            </Text>
            {DEMO_BUYER_ACCOUNTS.map((acc) => (
              <Pressable
                key={acc.email}
                onPress={() => {
                  setEmail(acc.email);
                  setPassword('password');
                }}
                style={[
                  styles.devRow,
                  { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceAlt },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.devLabel, { color: theme.colors.text, fontSize: theme.fs(13) }]}>
                    {acc.label}
                  </Text>
                  <Text style={[styles.devNote, { color: theme.colors.textMuted, fontSize: theme.fs(11) }]}>
                    {acc.email} • {acc.note}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 32,
    gap: 20,
  },
  brandBox: {
    alignItems: 'center',
    gap: 8,
  },
  logoCircle: {
    width: 60,
    height: 60,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  subtitle: {
    textAlign: 'center',
    paddingHorizontal: 12,
    lineHeight: 19,
  },
  card: {
    gap: 10,
  },
  label: {
    fontWeight: '600',
    marginTop: 4,
  },
  inputWrap: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 12,
    gap: 10,
  },
  input: {
    flex: 1,
    paddingVertical: 0,
    height: '100%',
  },
  submitBtn: {
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  submitText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  linkRow: {
    alignItems: 'center',
    paddingTop: 8,
  },
  linkText: {
    fontWeight: '500',
  },
  devTitle: {
    fontWeight: '700',
    marginBottom: 4,
  },
  devRow: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  devLabel: {
    fontWeight: '600',
  },
  devNote: {
    marginTop: 2,
  },
});
