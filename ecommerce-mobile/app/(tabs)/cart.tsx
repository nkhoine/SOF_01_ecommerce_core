import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import {
  AlertTriangle,
  CheckSquare,
  Minus,
  Plus,
  ShoppingCart,
  Square,
  Trash2,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { EmptyState } from '@/components/EmptyState';
import { ApiClientError, apiFetch, resolveAssetUrl } from '@/lib/api-client';
import type { CartItem, CartResponse } from '@/lib/api-types';
import { formatVariantAttributes, formatVnd } from '@/lib/format';
import { useAppTheme } from '@/lib/useTheme';
import { useAuthStore } from '@/stores/auth.store';

export default function CartScreen() {
  const theme = useAppTheme();
  const token = useAuthStore((s) => s.token);
  const queryClient = useQueryClient();
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['cart'],
    queryFn: async () => (await apiFetch<CartResponse>('/cart')).data,
    enabled: Boolean(token),
  });

  const items = data?.items ?? [];
  const validItems = items.filter((i) => i.is_purchasable && !i.warning_code);

  // Sync default selection to all valid items whenever cart loads
  useEffect(() => {
    setSelectedIds((prev) => {
      const validIds = validItems.map((i) => i.cart_item_id);
      if (prev.length === 0) return validIds;
      return prev.filter((id) => validIds.includes(id));
    });
  }, [data?.items]);

  const updateQtyMutation = useMutation({
    mutationFn: async ({ cartItemId, quantity }: { cartItemId: number; quantity: number }) =>
      apiFetch(`/cart/items/${cartItemId}`, {
        method: 'PATCH',
        body: { quantity },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart'] }),
    onError: (err) => {
      Alert.alert(
        'Không thể cập nhật',
        err instanceof ApiClientError ? err.message : 'Có lỗi xảy ra.'
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (cartItemId: number) =>
      apiFetch(`/cart/items/${cartItemId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart'] }),
  });

  if (!token) {
    return (
      <EmptyState
        icon={<ShoppingCart size={28} color={theme.colors.textMuted} />}
        title="Đăng nhập để xem giỏ hàng"
        description="Lưu sản phẩm yêu thích và đồng bộ giỏ hàng giữa Web và Mobile."
        actionLabel="Đăng nhập"
        onAction={() => router.push('/(auth)/login')}
      />
    );
  }

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  const chosenItems = validItems.filter((i) => selectedIds.includes(i.cart_item_id));
  const chosenSubtotal = chosenItems.reduce((sum, i) => sum + i.line_total, 0);
  const allSelected = validItems.length > 0 && chosenItems.length === validItems.length;
  const hasWarnings = items.some((i) => !i.is_purchasable || i.warning_code);

  const toggleItem = (item: CartItem) => {
    if (!item.is_purchasable || item.warning_code) return;
    setSelectedIds((prev) =>
      prev.includes(item.cart_item_id)
        ? prev.filter((id) => id !== item.cart_item_id)
        : [...prev, item.cart_item_id]
    );
  };

  const toggleAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(validItems.map((i) => i.cart_item_id));
    }
  };

  const renderItem = ({ item }: { item: CartItem }) => {
    const imgUrl = resolveAssetUrl(item.thumbnail_url);
    const variantText = formatVariantAttributes(item.variant_attributes);
    const hasWarning = !item.is_purchasable || Boolean(item.warning_code);
    const checked = !hasWarning && selectedIds.includes(item.cart_item_id);

    return (
      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.colors.card,
            borderColor: hasWarning ? theme.colors.warning : theme.colors.border,
          },
        ]}
      >
        <View style={styles.row}>
          <Pressable
            onPress={() => toggleItem(item)}
            disabled={hasWarning}
            style={{ justifyContent: 'center', opacity: hasWarning ? 0.35 : 1 }}
            hitSlop={8}
          >
            {checked ? (
              <CheckSquare size={22} color={theme.colors.primary} />
            ) : (
              <Square size={22} color={theme.colors.textMuted} />
            )}
          </Pressable>

          <Pressable
            onPress={() => router.push(`/product/${item.product_id}`)}
            style={[styles.thumb, { backgroundColor: theme.colors.surfaceAlt }]}
          >
            {imgUrl ? (
              <Image source={{ uri: imgUrl }} style={styles.thumbImg} resizeMode="cover" />
            ) : null}
          </Pressable>

          <View style={styles.info}>
            <Pressable onPress={() => router.push(`/product/${item.product_id}`)}>
              <Text
                style={[styles.name, { color: theme.colors.text, fontSize: theme.fs(14) }]}
                numberOfLines={2}
              >
                {item.product_name}
              </Text>
            </Pressable>
            <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(11) }}>
              SKU: {item.sku_code}
              {variantText ? ` • ${variantText}` : ''}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[styles.price, { color: theme.colors.primary, fontSize: theme.fs(14) }]}>
                {formatVnd(item.sale_price)}
              </Text>
              {item.base_price > item.sale_price ? (
                <Text
                  style={{
                    color: theme.colors.textMuted,
                    fontSize: theme.fs(11),
                    textDecorationLine: 'line-through',
                  }}
                >
                  {formatVnd(item.base_price)}
                </Text>
              ) : null}
            </View>

            <View style={styles.actionsRow}>
              <View style={styles.qtyBox}>
                <Pressable
                  onPress={() => {
                    if (item.quantity > 1) {
                      updateQtyMutation.mutate({
                        cartItemId: item.cart_item_id,
                        quantity: item.quantity - 1,
                      });
                    }
                  }}
                  style={[styles.qtyBtn, { borderColor: theme.colors.border }]}
                >
                  <Minus size={14} color={theme.colors.text} />
                </Pressable>
                <Text style={[styles.qtyText, { color: theme.colors.text, fontSize: theme.fs(13) }]}>
                  {item.quantity}
                </Text>
                <Pressable
                  onPress={() =>
                    updateQtyMutation.mutate({
                      cartItemId: item.cart_item_id,
                      quantity: item.quantity + 1,
                    })
                  }
                  disabled={item.quantity >= item.available_stock}
                  style={[styles.qtyBtn, { borderColor: theme.colors.border }]}
                >
                  <Plus size={14} color={theme.colors.text} />
                </Pressable>
              </View>
              <Pressable
                onPress={() =>
                  Alert.alert('Xóa sản phẩm', 'Xóa mục này khỏi giỏ hàng?', [
                    { text: 'Hủy', style: 'cancel' },
                    {
                      text: 'Xóa',
                      style: 'destructive',
                      onPress: () => deleteMutation.mutate(item.cart_item_id),
                    },
                  ])
                }
              >
                <Trash2 size={18} color={theme.colors.danger} />
              </Pressable>
            </View>
          </View>
        </View>

        {hasWarning ? (
          <View style={[styles.warningBox, { backgroundColor: theme.colors.warningSoft }]}>
            <AlertTriangle size={14} color={theme.colors.warning} />
            <Text style={{ color: theme.colors.warning, fontSize: theme.fs(12), flex: 1 }}>
              {item.warning_code === 'OUT_OF_STOCK'
                ? 'Sản phẩm đã hết hàng. Sẽ không được tính vào đơn.'
                : item.warning_code === 'INSUFFICIENT_STOCK'
                  ? `Chỉ còn ${item.available_stock} sản phẩm trong kho.`
                  : 'SKU hiện không khả dụng.'}
            </Text>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.cart_item_id)}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor={theme.colors.primary}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: 8, marginBottom: 4 }}>
            {hasWarnings ? (
              <View style={[styles.banner, { backgroundColor: theme.colors.warningSoft }]}>
                <AlertTriangle size={16} color={theme.colors.warning} />
                <Text style={{ color: theme.colors.warning, fontSize: theme.fs(12), flex: 1 }}>
                  Một số sản phẩm trong giỏ đang hết hàng hoặc thiếu tồn kho. Chỉ các mục hợp lệ
                  mới được chọn để thanh toán.
                </Text>
              </View>
            ) : null}
            {validItems.length > 0 ? (
              <Pressable onPress={toggleAll} style={styles.selectAllRow}>
                {allSelected ? (
                  <CheckSquare size={20} color={theme.colors.primary} />
                ) : (
                  <Square size={20} color={theme.colors.textMuted} />
                )}
                <Text style={{ color: theme.colors.text, fontWeight: '600', fontSize: theme.fs(13) }}>
                  Chọn tất cả ({validItems.length} mục hợp lệ)
                </Text>
              </Pressable>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon={<ShoppingCart size={28} color={theme.colors.textMuted} />}
            title="Giỏ hàng trống"
            description="Hãy khám phá sản phẩm và thêm vào giỏ nhé."
            actionLabel="Mua sắm ngay"
            onAction={() => router.replace('/(tabs)')}
          />
        }
      />

      {items.length > 0 ? (
        <View
          style={[
            styles.footer,
            { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border },
          ]}
        >
          <View>
            <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
              Tạm tính ({chosenItems.length} đã chọn)
            </Text>
            <Text style={{ color: theme.colors.primary, fontSize: theme.fs(17), fontWeight: '800' }}>
              {formatVnd(chosenSubtotal)}
            </Text>
          </View>
          <Pressable
            disabled={chosenItems.length === 0}
            onPress={() =>
              router.push({
                pathname: '/checkout',
                params: {
                  itemsJson: JSON.stringify(
                    chosenItems.map((i) => ({
                      sku_id: i.sku_id,
                      sku_code: i.sku_code,
                      product_name: i.product_name,
                      variant_attributes: i.variant_attributes,
                      thumbnail_url: i.thumbnail_url,
                      quantity: i.quantity,
                      base_price: i.base_price,
                      sale_price: i.sale_price,
                      available_stock: i.available_stock,
                    }))
                  ),
                },
              })
            }
            style={[
              styles.checkoutBtn,
              {
                backgroundColor:
                  chosenItems.length > 0 ? theme.colors.primary : theme.colors.border,
              },
            ]}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: theme.fs(14) }}>
              Thanh toán ({chosenItems.length})
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    marginTop: 10,
  },
  selectAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  card: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: 8,
    overflow: 'hidden',
  },
  thumbImg: { width: '100%', height: '100%' },
  info: { flex: 1, gap: 3 },
  name: { fontWeight: '500', lineHeight: 19 },
  price: { fontWeight: '700', letterSpacing: -0.2 },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  qtyBox: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: { fontWeight: '700', minWidth: 20, textAlign: 'center' },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: 8,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  checkoutBtn: {
    paddingHorizontal: 20,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
