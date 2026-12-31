import { Minus, Plus, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { resolveAssetUrl } from '@/lib/api-client';
import type { ProductSku } from '@/lib/api-types';
import { formatVariantAttributes, formatVnd } from '@/lib/format';
import { useAppTheme } from '@/lib/useTheme';

interface SkuBottomSheetProps {
  visible: boolean;
  productName: string;
  skus: ProductSku[];
  mode: 'cart' | 'buy_now';
  submitting?: boolean;
  onClose: () => void;
  onConfirm: (sku: ProductSku, quantity: number) => void;
}

export function SkuBottomSheet({
  visible,
  productName,
  skus,
  mode,
  submitting = false,
  onClose,
  onConfirm,
}: SkuBottomSheetProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (visible && skus.length > 0) {
      const firstAvailable = skus.find((s) => s.available_stock > 0 && s.status === 'ACTIVE');
      setSelectedId((firstAvailable ?? skus[0]).sku_id);
      setQty(1);
    }
  }, [visible, skus]);

  const selectedSku = skus.find((s) => s.sku_id === selectedId) ?? skus[0];
  const isAvailable =
    selectedSku && selectedSku.status === 'ACTIVE' && selectedSku.available_stock > 0;
  const maxQty = selectedSku ? Math.max(1, selectedSku.available_stock) : 1;
  const imgUrl = resolveAssetUrl(selectedSku?.thumbnail_url);

  const handleDecrease = () => setQty((prev) => Math.max(1, prev - 1));
  const handleIncrease = () => setQty((prev) => Math.min(maxQty, prev + 1));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: theme.colors.overlay }]}>
        <Pressable style={styles.backdropTouch} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.surface,
              paddingBottom: Math.max(insets.bottom, 16) + 8,
            },
          ]}
        >
          <View style={[styles.dragHandle, { backgroundColor: theme.colors.border }]} />
          <View style={[styles.header, { borderBottomColor: theme.colors.hairline }]}>
            <View style={styles.previewRow}>
              <View style={[styles.thumb, { backgroundColor: theme.colors.surfaceAlt }]}>
                {imgUrl ? (
                  <Image source={{ uri: imgUrl }} style={styles.thumbImg} resizeMode="cover" />
                ) : null}
              </View>
              <View style={styles.previewInfo}>
                <Text
                  style={[
                    styles.productName,
                    { color: theme.colors.textSecondary, fontSize: theme.fs(14), lineHeight: theme.fs(20) },
                  ]}
                  numberOfLines={1}
                >
                  {productName}
                </Text>
                {selectedSku ? (
                  <>
                    <Text
                      style={[
                        styles.price,
                        { color: theme.colors.text, fontSize: theme.fs(18), lineHeight: theme.fs(24) },
                      ]}
                    >
                      {formatVnd(selectedSku.sale_price)}
                    </Text>
                    <Text
                      style={[
                        styles.stock,
                        {
                          color: isAvailable ? theme.colors.textMuted : theme.colors.danger,
                          fontSize: theme.fs(12),
                          lineHeight: theme.fs(16),
                        },
                      ]}
                    >
                      {isAvailable
                        ? `Kho khả dụng: ${selectedSku.available_stock}`
                        : 'Hết hàng / Không khả dụng'}
                    </Text>
                  </>
                ) : null}
              </View>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <X size={22} color={theme.colors.textMuted} strokeWidth={2} />
            </Pressable>
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            <Text
              style={[
                styles.sectionTitle,
                { color: theme.colors.text, fontSize: theme.fs(13), lineHeight: theme.fs(18) },
              ]}
            >
              Chọn phân loại
            </Text>
            <View style={styles.chipWrap}>
              {skus.map((sku) => {
                const active = sku.sku_id === selectedSku?.sku_id;
                const disabled = sku.status !== 'ACTIVE' || sku.available_stock <= 0;
                const label = formatVariantAttributes(sku.variant_attributes) || sku.sku_code;
                return (
                  <Pressable
                    key={sku.sku_id}
                    onPress={() => {
                      setSelectedId(sku.sku_id);
                      setQty(1);
                    }}
                    style={({ pressed }) => [
                      styles.chip,
                      {
                        backgroundColor: active
                          ? theme.colors.activeChipBg
                          : theme.colors.surfaceAlt,
                        opacity: disabled ? 0.45 : pressed ? 0.72 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color: active ? theme.colors.activeChipText : theme.colors.text,
                          fontSize: theme.fs(13),
                          lineHeight: theme.fs(18),
                        },
                      ]}
                    >
                      {label}
                    </Text>
                    <Text
                      style={[
                        styles.chipSub,
                        {
                          color: active
                            ? theme.colors.activeChipText
                            : theme.colors.textMuted,
                          opacity: active ? 0.8 : 1,
                          fontSize: theme.fs(11),
                          lineHeight: theme.fs(15),
                        },
                      ]}
                    >
                      {formatVnd(sku.sale_price)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.qtyRow, { borderTopColor: theme.colors.hairline }]}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.colors.text, fontSize: theme.fs(14), marginBottom: 0 },
                ]}
              >
                Số lượng
              </Text>
              <View style={styles.qtyControl}>
                <Pressable
                  onPress={handleDecrease}
                  disabled={!isAvailable || qty <= 1}
                  hitSlop={6}
                  style={[
                    styles.qtyBtn,
                    {
                      backgroundColor: theme.colors.surfaceAlt,
                      opacity: !isAvailable || qty <= 1 ? 0.4 : 1,
                    },
                  ]}
                >
                  <Minus size={16} color={theme.colors.text} strokeWidth={2} />
                </Pressable>
                <Text
                  style={[styles.qtyValue, { color: theme.colors.text, fontSize: theme.fs(15) }]}
                >
                  {qty}
                </Text>
                <Pressable
                  onPress={handleIncrease}
                  disabled={!isAvailable || qty >= maxQty}
                  hitSlop={6}
                  style={[
                    styles.qtyBtn,
                    {
                      backgroundColor: theme.colors.surfaceAlt,
                      opacity: !isAvailable || qty >= maxQty ? 0.4 : 1,
                    },
                  ]}
                >
                  <Plus size={16} color={theme.colors.text} strokeWidth={2} />
                </Pressable>
              </View>
            </View>
          </ScrollView>

          <View style={[styles.footer, { borderTopColor: theme.colors.hairline }]}>
            <Pressable
              disabled={!isAvailable || submitting || !selectedSku}
              onPress={() => {
                if (selectedSku && isAvailable) onConfirm(selectedSku, qty);
              }}
              style={({ pressed }) => [
                styles.confirmBtn,
                {
                  backgroundColor: isAvailable ? theme.colors.primary : theme.colors.surfaceAlt,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text
                  style={[
                    styles.confirmText,
                    {
                      color: isAvailable ? '#FFFFFF' : theme.colors.textMuted,
                      fontSize: theme.fs(15),
                    },
                  ]}
                >
                  {!isAvailable
                    ? 'Sản phẩm tạm hết hàng'
                    : mode === 'buy_now'
                      ? 'Mua ngay'
                      : 'Thêm vào giỏ hàng'}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdropTouch: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '78%',
    paddingTop: 10,
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 999,
    alignSelf: 'center',
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  thumb: {
    width: 68,
    height: 68,
    borderRadius: 8,
    overflow: 'hidden',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  previewInfo: {
    flex: 1,
    gap: 2,
  },
  productName: {
    fontWeight: '500',
  },
  price: {
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  stock: {
    fontWeight: '400',
  },
  body: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  sectionTitle: {
    fontWeight: '700',
    marginBottom: 10,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  chip: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 1,
  },
  chipText: {
    fontWeight: '600',
  },
  chipSub: {
    fontWeight: '500',
  },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 14,
  },
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  qtyBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyValue: {
    minWidth: 28,
    textAlign: 'center',
    fontWeight: '700',
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  confirmBtn: {
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmText: {
    fontWeight: '700',
  },
});
