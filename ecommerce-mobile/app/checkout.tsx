import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { AlertTriangle, MapPin, ShieldCheck, Ticket, Truck } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ApiClientError, apiFetch, generateUuidV4 } from '@/lib/api-client';
import type {
  AvailableVouchersResponse,
  CarrierCode,
  CheckoutPreviewResponse,
  CheckoutSelectedItem,
  CreateOrderResponse,
  Ex01OutOfStockDetails,
  Ex05PriceChangedDetails,
  PaymentMethod,
  SavedAddress,
  VoucherItem,
} from '@/lib/api-types';
import { CARRIER_OPTIONS, PAYMENT_METHOD_LABELS } from '@/lib/constants';
import { formatDate, formatVariantAttributes, formatVnd } from '@/lib/format';
import { useAppTheme } from '@/lib/useTheme';
import { useAuthStore } from '@/stores/auth.store';

function voucherReasonText(v: VoucherItem): string {
  if (v.is_eligible) return `Đơn tối thiểu ${formatVnd(v.min_order_value)}`;
  if (v.ineligible_reason === 'MIN_ORDER_NOT_MET') {
    return `Thiếu ${formatVnd(v.shortfall_amount)}`;
  }
  if (v.ineligible_reason === 'QUOTA_EXCEEDED') return 'Đã hết lượt';
  if (v.ineligible_reason === 'USER_LIMIT_REACHED') return 'Bạn đã dùng hết';
  return 'Không áp dụng';
}

