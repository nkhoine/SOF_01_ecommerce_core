import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Package, ShoppingCart, Zap } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ProductCard } from '@/components/ProductCard';
import { SkuBottomSheet } from '@/components/SkuBottomSheet';
import { ApiClientError, apiFetch, resolveAssetUrl } from '@/lib/api-client';
import type { ProductDetail, ProductListItem, ProductSku } from '@/lib/api-types';
import { formatVnd } from '@/lib/format';
import { useAppTheme } from '@/lib/useTheme';
import { useAuthStore } from '@/stores/auth.store';

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useAppTheme();
  const token = useAuthStore((s) => s.token);
  const queryClient = useQueryClient();

  const [sheetVisible, setSheetVisible] = useState(false);
  const [sheetMode, setSheetMode] = useState<'cart' | 'buy_now'>('cart');
  const [activeSkuId, setActiveSkuId] = useState<number | null>(null);

  const { data: product, isLoading } = useQuery({
    queryKey: ['product', id],
    queryFn: async () => (await apiFetch<ProductDetail>(`/products/${id}`)).data,
    enabled: Boolean(id),
  });

  const { data: related = [] } = useQuery({
    queryKey: ['product-related', id],
    queryFn: async () => {
      const res = await apiFetch<{ items?: ProductListItem[] } | ProductListItem[]>(
        `/products/${id}/related`
      );
      if (Array.isArray(res.data)) return res.data;
      return res.data.items ?? [];
    },
    enabled: Boolean(id),
  });

  const addToCartMutation = useMutation({
    mutationFn: async ({ sku_id, quantity }: { sku_id: number; quantity: number }) =>
      apiFetch('/cart/items', { method: 'POST', body: { sku_id, quantity } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      setSheetVisible(false);
      Alert.alert('Đã thêm vào giỏ', 'Sản phẩm đã được thêm vào giỏ hàng.', [
        { text: 'Tiếp tục xem', style: 'cancel' },
        { text: 'Xem giỏ hàng', onPress: () => router.push('/(tabs)/cart') },
      ]);
    },
    onError: (err) => {
      Alert.alert(
        'Không thể thêm vào giỏ',
        err instanceof ApiClientError ? err.message : 'Có lỗi xảy ra.'
      );
    },
  });

  if (isLoading || !product) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  const skus = product.skus ?? [];
  const activeSku = skus.find((s) => s.sku_id === activeSkuId) ?? skus[0];
  const minPrice = skus.length > 0 ? Math.min(...skus.map((s) => s.sale_price)) : 0;
  const maxPrice = skus.length > 0 ? Math.max(...skus.map((s) => s.sale_price)) : 0;
  const displayBase = activeSku?.base_price ?? 0;
  const displaySale = activeSku?.sale_price ?? minPrice;
  const discountPct =
    displayBase > displaySale ? Math.round(((displayBase - displaySale) / displayBase) * 100) : 0;
  const heroImg = resolveAssetUrl(
    activeSku?.thumbnail_url ?? skus.find((s) => s.thumbnail_url)?.thumbnail_url
  );

  const openSheet = (mode: 'cart' | 'buy_now') => {
    if (!token) {
      Alert.alert('Cần đăng nhập', 'Vui lòng đăng nhập để mua hàng.', [
        { text: 'Hủy', style: 'cancel' },
        { text: 'Đăng nhập', onPress: () => router.push('/(auth)/login') },
      ]);
      return;
    }
    setSheetMode(mode);
    setSheetVisible(true);
  };

  const handleConfirmSku = (sku: ProductSku, qty: number) => {
    if (sheetMode === 'cart') {
      addToCartMutation.mutate({ sku_id: sku.sku_id, quantity: qty });
      return;
    }
    setSheetVisible(false);
    router.push({
      pathname: '/checkout',
      params: {
        itemsJson: JSON.stringify([
          {
            sku_id: sku.sku_id,
            sku_code: sku.sku_code,
            product_name: product.product_name,
            variant_attributes: sku.variant_attributes,
            thumbnail_url: sku.thumbnail_url,
            quantity: qty,
            base_price: sku.base_price,
            sale_price: sku.sale_price,
            available_stock: sku.available_stock,
          },
        ]),
      },
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={[styles.hero, { backgroundColor: theme.colors.surfaceAlt }]}>
          {heroImg ? (
            <Image source={{ uri: heroImg }} style={styles.heroImg} resizeMode="cover" />
          ) : (
            <Package size={56} color={theme.colors.textMuted} />
          )}
        </View>

        <View style={[styles.card, { backgroundColor: theme.colors.surface }]}>
          {product.category_name ? (
            <Text style={{ color: theme.colors.primary, fontWeight: '600', fontSize: theme.fs(12) }}>
              {product.category_name}
            </Text>
          ) : null}
          <Text style={[styles.title, { color: theme.colors.text, fontSize: theme.fs(18) }]}>
            {product.product_name}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Text style={[styles.price, { color: theme.colors.primary, fontSize: theme.fs(20) }]}>
              {activeSku
                ? formatVnd(activeSku.sale_price)
                : minPrice === maxPrice
                  ? formatVnd(minPrice)
                  : `${formatVnd(minPrice)} - ${formatVnd(maxPrice)}`}
            </Text>
            {discountPct > 0 ? (
              <>
                <Text
                  style={{
                    color: theme.colors.textMuted,
                    fontSize: theme.fs(14),
                    textDecorationLine: 'line-through',
                  }}
                >
                  {formatVnd(displayBase)}
                </Text>
                <View
                  style={{
                    backgroundColor: theme.colors.dangerSoft,
                    paddingHorizontal: 6,
                    paddingVertical: 2,
                    borderRadius: 6,
                  }}
                >
                  <Text style={{ color: theme.colors.danger, fontWeight: '700', fontSize: theme.fs(11) }}>
                    -{discountPct}%
                  </Text>
                </View>
              </>
            ) : null}
          </View>
          <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
            {skus.length} phân loại SKU • Mã đang xem: {activeSku?.sku_code ?? '—'}
          </Text>
          {activeSku ? (
            <Text style={{ color: theme.colors.textMuted, fontSize: theme.fs(12) }}>
              Trọng lượng: {activeSku.weight_grams}g
              {activeSku.dimensions_cm
                ? ` • Kích thước: ${activeSku.dimensions_cm.l ?? '-'}×${activeSku.dimensions_cm.w ?? '-'}×${activeSku.dimensions_cm.h ?? '-'} cm`
                : ''}
            </Text>
          ) : null}
          {skus.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 4 }}>
              {skus.map((s) => {
                const selected = s.sku_id === activeSku?.sku_id;
                return (
                  <Pressable
                    key={s.sku_id}
                    onPress={() => setActiveSkuId(s.sku_id)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 6,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: selected ? theme.colors.primary : theme.colors.border,
                      backgroundColor: selected ? theme.colors.primarySoft : theme.colors.surfaceAlt,
                    }}
                  >
                    <Text
                      style={{
                        color: selected ? theme.colors.primary : theme.colors.text,
                        fontSize: theme.fs(12),
                        fontWeight: '600',
                      }}
                    >
                      {s.sku_code}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
        </View>

        <View style={[styles.card, { backgroundColor: theme.colors.surface }]}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(15) }]}>
            Mô tả sản phẩm
          </Text>
          <Text style={{ color: theme.colors.textSecondary, fontSize: theme.fs(14), lineHeight: 21 }}>
            {product.description || 'Chưa có mô tả chi tiết cho sản phẩm này.'}
          </Text>
        </View>

        {related.length > 0 ? (
          <View style={[styles.card, { backgroundColor: theme.colors.surface }]}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text, fontSize: theme.fs(15) }]}>
              Sản phẩm liên quan
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {related.map((item) => (
                <View key={item.product_id} style={{ width: 150 }}>
                  <ProductCard
                    product={item}
                    layout="grid"
                    onPress={() => router.push(`/product/${item.product_id}`)}
                  />
                </View>
              ))}
            </ScrollView>
          </View>
        ) : null}
      </ScrollView>

      {/* Fixed Bottom Action Bar */}
      <View
        style={[
          styles.bottomBar,
          { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border },
        ]}
      >
        <Pressable
          onPress={() => openSheet('cart')}
          style={[
            styles.barBtn,
            { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.primary, borderWidth: 1 },
          ]}
        >
          <ShoppingCart size={18} color={theme.colors.primary} />
          <Text style={{ color: theme.colors.primary, fontWeight: '700', fontSize: theme.fs(14) }}>
            Thêm vào giỏ
          </Text>
        </Pressable>
        <Pressable
          onPress={() => openSheet('buy_now')}
          style={[styles.barBtn, { backgroundColor: theme.colors.primary }]}
        >
          <Zap size={18} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: theme.fs(14) }}>
            Mua ngay
          </Text>
        </Pressable>
      </View>

      <SkuBottomSheet
        visible={sheetVisible}
        productName={product.product_name}
        skus={skus}
        mode={sheetMode}
        submitting={addToCartMutation.isPending}
        onClose={() => setSheetVisible(false)}
        onConfirm={handleConfirmSku}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scrollContent: { gap: 8, paddingBottom: 24 },
  hero: {
    width: '100%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroImg: { width: '100%', height: '100%' },
  card: { padding: 16, gap: 6 },
  title: { fontWeight: '700', lineHeight: 24 },
  price: { fontWeight: '700', letterSpacing: -0.3 },
  sectionTitle: { fontWeight: '700', marginBottom: 4 },
  bottomBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  barBtn: {
    flex: 1,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
  },
});
