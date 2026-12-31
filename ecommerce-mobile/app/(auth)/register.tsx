import { router } from 'expo-router';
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
import { useAppTheme } from '@/lib/useTheme';
import { useAuthStore } from '@/stores/auth.store';

export default function RegisterScreen() {
  const theme = useAppTheme();
  const setAuth = useAuthStore((s) => s.setAuth);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    if (!fullName.trim() || !phone.trim() || !email.trim() || password.length < 6) {
      Alert.alert(
        'Thông tin chưa hợp lệ',
        'Vui lòng nhập họ tên, SĐT Việt Nam, email và mật khẩu tối thiểu 6 ký tự.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<LoginResponse>('/auth/register', {
        method: 'POST',
        body: {
          full_name: fullName.trim(),
          phone: phone.trim(),
          email: email.trim().toLowerCase(),
          password,
        },
        skipAuth: true,
      });
      await setAuth(res.data.access_token, res.data.user);
      try {
        const me = await apiFetch<AuthUser>('/auth/me');
        useAuthStore.getState().setUser(me.data);
      } catch {
        // ignore
      }
      Alert.alert('Thành công', 'Đăng ký tài khoản thành công!');
      router.replace('/(tabs)');
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? `${err.message} (${err.code})`
          : 'Không thể kết nối tới máy chủ Backend.';
      Alert.alert('Đăng ký thất bại', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View
          style={[
            styles.card,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}
        >
          <Text style={[styles.label, { color: theme.colors.textSecondary, fontSize: theme.fs(13) }]}>
            Họ và tên
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: theme.colors.inputBg,
                borderColor: theme.colors.border,
                color: theme.colors.text,
                fontSize: theme.fs(14),
              },
            ]}
            placeholder="Nguyễn Văn A"
            placeholderTextColor={theme.colors.textMuted}
            value={fullName}
            onChangeText={setFullName}
          />

          <Text style={[styles.label, { color: theme.colors.textSecondary, fontSize: theme.fs(13) }]}>
            Số điện thoại
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: theme.colors.inputBg,
                borderColor: theme.colors.border,
                color: theme.colors.text,
                fontSize: theme.fs(14),
              },
            ]}
            placeholder="0912345678"
            placeholderTextColor={theme.colors.textMuted}
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
          />

          <Text style={[styles.label, { color: theme.colors.textSecondary, fontSize: theme.fs(13) }]}>
            Email
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: theme.colors.inputBg,
                borderColor: theme.colors.border,
                color: theme.colors.text,
                fontSize: theme.fs(14),
              },
            ]}
            placeholder="buyer@example.com"
            placeholderTextColor={theme.colors.textMuted}
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />

          <Text style={[styles.label, { color: theme.colors.textSecondary, fontSize: theme.fs(13) }]}>
            Mật khẩu (tối thiểu 6 ký tự)
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                backgroundColor: theme.colors.inputBg,
                borderColor: theme.colors.border,
                color: theme.colors.text,
                fontSize: theme.fs(14),
              },
            ]}
            placeholder="••••••"
            placeholderTextColor={theme.colors.textMuted}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          <Pressable
            onPress={handleRegister}
            disabled={loading}
            style={[styles.submitBtn, { backgroundColor: theme.colors.primary }]}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={[styles.submitText, { fontSize: theme.fs(15) }]}>Tạo tài khoản</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
  },
  card: {
    gap: 10,
  },
  label: {
    fontWeight: '600',
    marginTop: 4,
  },
  input: {
    height: 46,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 0,
  },
  submitBtn: {
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  submitText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
