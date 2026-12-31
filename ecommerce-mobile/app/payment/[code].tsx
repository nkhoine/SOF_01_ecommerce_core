import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { router, useLocalSearchParams } from 'expo-router';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FlaskConical,
  XCircle,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ApiClientError, apiFetch } from '@/lib/api-client';
import type { PaymentAction, PaymentStatusResponse } from '@/lib/api-types';
import { formatCountdown, formatVnd } from '@/lib/format';
import { useAppTheme } from '@/lib/useTheme';

export default function PaymentScreen() {
  const { code, paymentActionJson } = useLocalSearchParams<{
    code: string;
    paymentActionJson?: string;
  }>();
  const theme = useAppTheme();

  const paymentAction: PaymentAction | null = useMemo(() => {
    if (!paymentActionJson) return null;
    try {
      return JSON.parse(paymentActionJson) as PaymentAction;
    } catch {
      return null;
    }
  }, [paymentActionJson]);

  const [data, setData] = useState<PaymentStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [savingQr, setSavingQr] = useState(false);
  const [simulating, setSimulating] = useState(false);

  // Poll payment-status using next_poll_after_ms (default 4000ms)
  useEffect(() => {
    if (!code) return;
    let active = true;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      try {
        const res = await apiFetch<PaymentStatusResponse>(`/orders/${code}/payment-status`);
        if (!active) return;
        setData(res.data);
        setLoading(false);
        if (res.data.payment_status === 'PAID' || res.data.order_status === 'CANCELLED') {
          return;
        }
        const delay = res.data.next_poll_after_ms ?? 4000;
        timeoutId = setTimeout(poll, delay);
      } catch {
        if (!active) return;
        setLoading(false);
        timeoutId = setTimeout(poll, 4000);
      }
    };

    poll();

    return () => {
      active = false;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [code]);

  // Countdown timer
  useEffect(() => {
    const expiresAt = data?.payment_expires_at;
    if (!expiresAt) return;
    const target = new Date(expiresAt).getTime();
    const tick = () => setRemainingMs(Math.max(0, target - Date.now()));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [data?.payment_expires_at]);

  const handleCopy = async (label: string, value?: string | null) => {
    if (!value) return;
    await Clipboard.setStringAsync(value);
    Alert.alert('Đã sao chép', `Đã copy ${label}: ${value}`);
  };

  const handleSaveQr = async () => {
    const qrUrl = paymentAction?.payment_url;
    if (!qrUrl) return;
    setSavingQr(true);
    try {
      const fileUri = `${FileSystem.cacheDirectory}vietqr-${code}.png`;
      const download = await FileSystem.downloadAsync(qrUrl, fileUri);
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status === 'granted') {
        await MediaLibrary.saveToLibraryAsync(download.uri);
        Alert.alert('Đã lưu ảnh QR', 'Mã VietQR đã được lưu vào thư viện ảnh.');
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(download.uri);
      } else {
        Alert.alert('Không có quyền', 'Vui lòng cấp quyền lưu ảnh trong cài đặt.');
      }
    } catch {
      Alert.alert('Lỗi', 'Không thể lưu ảnh mã QR.');
    } finally {
      setSavingQr(false);
    }
  };

  const handleMockPay = async () => {
    if (!paymentAction?.merchant_txn_ref) return;
    setSimulating(true);
    try {
      await apiFetch(`/dev/mock-gateway/pay/${paymentAction.merchant_txn_ref}`, {
        method: 'POST',
        body: { outcome: 'SUCCESS' },
      });
      const res = await apiFetch<PaymentStatusResponse>(`/orders/${code}/payment-status`);
      setData(res.data);
    } catch (err) {
      Alert.alert('Lỗi mô phỏng', err instanceof ApiClientError ? err.message : 'Thất bại.');
    } finally {
      setSimulating(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  const isPaid = data?.payment_status === 'PAID';
  const isCancelled = data?.order_status === 'CANCELLED';
  const qrInfo = paymentAction?.qr_info;
  const isVietQr = paymentAction?.type === 'VIETQR';
  const amount = data?.amount ?? qrInfo?.amount ?? 0;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={styles.container}
    >
      {data?.has_payment_conflict ? (
        <View style={[styles.card, { backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.danger }]}>
          <View style={styles.rowCenter}>
            <AlertTriangle size={18} color={theme.colors.danger} />
            <Text style={{ color: theme.colors.danger, fontWeight: '700', flex: 1 }}>
              Phát hiện xung đột thanh toán (EX-04)
            </Text>
          </View>
          <Text style={{ color: theme.colors.danger, fontSize: theme.fs(12) }}>
            {data.reconciliation_note || 'Thanh toán đến trễ sau khi đơn hết hạn. Hệ thống đang xử lý hoàn tiền.'}
          </Text>
        </View>
      ) : null}

      {isPaid ? (
        <View style={[styles.card, styles.centerBox, { backgroundColor: theme.colors.surface, borderColor: theme.colors.success }]}>
          <CheckCircle2 size={54} color={theme.colors.success} />
          <Text style={[styles.statusTitle, { color: theme.colors.success, fontSize: theme.fs(18) }]}>
            Thanh toán thành công!
          </Text>
          <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(13) }}>
            Đơn hàng #{code} đã được xác nhận thanh toán.
          </Text>
          <Pressable
            onPress={() => router.replace(`/order/${code}`)}
            style={[styles.primaryBtn, { backgroundColor: theme.colors.primary, width: '100%' }]}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Xem chi tiết đơn hàng</Text>
          </Pressable>
        </View>
      ) : isCancelled ? (
        <View style={[styles.card, styles.centerBox, { backgroundColor: theme.colors.surface, borderColor: theme.colors.danger }]}>
          <XCircle size={54} color={theme.colors.danger} />
          <Text style={[styles.statusTitle, { color: theme.colors.danger, fontSize: theme.fs(18) }]}>
            Đơn hàng đã bị hủy
          </Text>
          <Pressable
            onPress={() => router.replace('/(tabs)/orders')}
            style={[styles.primaryBtn, { backgroundColor: theme.colors.primary, width: '100%' }]}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Về danh sách đơn hàng</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <View style={styles.countdownRow}>
              <Clock size={16} color={theme.colors.warning} />
              <Text style={{ color: theme.colors.warning, fontWeight: '700', fontSize: theme.fs(13) }}>
                Thời gian giữ chỗ còn lại: {formatCountdown(remainingMs)}
              </Text>
            </View>
            {data?.reconciliation_note ? (
              <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12), textAlign: 'center' }}>
                {data.reconciliation_note}
              </Text>
            ) : null}

            {isVietQr && paymentAction?.payment_url ? (
              <View style={styles.qrBox}>
                <Image
                  source={{ uri: paymentAction.payment_url }}
                  style={styles.qrImage}
                  resizeMode="contain"
                />
              </View>
            ) : paymentAction?.payment_url ? (
              <Pressable
                onPress={() => Linking.openURL(paymentAction.payment_url)}
                style={[styles.primaryBtn, { backgroundColor: theme.colors.primary }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Mở cổng thanh toán</Text>
              </Pressable>
            ) : (
              <View style={[styles.qrPlaceholder, { backgroundColor: theme.colors.surfaceAlt }]}>
                <Text style={{ color: theme.colors.textMuted, textAlign: 'center' }}>
                  Không tìm thấy phiên QR hiện tại. Bạn có thể bấm "Thanh toán lại" ở chi tiết đơn hàng.
                </Text>
              </View>
            )}

            {isVietQr && paymentAction?.payment_url ? (
              <Pressable
                onPress={handleSaveQr}
                disabled={savingQr}
                style={[styles.outlineBtn, { borderColor: theme.colors.primary }]}
              >
                <Download size={16} color={theme.colors.primary} />
                <Text style={{ color: theme.colors.primary, fontWeight: '700' }}>
                  {savingQr ? 'Đang lưu...' : 'Lưu ảnh QR vào thư viện'}
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <Text style={{ color: theme.colors.text, fontWeight: '700', fontSize: theme.fs(15) }}>
              Thông tin chuyển khoản
            </Text>
            <View style={styles.infoRow}>
              <Text style={{ color: theme.colors.textMuted }}>Số tiền</Text>
              <Text style={{ color: theme.colors.primary, fontWeight: '800', fontSize: theme.fs(16) }}>
                {formatVnd(amount)}
              </Text>
            </View>
            {qrInfo ? (
              <>
                <View style={styles.infoRow}>
                  <Text style={{ color: theme.colors.textMuted }}>Ngân hàng</Text>
                  <Text style={{ color: theme.colors.text, fontWeight: '600' }}>
                    {qrInfo.bank_code || '—'}
                  </Text>
                </View>
                <View style={styles.infoRow}>
                  <Text style={{ color: theme.colors.textMuted }}>Chủ tài khoản</Text>
                  <Text style={{ color: theme.colors.text, fontWeight: '600' }}>
                    {qrInfo.account_name || '—'}
                  </Text>
                </View>
                <Pressable
                  onPress={() => handleCopy('số tài khoản', qrInfo.account_number)}
                  style={styles.infoRow}
                >
                  <Text style={{ color: theme.colors.textMuted }}>Số tài khoản</Text>
                  <View style={styles.copyVal}>
                    <Text style={{ color: theme.colors.text, fontWeight: '700' }}>
                      {qrInfo.account_number || '—'}
                    </Text>
                    <Copy size={14} color={theme.colors.primary} />
                  </View>
                </Pressable>
                <Pressable
                  onPress={() => handleCopy('nội dung chuyển khoản', qrInfo.content)}
                  style={styles.infoRow}
                >
                  <Text style={{ color: theme.colors.textMuted }}>Nội dung CK</Text>
                  <View style={styles.copyVal}>
                    <Text style={{ color: theme.colors.primary, fontWeight: '700' }}>
                      {qrInfo.content || code}
                    </Text>
                    <Copy size={14} color={theme.colors.primary} />
                  </View>
                </Pressable>
              </>
            ) : (
              <Pressable onPress={() => handleCopy('mã đơn hàng', code)} style={styles.infoRow}>
                <Text style={{ color: theme.colors.textMuted }}>Nội dung CK</Text>
                <View style={styles.copyVal}>
                  <Text style={{ color: theme.colors.primary, fontWeight: '700' }}>{code}</Text>
                  <Copy size={14} color={theme.colors.primary} />
                </View>
              </Pressable>
            )}
          </View>

          {__DEV__ && paymentAction?.merchant_txn_ref ? (
            <Pressable
              onPress={handleMockPay}
              disabled={simulating}
              style={[
                styles.outlineBtn,
                { borderColor: theme.colors.warning, backgroundColor: theme.colors.warningSoft },
              ]}
            >
              <FlaskConical size={16} color={theme.colors.warning} />
              <Text style={{ color: theme.colors.warning, fontWeight: '700' }}>
                {simulating ? 'Đang mô phỏng...' : 'Mô phỏng thanh toán thành công (__DEV__)'}
              </Text>
            </Pressable>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { paddingHorizontal: 16, paddingVertical: 14, gap: 14, paddingBottom: 32 },
  card: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(128,128,128,0.2)',
    gap: 12,
  },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  centerBox: { alignItems: 'center', paddingVertical: 28 },
  statusTitle: { fontWeight: '700' },
  countdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  qrBox: {
    alignItems: 'center',
    alignSelf: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  qrImage: { width: 230, height: 230, borderRadius: 8 },
  qrPlaceholder: {
    padding: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtn: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
  },
  primaryBtn: {
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  copyVal: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
