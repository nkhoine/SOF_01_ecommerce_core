import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  AlertTriangle,
  Edit3,
  KeyRound,
  LogOut,
  MapPin,
  Palette,
  Pin,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  User,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import type { AuthUser, CategoriesResponse, SavedAddress } from '@/lib/api-types';
import { PROVINCE_PRESETS } from '@/lib/constants';
import {
  ACCENT_PALETTES,
  FONT_SCALE_VALUES,
  type AccentKey,
  type FontScaleKey,
  type ThemeMode,
} from '@/lib/theme';
import { useAppTheme } from '@/lib/useTheme';
import { useAuthStore } from '@/stores/auth.store';
import { usePreferencesStore } from '@/stores/preferences.store';

export default function ProfileScreen() {
  const theme = useAppTheme();
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const logout = useAuthStore((s) => s.logout);

  const prefs = usePreferencesStore();

  const [editProfileModal, setEditProfileModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');

  const [pwdModal, setPwdModal] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');

  const [addrModal, setAddrModal] = useState(false);
  const [editingAddrIdx, setEditingAddrIdx] = useState<number | null>(null);
  const [addrLabel, setAddrLabel] = useState('Nhà riêng');
  const [addrName, setAddrName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrPresetIdx, setAddrPresetIdx] = useState(0);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const res = await apiFetch<CategoriesResponse>('/products/categories');
      return Array.isArray(res.data?.items) ? res.data.items : [];
    },
  });

  const handleSaveProfile = async () => {
    if (!editName.trim() || !editPhone.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập họ tên và SĐT.');
      return;
    }
    try {
      const res = await apiFetch<AuthUser>('/auth/me', {
        method: 'PATCH',
        body: { full_name: editName.trim(), phone: editPhone.trim() },
      });
      setUser(res.data);
      setEditProfileModal(false);
      Alert.alert('Thành công', 'Đã cập nhật hồ sơ.');
    } catch (err) {
      Alert.alert('Lỗi', err instanceof ApiClientError ? err.message : 'Cập nhật thất bại.');
    }
  };

  const handleChangePassword = async () => {
    if (!currentPwd || newPwd.length < 6) {
      Alert.alert('Lỗi', 'Vui lòng nhập mật khẩu hiện tại và mật khẩu mới tối thiểu 6 ký tự.');
      return;
    }
    try {
      await apiFetch('/auth/change-password', {
        method: 'POST',
        body: { current_password: currentPwd, new_password: newPwd },
      });
      Alert.alert('Thành công', 'Đã đổi mật khẩu.');
      setPwdModal(false);
      setCurrentPwd('');
      setNewPwd('');
    } catch (err) {
      Alert.alert('Lỗi', err instanceof ApiClientError ? err.message : 'Đổi mật khẩu thất bại.');
    }
  };

  const openAddAddress = () => {
    setEditingAddrIdx(null);
    setAddrLabel('Nhà riêng');
    setAddrName(user?.full_name ?? '');
    setAddrPhone(user?.phone ?? '');
    setAddrStreet('');
    setAddrPresetIdx(0);
    setAddrModal(true);
  };

  const openEditAddress = (addr: SavedAddress, idx: number) => {
    setEditingAddrIdx(idx);
    setAddrLabel(addr.label ?? 'Nhà riêng');
    setAddrName(addr.recipient_name);
    setAddrPhone(addr.phone);
    setAddrStreet(addr.street_address);
    const pIdx = PROVINCE_PRESETS.findIndex((p) => p.province_code === addr.province_code);
    setAddrPresetIdx(pIdx >= 0 ? pIdx : 0);
    setAddrModal(true);
  };

  const handleSaveAddress = async () => {
    if (!addrName.trim() || !addrPhone.trim() || !addrStreet.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập đầy đủ họ tên, SĐT và địa chỉ.');
      return;
    }
    const preset = PROVINCE_PRESETS[addrPresetIdx] ?? PROVINCE_PRESETS[0];
    const current = user?.saved_addresses ?? [];
    const newItem: SavedAddress = {
      label: addrLabel.trim() || preset.label,
      recipient_name: addrName.trim(),
      phone: addrPhone.trim(),
      province_code: preset.province_code,
      district_code: preset.district_code,
      ward_code: preset.ward_code,
      street_address: addrStreet.trim(),
      is_default: editingAddrIdx !== null ? Boolean(current[editingAddrIdx]?.is_default) : current.length === 0,
    };
    const nextList =
      editingAddrIdx !== null
        ? current.map((a, i) => (i === editingAddrIdx ? newItem : a))
        : [...current, newItem];
    try {
      const res = await apiFetch<AuthUser>('/auth/addresses', {
        method: 'PUT',
        body: { saved_addresses: nextList },
      });
      setUser(res.data);
      setAddrModal(false);
    } catch (err) {
      Alert.alert('Lỗi', err instanceof ApiClientError ? err.message : 'Lưu địa chỉ thất bại.');
    }
  };

  const handleSetDefaultAddress = async (idx: number) => {
    const nextList = (user?.saved_addresses ?? []).map((a, i) => ({
      ...a,
      is_default: i === idx,
    }));
    try {
      const res = await apiFetch<AuthUser>('/auth/addresses', {
        method: 'PUT',
        body: { saved_addresses: nextList },
      });
      setUser(res.data);
    } catch (err) {
      Alert.alert('Lỗi', err instanceof ApiClientError ? err.message : 'Không thể đặt mặc định.');
    }
  };

  const handleDeleteAddress = async (idx: number) => {
    const nextList = (user?.saved_addresses ?? []).filter((_, i) => i !== idx);
    try {
      const res = await apiFetch<AuthUser>('/auth/addresses', {
        method: 'PUT',
        body: { saved_addresses: nextList },
      });
      setUser(res.data);
    } catch (err) {
      Alert.alert('Lỗi', err instanceof ApiClientError ? err.message : 'Xóa địa chỉ thất bại.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={styles.container}
    >
      {/* Account card */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        ]}
      >
        <View style={styles.rowCenter}>
          <View style={[styles.avatar, { backgroundColor: theme.colors.primarySoft }]}>
            <User size={24} color={theme.colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, { color: theme.colors.text, fontSize: theme.fs(16) }]}>
              {token && user ? user.full_name : 'Khách vãng lai'}
            </Text>
            <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
              {token && user ? `${user.email} • ${user.phone}` : 'Đăng nhập để đặt hàng & quản lý sổ địa chỉ'}
            </Text>
          </View>
          {token && user ? (
            <Pressable
              onPress={() => {
                setEditName(user.full_name);
                setEditPhone(user.phone);
                setEditProfileModal(true);
              }}
              hitSlop={8}
            >
              <Edit3 size={18} color={theme.colors.primary} />
            </Pressable>
          ) : null}
        </View>

        {token && user?.is_cod_blocked ? (
          <View style={[styles.warningBox, { backgroundColor: theme.colors.dangerSoft }]}>
            <AlertTriangle size={16} color={theme.colors.danger} />
            <Text style={{ color: theme.colors.danger, fontSize: theme.fs(12), flex: 1 }}>
              Tài khoản đang bị tạm khóa thanh toán COD (BR-09) do có {user.failed_delivery_count}{' '}
              lần giao hàng thất bại.
            </Text>
          </View>
        ) : null}

        {token ? (
          <View style={styles.btnRow}>
            <Pressable
              onPress={() => setPwdModal(true)}
              style={[styles.outlineBtn, { borderColor: theme.colors.border }]}
            >
              <KeyRound size={15} color={theme.colors.text} />
              <Text style={{ color: theme.colors.text, fontWeight: '600', fontSize: theme.fs(13) }}>
                Đổi mật khẩu
              </Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                await logout();
                router.replace('/(auth)/login');
              }}
              style={[styles.outlineBtn, { borderColor: theme.colors.danger }]}
            >
              <LogOut size={15} color={theme.colors.danger} />
              <Text style={{ color: theme.colors.danger, fontWeight: '600', fontSize: theme.fs(13) }}>
                Đăng xuất
              </Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => router.push('/(auth)/login')}
            style={[styles.primaryBtn, { backgroundColor: theme.colors.primary }]}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: theme.fs(14) }}>
              Đăng nhập / Đăng ký
            </Text>
          </Pressable>
        )}
      </View>

      {/* Saved addresses */}
      {token && user ? (
        <View
          style={[
            styles.card,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={styles.rowCenter}>
              <MapPin size={18} color={theme.colors.primary} />
              <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(15) }]}>
                Sổ địa chỉ ({user.saved_addresses?.length ?? 0})
              </Text>
            </View>
            <Pressable onPress={openAddAddress} style={styles.addLink}>
              <Plus size={16} color={theme.colors.primary} />
              <Text style={{ color: theme.colors.primary, fontWeight: '700', fontSize: theme.fs(13) }}>
                Thêm
              </Text>
            </Pressable>
          </View>

          {(user.saved_addresses ?? []).length === 0 ? (
            <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(13) }}>
              Chưa có địa chỉ giao hàng nào.
            </Text>
          ) : (
            user.saved_addresses.map((addr, idx) => (
              <View
                key={`${addr.recipient_name}-${idx}`}
                style={[
                  styles.addrItem,
                  {
                    borderColor: addr.is_default ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: theme.colors.text, fontWeight: '600', fontSize: theme.fs(13) }}>
                    {addr.label ? `[${addr.label}] ` : ''}
                    {addr.recipient_name} • {addr.phone}
                  </Text>
                  <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
                    {addr.street_address}
                  </Text>
                  {addr.is_default ? (
                    <Text style={{ color: theme.colors.primary, fontSize: theme.fs(11), fontWeight: '700' }}>
                      Mặc định
                    </Text>
                  ) : null}
                </View>
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  {!addr.is_default ? (
                    <Pressable onPress={() => handleSetDefaultAddress(idx)} hitSlop={8}>
                      <Star size={16} color={theme.colors.textMuted} />
                    </Pressable>
                  ) : null}
                  <Pressable onPress={() => openEditAddress(addr, idx)} hitSlop={8}>
                    <Edit3 size={16} color={theme.colors.primary} />
                  </Pressable>
                  <Pressable onPress={() => handleDeleteAddress(idx)} hitSlop={8}>
                    <Trash2 size={16} color={theme.colors.danger} />
                  </Pressable>
                </View>
              </View>
            ))
          )}
        </View>
      ) : null}

      {/* Theme & UX Customization */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={styles.rowCenter}>
            <Palette size={18} color={theme.colors.primary} />
            <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(15) }]}>
              Tùy biến giao diện
            </Text>
          </View>
          <Pressable onPress={() => prefs.resetDefaults()} style={styles.addLink}>
            <RotateCcw size={14} color={theme.colors.textMuted} />
            <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>Mặc định</Text>
          </Pressable>
        </View>

        {/* Live Preview Box */}
        <View
          style={[
            styles.previewBox,
            { backgroundColor: theme.colors.background, borderColor: theme.colors.border },
          ]}
        >
          <Text style={{ color: theme.colors.text, fontWeight: '700', fontSize: theme.fs(14) }}>
            Xem trước giao diện
          </Text>
          <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
            Bố cục: {prefs.productLayout === 'grid' ? 'Lưới 2 cột' : 'Danh sách 1 cột'} • Cỡ chữ:{' '}
            {FONT_SCALE_VALUES[prefs.fontScale].label}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <View
              style={{
                backgroundColor: theme.colors.primary,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 8,
              }}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: theme.fs(12) }}>
                Nút chính
              </Text>
            </View>
            <View
              style={{
                backgroundColor: theme.colors.primarySoft,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 8,
              }}
            >
              <Text style={{ color: theme.colors.primary, fontWeight: '700', fontSize: theme.fs(12) }}>
                Nhãn phụ
              </Text>
            </View>
          </View>
        </View>

        <Text style={[styles.subLabel, { color: theme.colors.textSecondary, fontSize: theme.fs(13) }]}>
          Chế độ hiển thị
        </Text>
        <View style={styles.chipRow}>
          {[
            { key: 'light', label: 'Sáng' },
            { key: 'dark', label: 'Tối' },
            { key: 'system', label: 'Hệ thống' },
          ].map((m) => {
            const active = prefs.themeMode === m.key;
            return (
              <Pressable
                key={m.key}
                onPress={() => prefs.setThemeMode(m.key as ThemeMode)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.colors.primary : theme.colors.surfaceAlt,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFFFFF' : theme.colors.text, fontWeight: '600', fontSize: theme.fs(12) }}>
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.subLabel, { color: theme.colors.textSecondary, fontSize: theme.fs(13) }]}>
          Màu chủ đạo
        </Text>
        <View style={styles.colorRow}>
          {(Object.keys(ACCENT_PALETTES) as AccentKey[]).map((key) => {
            const p = ACCENT_PALETTES[key];
            const active = prefs.accentColor === key;
            return (
              <Pressable
                key={key}
                onPress={() => prefs.setAccentColor(key)}
                style={[
                  styles.colorDot,
                  {
                    backgroundColor: p.primary,
                    borderWidth: active ? 3 : 0,
                    borderColor: theme.colors.text,
                  },
                ]}
              />
            );
          })}
        </View>

        <Text style={[styles.subLabel, { color: theme.colors.textSecondary, fontSize: theme.fs(13) }]}>
          Cỡ chữ
        </Text>
        <View style={styles.chipRow}>
          {(Object.keys(FONT_SCALE_VALUES) as FontScaleKey[]).map((key) => {
            const active = prefs.fontScale === key;
            return (
              <Pressable
                key={key}
                onPress={() => prefs.setFontScale(key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.colors.primary : theme.colors.surfaceAlt,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFFFFF' : theme.colors.text, fontWeight: '600', fontSize: theme.fs(12) }}>
                  {FONT_SCALE_VALUES[key].label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.subLabel, { color: theme.colors.textSecondary, fontSize: theme.fs(13) }]}>
          Bố cục danh sách sản phẩm
        </Text>
        <View style={styles.chipRow}>
          {[
            { key: 'grid', label: 'Lưới 2 cột' },
            { key: 'list', label: 'Danh sách 1 cột' },
          ].map((l) => {
            const active = prefs.productLayout === l.key;
            return (
              <Pressable
                key={l.key}
                onPress={() => prefs.setProductLayout(l.key as 'grid' | 'list')}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.colors.primary : theme.colors.surfaceAlt,
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFFFFF' : theme.colors.text, fontWeight: '600', fontSize: theme.fs(12) }}>
                  {l.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {categories.length > 0 ? (
          <>
            <Text style={[styles.subLabel, { color: theme.colors.textSecondary, fontSize: theme.fs(13) }]}>
              Ghim danh mục yêu thích lên đầu Trang chủ
            </Text>
            <View style={styles.chipRow}>
              {categories.map((name) => {
                const pinned = prefs.pinnedCategories.includes(name);
                return (
                  <Pressable
                    key={name}
                    onPress={() => prefs.togglePinnedCategory(name)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: pinned ? theme.colors.primarySoft : theme.colors.surfaceAlt,
                        borderColor: pinned ? theme.colors.primary : theme.colors.border,
                      },
                    ]}
                  >
                    <Pin size={12} color={pinned ? theme.colors.primary : theme.colors.textMuted} />
                    <Text
                      style={{
                        color: pinned ? theme.colors.primary : theme.colors.text,
                        fontWeight: '600',
                        fontSize: theme.fs(12),
                      }}
                    >
                      {name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
      </View>

      {/* Edit Profile Modal */}
      <Modal visible={editProfileModal} transparent animationType="fade" onRequestClose={() => setEditProfileModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.colors.surface }]}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(16) }]}>
              Chỉnh sửa hồ sơ
            </Text>
            <TextInput
              style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]}
              placeholder="Họ và tên"
              placeholderTextColor={theme.colors.textMuted}
              value={editName}
              onChangeText={setEditName}
            />
            <TextInput
              style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]}
              placeholder="Số điện thoại"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="phone-pad"
              value={editPhone}
              onChangeText={setEditPhone}
            />
            <View style={styles.btnRow}>
              <Pressable
                onPress={() => setEditProfileModal(false)}
                style={[styles.outlineBtn, { borderColor: theme.colors.border }]}
              >
                <Text style={{ color: theme.colors.text }}>Hủy</Text>
              </Pressable>
              <Pressable
                onPress={handleSaveProfile}
                style={[styles.primaryBtn, { flex: 1, backgroundColor: theme.colors.primary }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Lưu</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Change Password Modal */}
      <Modal visible={pwdModal} transparent animationType="fade" onRequestClose={() => setPwdModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.colors.surface }]}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(16) }]}>
              Đổi mật khẩu
            </Text>
            <TextInput
              style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]}
              placeholder="Mật khẩu hiện tại"
              placeholderTextColor={theme.colors.textMuted}
              secureTextEntry
              value={currentPwd}
              onChangeText={setCurrentPwd}
            />
            <TextInput
              style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]}
              placeholder="Mật khẩu mới (tối thiểu 6 ký tự)"
              placeholderTextColor={theme.colors.textMuted}
              secureTextEntry
              value={newPwd}
              onChangeText={setNewPwd}
            />
            <View style={styles.btnRow}>
              <Pressable
                onPress={() => setPwdModal(false)}
                style={[styles.outlineBtn, { borderColor: theme.colors.border }]}
              >
                <Text style={{ color: theme.colors.text }}>Hủy</Text>
              </Pressable>
              <Pressable
                onPress={handleChangePassword}
                style={[styles.primaryBtn, { flex: 1, backgroundColor: theme.colors.primary }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Cập nhật</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add/Edit Address Modal */}
      <Modal visible={addrModal} transparent animationType="fade" onRequestClose={() => setAddrModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.colors.surface }]}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(16) }]}>
              {editingAddrIdx !== null ? 'Sửa địa chỉ giao hàng' : 'Thêm địa chỉ giao hàng'}
            </Text>
            <TextInput
              style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]}
              placeholder="Nhãn (vd: Nhà riêng, Công ty)"
              placeholderTextColor={theme.colors.textMuted}
              value={addrLabel}
              onChangeText={setAddrLabel}
            />
            <TextInput
              style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]}
              placeholder="Tên người nhận"
              placeholderTextColor={theme.colors.textMuted}
              value={addrName}
              onChangeText={setAddrName}
            />
            <TextInput
              style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]}
              placeholder="Số điện thoại"
              placeholderTextColor={theme.colors.textMuted}
              keyboardType="phone-pad"
              value={addrPhone}
              onChangeText={setAddrPhone}
            />
            <TextInput
              style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]}
              placeholder="Số nhà, tên đường..."
              placeholderTextColor={theme.colors.textMuted}
              value={addrStreet}
              onChangeText={setAddrStreet}
            />
            <View style={styles.chipRow}>
              {PROVINCE_PRESETS.map((p, idx) => (
                <Pressable
                  key={p.province_code}
                  onPress={() => setAddrPresetIdx(idx)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor:
                        addrPresetIdx === idx ? theme.colors.primary : theme.colors.surfaceAlt,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: addrPresetIdx === idx ? '#FFFFFF' : theme.colors.text,
                      fontSize: theme.fs(11),
                    }}
                  >
                    {p.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.btnRow}>
              <Pressable
                onPress={() => setAddrModal(false)}
                style={[styles.outlineBtn, { borderColor: theme.colors.border }]}
              >
                <Text style={{ color: theme.colors.text }}>Hủy</Text>
              </Pressable>
              <Pressable
                onPress={handleSaveAddress}
                style={[styles.primaryBtn, { flex: 1, backgroundColor: theme.colors.primary }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Lưu địa chỉ</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingVertical: 8, gap: 4, paddingBottom: 32 },
  card: {
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(128,128,128,0.2)',
    gap: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontWeight: '700' },
  sectionTitle: { fontWeight: '700' },
  subLabel: { fontWeight: '600', marginTop: 4 },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
  },
  previewBox: {
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  btnRow: { flexDirection: 'row', gap: 10 },
  outlineBtn: {
    flex: 1,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
  },
  primaryBtn: {
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addrItem: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    gap: 10,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  colorRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  colorDot: { width: 32, height: 32, borderRadius: 999 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 16,
    padding: 18,
    gap: 12,
  },
  input: {
    height: 44,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 0,
  },
});
