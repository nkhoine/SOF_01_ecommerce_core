import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { AlertTriangle, Package } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBadge } from '@/components/StatusBadge';
import { ApiClientError, apiFetch, resolveAssetUrl } from '@/lib/api-client';
import type { OrderDetail, RetryPaymentResponse } from '@/lib/api-types';
import {
  CANCEL_REASON_OPTIONS,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
} from '@/lib/constants';
import { formatDateTime, formatVariantAttributes, formatVnd } from '@/lib/format';
import { useAppTheme } from '@/lib/useTheme';

export default function OrderDetailScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const [cancelModal, setCancelModal] = useState(false);
  const [reasonCode, setReasonCode] = useState(CANCEL_REASON_OPTIONS[0].code);
  const [reasonDetail, setReasonDetail] = useState('');

  const { data: order, isLoading } = useQuery({
    queryKey: ['order', code],
    queryFn: async () => (await apiFetch<OrderDetail>(`/orders/${code}`)).data,
    enabled: Boolean(code),
  });

  const cancelMutation = useMutation({
    mutationFn: async () =>
      apiFetch(`/orders/${code}/cancel`, {
        method: 'POST',
        body: {
          reason_code: reasonCode,
          reason_detail: reasonDetail.trim() || undefined,
        },
      }),
    onSuccess: () => {
      setCancelModal(false);
      queryClient.invalidateQueries({ queryKey: ['order', code] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      Alert.alert('Đã gửi yêu cầu', `Đã xử lý hủy cho đơn hàng #${code}.`);
    },
    onError: (err) => {
      Alert.alert('Không thể hủy', err instanceof ApiClientError ? err.message : 'Có lỗi xảy ra.');
    },
  });

  const confirmMutation = useMutation({
    mutationFn: async () => apiFetch(`/orders/${code}/confirm-received`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['order', code] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      Alert.alert('Hoàn tất', 'Cảm ơn bạn đã xác nhận nhận hàng!');
    },
    onError: (err) => {
      Alert.alert('Lỗi', err instanceof ApiClientError ? err.message : 'Có lỗi xảy ra.');
    },
  });

  const retryPaymentMutation = useMutation({
    mutationFn: async () =>
      apiFetch<RetryPaymentResponse>(`/orders/${code}/payments/retry`, {
        method: 'POST',
        body: { payment_method: 'VNPAY' },
      }),
    onSuccess: (res) => {
      router.push({
        pathname: `/payment/${code}`,
        params: { paymentActionJson: JSON.stringify(res.data.payment_action) },
      });
    },
    onError: (err) => {
      Alert.alert('Lỗi', err instanceof ApiClientError ? err.message : 'Không thể tạo lại thanh toán.');
    },
  });

  const handleReorder = async () => {
    if (!order) return;
    try {
      for (const it of order.items) {
        await apiFetch('/cart/items', {
          method: 'POST',
          body: { sku_id: it.sku_id, quantity: it.quantity },
        });
      }
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      router.push('/(tabs)/cart');
    } catch (err) {
      Alert.alert('Lỗi mua lại', err instanceof ApiClientError ? err.message : 'Thất bại.');
    }
  };

  if (isLoading || !order) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  const perms = order.permissions ?? {
    can_cancel_directly: false,
    can_request_cancel: false,
    can_retry_payment: false,
    can_confirm_received: false,
  };
  const addr = order.shipping_address_snapshot;
  const pricing = order.pricing ?? {
    subtotal: 0,
    product_discount_amount: 0,
    order_voucher_discount: 0,
    shipping_fee: 0,
    shipping_voucher_discount: 0,
    total_amount: 0,
  };
  const ship = order.shipping;
  const orderItems = order.items ?? [];
  const histories = order.histories ?? (order as unknown as { status_histories?: typeof order.histories }).status_histories ?? [];
  const transactions = order.transactions ?? (order as unknown as { payment_transactions?: typeof order.transactions }).payment_transactions ?? [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={styles.container}
    >
      <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <Text style={[styles.code, { color: theme.colors.text, fontSize: theme.fs(16) }]}>
          Đơn hàng #{order.order_code}
        </Text>
        <View style={styles.badgeRow}>
          <StatusBadge meta={ORDER_STATUS_META[order.order_status]} />
          <StatusBadge meta={PAYMENT_STATUS_META[order.payment_status]} />
        </View>
        {order.has_payment_conflict ? (
          <View style={[styles.alertBox, { backgroundColor: theme.colors.dangerSoft }]}>
            <AlertTriangle size={14} color={theme.colors.danger} />
            <Text style={{ color: theme.colors.danger, fontSize: theme.fs(12), flex: 1 }}>
              Phát hiện xung đột thanh toán (EX-04).
            </Text>
          </View>
        ) : null}
        {order.cancel_request_status && order.cancel_request_status !== 'NONE' ? (
          <Text style={{ color: theme.colors.warning, fontSize: theme.fs(12), fontWeight: '600' }}>
            Yêu cầu hủy: {order.cancel_request_status}
            {order.cancel_reason ? ` — ${order.cancel_reason}` : ''}
          </Text>
        ) : null}
        <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
          Thanh toán: {PAYMENT_METHOD_LABELS[order.payment_method] ?? order.payment_method}
        </Text>
      </View>

      {addr ? (
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(14) }]}>
            Địa chỉ nhận hàng
          </Text>
          <Text style={{ color: theme.colors.text, fontWeight: '600', fontSize: theme.fs(13) }}>
            {addr.recipient_name} • {addr.phone}
          </Text>
          <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
            {addr.full_address || addr.street_address}
          </Text>
          {addr.note ? (
            <Text style={{ color: theme.colors.textSecondary, fontSize: theme.fs(12) }}>
              Ghi chú: {addr.note}
            </Text>
          ) : null}
        </View>
      ) : null}

      {ship?.carrier_code || ship?.tracking_code ? (
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(14) }]}>
            Vận chuyển
          </Text>
          <Text style={{ color: theme.colors.text, fontSize: theme.fs(13) }}>
            Đơn vị: {ship.carrier_code ?? '—'} • Mã vận đơn: {ship.tracking_code ?? 'Chưa có'}
          </Text>
          <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
            Số lần giao: {ship.delivery_attempts}/{ship.max_delivery_attempts}
          </Text>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
        <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(14) }]}>
          Sản phẩm ({orderItems.length})
        </Text>
        {orderItems.map((item) => {
          const thumb = resolveAssetUrl(item.image_snapshot);
          return (
            <View key={item.item_id} style={styles.itemRow}>
              <View style={[styles.itemThumb, { backgroundColor: theme.colors.surfaceAlt }]}>
                {thumb ? (
                  <Image source={{ uri: thumb }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                ) : (
                  <Package size={18} color={theme.colors.textMuted} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.colors.text, fontWeight: '600', fontSize: theme.fs(13) }}>
                  {item.product_name_snapshot}
                </Text>
                <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
                  {formatVariantAttributes(item.variant_snapshot)} × {item.quantity}
                </Text>
                {item.original_price > item.unit_price ? (
                  <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(11), textDecorationLine: 'line-through' }}>
                    {formatVnd(item.original_price)}
                  </Text>
                ) : null}
              </View>
              <Text style={{ color: theme.colors.text, fontWeight: '700', fontSize: theme.fs(13) }}>
                {formatVnd(item.line_total)}
              </Text>
            </View>
          );
        })}

        <View style={[styles.pricingBox, { borderTopColor: theme.colors.border }]}>
          <View style={styles.sumRow}>
            <Text style={{ color: theme.colors.textMuted }}>Tạm tính</Text>
            <Text style={{ color: theme.colors.text }}>{formatVnd(pricing.subtotal)}</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={{ color: theme.colors.textMuted }}>Giảm giá SP</Text>
            <Text style={{ color: theme.colors.success }}>-{formatVnd(pricing.product_discount_amount)}</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={{ color: theme.colors.textMuted }}>Voucher đơn</Text>
            <Text style={{ color: theme.colors.success }}>-{formatVnd(pricing.order_voucher_discount)}</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={{ color: theme.colors.textMuted }}>Phí ship</Text>
            <Text style={{ color: theme.colors.text }}>{formatVnd(pricing.shipping_fee)}</Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={{ color: theme.colors.textMuted }}>Voucher ship</Text>
            <Text style={{ color: theme.colors.success }}>-{formatVnd(pricing.shipping_voucher_discount)}</Text>
          </View>
          <View style={[styles.sumRow, { marginTop: 4 }]}>
            <Text style={{ color: theme.colors.text, fontWeight: '700' }}>Tổng cộng</Text>
            <Text style={{ color: theme.colors.primary, fontWeight: '800', fontSize: theme.fs(17) }}>
              {formatVnd(pricing.total_amount)}
            </Text>
          </View>
        </View>
      </View>

      {/* Histories Timeline */}
      {histories.length > 0 ? (
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(14) }]}>
            Lịch sử trạng thái
          </Text>
          {histories.map((h, idx) => (
            <View key={idx} style={styles.timelineRow}>
              <View style={[styles.dot, { backgroundColor: theme.colors.primary }]} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.colors.text, fontWeight: '600', fontSize: theme.fs(12) }}>
                  {h.from_status ? `${h.from_status} → ` : ''}
                  {h.to_status}
                </Text>
                <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(11) }}>
                  {formatDateTime(h.created_at)} • {h.actor_type}
                  {h.reason ? ` • ${h.reason}` : ''}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {/* Transactions */}
      {transactions.length > 0 ? (
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(14) }]}>
            Lịch sử giao dịch
          </Text>
          {transactions.map((t) => (
            <View key={t.merchant_txn_ref} style={[styles.txnRow, { borderColor: theme.colors.border }]}>
              <Text style={{ color: theme.colors.text, fontWeight: '600', fontSize: theme.fs(12) }}>
                {t.provider} • {t.txn_type} • {t.status}
              </Text>
              <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(11) }}>
                {t.merchant_txn_ref} • {formatVnd(t.amount)} • {formatDateTime(t.created_at)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.actions}>
        {perms.can_retry_payment ? (
          <Pressable
            onPress={() => retryPaymentMutation.mutate()}
            disabled={retryPaymentMutation.isPending}
            style={[styles.primaryBtn, { backgroundColor: theme.colors.primary }]}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Thanh toán lại (VietQR)</Text>
          </Pressable>
        ) : null}
        {perms.can_confirm_received ? (
          <Pressable
            onPress={() => confirmMutation.mutate()}
            disabled={confirmMutation.isPending}
            style={[styles.primaryBtn, { backgroundColor: theme.colors.success }]}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Xác nhận đã nhận hàng</Text>
          </Pressable>
        ) : null}
        {perms.can_cancel_directly || perms.can_request_cancel ? (
          <Pressable
            onPress={() => setCancelModal(true)}
            style={[styles.outlineBtn, { borderColor: theme.colors.danger }]}
          >
            <Text style={{ color: theme.colors.danger, fontWeight: '700' }}>
              {perms.can_cancel_directly ? 'Hủy đơn hàng' : 'Gửi yêu cầu hủy đơn'}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={handleReorder}
          style={[styles.outlineBtn, { borderColor: theme.colors.primary }]}
        >
          <Text style={{ color: theme.colors.primary, fontWeight: '700' }}>Mua lại đơn này</Text>
        </Pressable>
      </View>

      {/* Cancel modal */}
      <Modal visible={cancelModal} transparent animationType="fade" onRequestClose={() => setCancelModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.colors.surface }]}>
            <Text style={{ color: theme.colors.text, fontWeight: '700', fontSize: theme.fs(16) }}>
              Chọn lý do hủy đơn
            </Text>
            {CANCEL_REASON_OPTIONS.map((opt) => {
              const active = reasonCode === opt.code;
              return (
                <Pressable
                  key={opt.code}
                  onPress={() => setReasonCode(opt.code)}
                  style={[
                    styles.reasonRow,
                    {
                      borderColor: active ? theme.colors.primary : theme.colors.border,
                      backgroundColor: active ? theme.colors.primarySoft : theme.colors.surfaceAlt,
                    },
                  ]}
                >
                  <Text style={{ color: theme.colors.text, fontSize: theme.fs(13) }}>{opt.label}</Text>
                </Pressable>
              );
            })}
            <TextInput
              style={[styles.input, { borderColor: theme.colors.border, color: theme.colors.text }]}
              placeholder="Ghi chú thêm (không bắt buộc)"
              placeholderTextColor={theme.colors.textMuted}
              value={reasonDetail}
              onChangeText={setReasonDetail}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={() => setCancelModal(false)}
                style={[styles.outlineBtn, { flex: 1, borderColor: theme.colors.border }]}
              >
                <Text style={{ color: theme.colors.text }}>Đóng</Text>
              </Pressable>
              <Pressable
                onPress={() => cancelMutation.mutate()}
                disabled={cancelMutation.isPending}
                style={[styles.primaryBtn, { flex: 1, backgroundColor: theme.colors.danger }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Xác nhận</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { paddingHorizontal: 16, paddingVertical: 12, gap: 4, paddingBottom: 32 },
  card: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(128,128,128,0.2)',
    gap: 8,
  },
  code: { fontWeight: '700', letterSpacing: -0.2 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 10,
    borderRadius: 8,
  },
  sectionTitle: { fontWeight: '700' },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  itemThumb: {
    width: 60,
    height: 60,
    borderRadius: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pricingBox: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 6 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between' },
  timelineRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  dot: { width: 8, height: 8, borderRadius: 999, marginTop: 5 },
  txnRow: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8, gap: 2 },
  actions: { gap: 10, marginTop: 12 },
  primaryBtn: { height: 46, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  outlineBtn: {
    height: 46,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { borderRadius: 16, padding: 18, gap: 10 },
  reasonRow: { borderRadius: 10, padding: 11 },
  input: { height: 42, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 0 },
});