export default function CheckoutScreen() {
  const { itemsJson } = useLocalSearchParams<{ itemsJson?: string }>();
  const theme = useAppTheme();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const queryClient = useQueryClient();

  // Ensure full AuthUser (including saved_addresses) is loaded from /auth/me
  useEffect(() => {
    if (!user || !Array.isArray(user.saved_addresses) || user.saved_addresses.length === 0) {
      apiFetch<import('@/lib/api-types').AuthUser>('/auth/me')
        .then((res) => setUser(res.data))
        .catch(() => {});
    }
  }, []);

  const items: CheckoutSelectedItem[] = useMemo(() => {
    if (!itemsJson) return [];
    try {
      return JSON.parse(itemsJson) as CheckoutSelectedItem[];
    } catch {
      return [];
    }
  }, [itemsJson]);

  const addresses = user?.saved_addresses ?? [];
  const defaultIdx = Math.max(
    0,
    addresses.findIndex((a) => a.is_default)
  );
  const [selectedAddrIdx, setSelectedAddrIdx] = useState(defaultIdx);
  const [carrier, setCarrier] = useState<CarrierCode>('GHN');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    user?.is_cod_blocked ? 'VNPAY' : 'COD'
  );
  const [orderVoucher, setOrderVoucher] = useState<string>('');
  const [shippingVoucher, setShippingVoucher] = useState<string>('');
  const [manualVoucherInput, setManualVoucherInput] = useState<string>('');
  const [note, setNote] = useState('');
  const [preview, setPreview] = useState<CheckoutPreviewResponse | null>(null);
  const [pricingToken, setPricingToken] = useState<string | null>(null);
  const [expectedTotal, setExpectedTotal] = useState<number | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [ex05, setEx05] = useState<Ex05PriceChangedDetails | null>(null);
  const [ex01, setEx01] = useState<Ex01OutOfStockDetails | null>(null);
  const idempotencyKeyRef = useRef<string>(generateUuidV4());

  const selectedAddress: SavedAddress | undefined = addresses[selectedAddrIdx];

  // Validate checkout items on open
  useEffect(() => {
    if (items.length === 0) return;
    apiFetch('/checkout/validate', {
      method: 'POST',
      body: {
        items: items.map((i) => ({
          sku_id: i.sku_id,
          quantity: i.quantity,
          client_unit_price: i.sale_price,
        })),
      },
    }).catch((err) => {
      if (err instanceof ApiClientError) {
        if (err.code === 'ERR_OUT_OF_STOCK' && err.details) {
          setEx01(err.details as unknown as Ex01OutOfStockDetails);
        } else {
          Alert.alert('Kiểm tra tồn kho', err.message);
        }
      }
    });
  }, [items]);

  const merchandiseAmount = useMemo(
    () => items.reduce((sum, i) => sum + i.sale_price * i.quantity, 0),
    [items]
  );
  const skuIdsParam = useMemo(() => items.map((i) => i.sku_id).join(','), [items]);

  const {
    data: vouchers,
    isLoading: vouchersLoading,
    isError: vouchersError,
    refetch: refetchVouchers,
  } = useQuery({
    queryKey: ['vouchers-available', merchandiseAmount, skuIdsParam],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set('order_merchandise_amount', String(merchandiseAmount));
      if (skuIdsParam) params.set('sku_ids', skuIdsParam);
      return (await apiFetch<AvailableVouchersResponse>(`/vouchers/available?${params.toString()}`)).data;
    },
    enabled: items.length > 0,
  });

  // Preview pricing whenever inputs change
  useEffect(() => {
    if (items.length === 0 || !selectedAddress) return;
    let active = true;
    setPreviewLoading(true);
    apiFetch<CheckoutPreviewResponse>('/checkout/preview', {
      method: 'POST',
      body: {
        items: items.map((i) => ({ sku_id: i.sku_id, quantity: i.quantity })),
        shipping_address: selectedAddress,
        carrier_code: carrier,
        payment_method: paymentMethod,
        order_voucher_code: orderVoucher || undefined,
        shipping_voucher_code: shippingVoucher || undefined,
      },
    })
      .then((res) => {
        if (!active) return;
        setPreview(res.data);
        setPricingToken(res.data.pricing_token);
        setExpectedTotal(res.data.pricing.total_amount);
        if (
          paymentMethod === 'COD' &&
          !res.data.payment_method_status.cod_allowed
        ) {
          setPaymentMethod('VNPAY');
        }
      })
      .catch(() => {
        if (active) setPreview(null);
      })
      .finally(() => {
        if (active) setPreviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, [items, selectedAddress, carrier, paymentMethod, orderVoucher, shippingVoucher]);

  const placeOrder = async (overrideTotal?: number, overrideToken?: string) => {
    if (!selectedAddress) {
      Alert.alert('Thiếu địa chỉ', 'Vui lòng thêm địa chỉ giao hàng trong mục Cá nhân.');
      return;
    }
    const finalTotal = overrideTotal ?? expectedTotal ?? preview?.pricing.total_amount;
    const finalToken = overrideToken ?? pricingToken ?? preview?.pricing_token;
    if (finalTotal === undefined || finalTotal === null || !finalToken) {
      Alert.alert('Đang tính giá', 'Vui lòng đợi hệ thống tính tổng tiền đơn hàng.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<CreateOrderResponse>('/orders', {
        method: 'POST',
        idempotencyKey: idempotencyKeyRef.current,
        body: {
          items: items.map((i) => ({
            sku_id: i.sku_id,
            quantity: i.quantity,
            client_unit_price: i.sale_price,
          })),
          shipping_address: selectedAddress,
          carrier_code: carrier,
          payment_method: paymentMethod,
          order_voucher_code: orderVoucher || undefined,
          shipping_voucher_code: shippingVoucher || undefined,
          expected_total_amount: finalTotal,
          pricing_token: finalToken,
          note: note.trim() || undefined,
        },
      });
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      idempotencyKeyRef.current = generateUuidV4();

      const order = res.data;
      if (order.payment_method !== 'COD') {
        router.replace({
          pathname: `/payment/${order.order_code}`,
          params: order.payment_action
            ? { paymentActionJson: JSON.stringify(order.payment_action) }
            : {},
        });
      } else {
        router.replace(`/order/${order.order_code}`);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.code === 'ERR_PRICE_CHANGED' && err.details) {
          setEx05(err.details as unknown as Ex05PriceChangedDetails);
          return;
        }
        if (err.code === 'ERR_OUT_OF_STOCK' && err.details) {
          setEx01(err.details as unknown as Ex01OutOfStockDetails);
          return;
        }
        Alert.alert('Không thể đặt hàng', `${err.message} (${err.code})`);
      } else {
        Alert.alert('Không thể đặt hàng', 'Có lỗi kết nối tới máy chủ.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const pricing = preview?.pricing;
  const quote = preview?.shipping_quote;
  const codStatus = preview?.payment_method_status;
  const codBlocked =
    Boolean(user?.is_cod_blocked) || (codStatus ? !codStatus.cod_allowed : false);
  const codReasonLabel =
    codStatus?.cod_disabled_reason === 'COD_LIMIT_EXCEEDED'
      ? `Vượt hạn mức COD (${formatVnd(codStatus.max_cod_amount)})`
      : 'Tạm khóa COD (BR-09)';

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Address */}
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.sectionHeader}>
            <MapPin size={18} color={theme.colors.primary} />
            <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(15) }]}>
              Địa chỉ nhận hàng
            </Text>
          </View>
          {addresses.length === 0 ? (
            <Pressable
              onPress={() => router.push('/(tabs)/profile')}
              style={[styles.outlineBtn, { borderColor: theme.colors.primary }]}
            >
              <Text style={{ color: theme.colors.primary, fontWeight: '600' }}>
                + Thêm địa chỉ tại trang Cá nhân
              </Text>
            </Pressable>
          ) : (
            addresses.map((addr, idx) => {
              const active = idx === selectedAddrIdx;
              return (
                <Pressable
                  key={idx}
                  onPress={() => setSelectedAddrIdx(idx)}
                  style={[
                    styles.selectRow,
                    {
                      borderColor: active ? theme.colors.primary : theme.colors.border,
                      backgroundColor: active ? theme.colors.primarySoft : theme.colors.surfaceAlt,
                    },
                  ]}
                >
                  <Text style={{ color: theme.colors.text, fontWeight: '600', fontSize: theme.fs(13) }}>
                    {addr.label ? `[${addr.label}] ` : ''}
                    {addr.recipient_name} • {addr.phone}
                  </Text>
                  <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
                    {addr.street_address}
                  </Text>
                </Pressable>
              );
            })
          )}
        </View>

        {/* Items summary */}
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(15) }]}>
            Sản phẩm ({items.length})
          </Text>
          {items.map((item) => (
            <View key={item.sku_id} style={styles.itemRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.colors.text, fontWeight: '600', fontSize: theme.fs(13) }}>
                  {item.product_name}
                </Text>
                <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
                  {formatVariantAttributes(item.variant_attributes)} × {item.quantity}
                </Text>
              </View>
              <Text style={{ color: theme.colors.text, fontWeight: '700', fontSize: theme.fs(13) }}>
                {formatVnd(item.sale_price * item.quantity)}
              </Text>
            </View>
          ))}
        </View>

        {/* Carrier */}
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.sectionHeader}>
            <Truck size={18} color={theme.colors.primary} />
            <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(15) }]}>
              Đơn vị vận chuyển
            </Text>
          </View>
          <View style={styles.chipRow}>
            {CARRIER_OPTIONS.map((c) => {
              const active = carrier === c.code;
              return (
                <Pressable
                  key={c.code}
                  onPress={() => setCarrier(c.code)}
                  style={[
                    styles.chip,
                    {
                      borderColor: active ? theme.colors.primary : theme.colors.border,
                      backgroundColor: active ? theme.colors.primarySoft : theme.colors.surfaceAlt,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? theme.colors.primary : theme.colors.text,
                      fontWeight: '600',
                      fontSize: theme.fs(12),
                    }}
                  >
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {quote ? (
            <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
              {quote.service_name} • Dự kiến giao: {formatDate(quote.estimated_delivery_date)} •{' '}
              Cân nặng: {quote.total_weight_grams}g
            </Text>
          ) : null}
        </View>

        {/* Vouchers */}
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.sectionHeader}>
            <Ticket size={18} color={theme.colors.primary} />
            <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(15) }]}>
              Mã giảm giá đơn hàng
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <TextInput
              style={{
                flex: 1,
                height: 40,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 0,
                backgroundColor: theme.colors.inputBg,
                color: theme.colors.text,
                fontSize: theme.fs(13),
              }}
              placeholder="Nhập mã giảm giá..."
              placeholderTextColor={theme.colors.textMuted}
              autoCapitalize="characters"
              value={manualVoucherInput}
              onChangeText={setManualVoucherInput}
              returnKeyType="done"
            />
            <Pressable
              onPress={() => {
                const code = manualVoucherInput.trim().toUpperCase();
                if (!code) return;
                setOrderVoucher(code);
              }}
              style={({ pressed }) => ({
                height: 40,
                paddingHorizontal: 16,
                borderRadius: 10,
                backgroundColor: theme.colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: theme.fs(13) }}>
                Áp dụng
              </Text>
            </Pressable>
          </View>
          {orderVoucher ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: theme.colors.success, fontSize: theme.fs(12), fontWeight: '600' }}>
                Đang áp dụng mã: {orderVoucher}
              </Text>
              <Pressable
                onPress={() => {
                  setOrderVoucher('');
                  setManualVoucherInput('');
                }}
                hitSlop={8}
              >
                <Text style={{ color: theme.colors.danger, fontSize: theme.fs(12), fontWeight: '600' }}>
                  Bỏ mã
                </Text>
              </Pressable>
            </View>
          ) : null}
          {vouchersLoading ? (
            <ActivityIndicator size="small" color={theme.colors.primary} style={{ alignSelf: 'flex-start', marginVertical: 4 }} />
          ) : vouchersError ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ color: theme.colors.danger, fontSize: theme.fs(12), flex: 1 }}>
                Không thể tải mã giảm giá.
              </Text>
              <Pressable onPress={() => refetchVouchers()} hitSlop={8}>
                <Text style={{ color: theme.colors.primary, fontWeight: '600', fontSize: theme.fs(12) }}>
                  Thử lại
                </Text>
              </Pressable>
            </View>
          ) : (vouchers?.order_vouchers ?? []).length === 0 ? (
            <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
              Hiện chưa có mã giảm giá đơn hàng khả dụng.
            </Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {(vouchers?.order_vouchers ?? []).map((v) => {
                const active = orderVoucher === v.code;
                return (
                  <Pressable
                    key={v.code}
                    disabled={!v.is_eligible}
                    onPress={() => setOrderVoucher(active ? '' : v.code)}
                    style={[
                      styles.voucherChip,
                      {
                        borderColor: active ? theme.colors.primary : theme.colors.border,
                        backgroundColor: active ? theme.colors.primarySoft : theme.colors.surfaceAlt,
                        opacity: v.is_eligible ? 1 : 0.5,
                      },
                    ]}
                  >
                    <Text style={{ color: theme.colors.text, fontWeight: '700', fontSize: theme.fs(12) }}>
                      {v.code}
                    </Text>
                    <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(10) }}>
                      {voucherReasonText(v)}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          <Text style={[styles.subTitle, { color: theme.colors.textSecondary, fontSize: theme.fs(13) }]}>
            Mã giảm phí vận chuyển
          </Text>
          {vouchersLoading ? (
            <ActivityIndicator size="small" color={theme.colors.primary} style={{ alignSelf: 'flex-start', marginVertical: 4 }} />
          ) : vouchersError ? (
            <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
              Vui lòng thử tải lại ở trên.
            </Text>
          ) : (vouchers?.shipping_vouchers ?? []).length === 0 ? (
            <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
              Hiện chưa có mã giảm phí vận chuyển khả dụng.
            </Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {(vouchers?.shipping_vouchers ?? []).map((v) => {
                const active = shippingVoucher === v.code;
                return (
                  <Pressable
                    key={v.code}
                    disabled={!v.is_eligible}
                    onPress={() => setShippingVoucher(active ? '' : v.code)}
                    style={[
                      styles.voucherChip,
                      {
                        borderColor: active ? theme.colors.primary : theme.colors.border,
                        backgroundColor: active ? theme.colors.primarySoft : theme.colors.surfaceAlt,
                        opacity: v.is_eligible ? 1 : 0.5,
                      },
                    ]}
                  >
                    <Text style={{ color: theme.colors.text, fontWeight: '700', fontSize: theme.fs(12) }}>
                      {v.code}
                    </Text>
                    <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(10) }}>
                      {voucherReasonText(v)}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* Payment Method */}
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(15) }]}>
            Phương thức thanh toán
          </Text>
          {(['VNPAY', 'COD'] as PaymentMethod[]).map((m) => {
            const blocked = m === 'COD' && codBlocked;
            const active = paymentMethod === m;
            return (
              <Pressable
                key={m}
                disabled={blocked}
                onPress={() => setPaymentMethod(m)}
                style={[
                  styles.selectRow,
                  {
                    borderColor: active ? theme.colors.primary : theme.colors.border,
                    backgroundColor: active ? theme.colors.primarySoft : theme.colors.surfaceAlt,
                    opacity: blocked ? 0.5 : 1,
                  },
                ]}
              >
                <Text style={{ color: theme.colors.text, fontWeight: '600', fontSize: theme.fs(13) }}>
                  {PAYMENT_METHOD_LABELS[m]}
                </Text>
                {blocked ? (
                  <View style={styles.blockedRow}>
                    <AlertTriangle size={12} color={theme.colors.danger} />
                    <Text style={{ color: theme.colors.danger, fontSize: theme.fs(11) }}>
                      {codReasonLabel}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {/* Note */}
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(14) }]}>
            Ghi chú cho người bán
          </Text>
          <TextInput
            style={[
              styles.input,
              {
                borderColor: theme.colors.border,
                color: theme.colors.text,
                backgroundColor: theme.colors.inputBg,
              },
            ]}
            placeholder="Ví dụ: Giao giờ hành chính..."
            placeholderTextColor={theme.colors.textMuted}
            value={note}
            onChangeText={setNote}
          />
        </View>

        {/* Pricing summary */}
        <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <View style={styles.summaryRow}>
            <Text style={{ color: theme.colors.textMuted }}>Tạm tính hàng hóa</Text>
            <Text style={{ color: theme.colors.text }}>{formatVnd(pricing?.subtotal)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={{ color: theme.colors.textMuted }}>Giảm giá sản phẩm</Text>
            <Text style={{ color: theme.colors.success }}>
              -{formatVnd(pricing?.product_discount_amount)}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={{ color: theme.colors.textMuted }}>Voucher đơn hàng</Text>
            <Text style={{ color: theme.colors.success }}>
              -{formatVnd(pricing?.order_voucher_discount)}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={{ color: theme.colors.textMuted }}>Phí vận chuyển</Text>
            <Text style={{ color: theme.colors.text }}>{formatVnd(pricing?.shipping_fee)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={{ color: theme.colors.textMuted }}>Voucher vận chuyển</Text>
            <Text style={{ color: theme.colors.success }}>
              -{formatVnd(pricing?.shipping_voucher_discount)}
            </Text>
          </View>
          <View style={[styles.summaryRow, styles.totalRow, { borderTopColor: theme.colors.border }]}>
            <Text style={{ color: theme.colors.text, fontWeight: '700', fontSize: theme.fs(15) }}>
              Tổng thanh toán
            </Text>
            {previewLoading ? (
              <ActivityIndicator size="small" color={theme.colors.primary} />
            ) : (
              <Text style={{ color: theme.colors.primary, fontWeight: '800', fontSize: theme.fs(18) }}>
                {formatVnd(pricing?.total_amount)}
              </Text>
            )}
          </View>

          <View style={styles.idemRow}>
            <ShieldCheck size={13} color={theme.colors.textMuted} />
            <Text
              style={{ color: theme.colors.textMuted, fontSize: theme.fs(10), flex: 1 }}
              numberOfLines={1}
            >
              Idempotency-Key phiên: {idempotencyKeyRef.current}
            </Text>
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border },
        ]}
      >
        <Pressable
          disabled={submitting || previewLoading || !preview || !selectedAddress}
          onPress={() => placeOrder()}
          style={[
            styles.submitBtn,
            {
              backgroundColor:
                submitting || !preview || !selectedAddress
                  ? theme.colors.border
                  : theme.colors.primary,
            },
          ]}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: theme.fs(15) }}>
              Đặt hàng • {formatVnd(pricing?.total_amount)}
            </Text>
          )}
        </Pressable>
      </View>

      {/* EX-05 Price Changed Modal */}
      <Modal visible={Boolean(ex05)} transparent animationType="fade" onRequestClose={() => setEx05(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.colors.surface }]}>
            <Text style={{ color: theme.colors.warning, fontWeight: '800', fontSize: theme.fs(16) }}>
              Giá đơn hàng vừa thay đổi (EX-05)
            </Text>
            {(ex05?.price_diffs ?? []).map((d) => (
              <Text key={d.sku_id} style={{ color: theme.colors.text, fontSize: theme.fs(12) }}>
                • {d.product_name}: {formatVnd(d.old_price)} → {formatVnd(d.new_price)}
              </Text>
            ))}
            <Text style={{ color: theme.colors.textSecondary, fontSize: theme.fs(13) }}>
              Tổng cũ: {formatVnd(ex05?.client_expected_total)} → Tổng mới:{' '}
              <Text style={{ color: theme.colors.primary, fontWeight: '800' }}>
                {formatVnd(ex05?.recalculated_total)}
              </Text>
            </Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable
                onPress={() => setEx05(null)}
                style={[styles.outlineBtn, { flex: 1, borderColor: theme.colors.border }]}
              >
                <Text style={{ color: theme.colors.text }}>Đóng</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (!ex05) return;
                  setExpectedTotal(ex05.recalculated_total);
                  setPricingToken(ex05.new_pricing_token);
                  const newT = ex05.recalculated_total;
                  const newTok = ex05.new_pricing_token;
                  setEx05(null);
                  placeOrder(newT, newTok);
                }}
                style={[styles.submitBtn, { flex: 1, backgroundColor: theme.colors.primary, paddingVertical: 10 }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Đồng ý giá mới</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* EX-01 Out of Stock Modal */}
      <Modal visible={Boolean(ex01)} transparent animationType="fade" onRequestClose={() => setEx01(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.colors.surface }]}>
            <Text style={{ color: theme.colors.danger, fontWeight: '800', fontSize: theme.fs(16) }}>
              Một số sản phẩm không đủ tồn kho (EX-01)
            </Text>
            {(ex01?.items ?? []).map((it) => (
              <Text key={it.sku_id} style={{ color: theme.colors.text, fontSize: theme.fs(12) }}>
                • {it.product_name ?? `SKU #${it.sku_id}`}: yêu cầu {it.requested_qty}, còn{' '}
                {it.available_qty}
              </Text>
            ))}
            <Pressable
              onPress={() => {
                setEx01(null);
                router.replace('/(tabs)/cart');
              }}
              style={[styles.submitBtn, { backgroundColor: theme.colors.primary, paddingVertical: 10 }]}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Quay lại giỏ hàng</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 16, paddingVertical: 8, gap: 4, paddingBottom: 24 },
  card: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(128,128,128,0.2)',
    gap: 10,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitle: { fontWeight: '700' },
  subTitle: { fontWeight: '600', marginTop: 4 },
  outlineBtn: {
    height: 44,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectRow: {
    borderRadius: 10,
    padding: 12,
    gap: 2,
  },
  blockedRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  voucherChip: {
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  totalRow: { borderTopWidth: 1, paddingTop: 10, marginTop: 4 },
  idemRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  footer: { padding: 12, borderTopWidth: 1 },
  submitBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 16,
    padding: 18,
    gap: 10,
  },
});
