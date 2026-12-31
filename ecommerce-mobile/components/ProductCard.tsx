import { Package } from 'lucide-react-native';
import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { resolveAssetUrl } from '@/lib/api-client';
import type { ProductListItem } from '@/lib/api-types';
import { formatVnd } from '@/lib/format';
import { PRODUCT_IMAGE_FIT, type ProductLayoutMode } from '@/lib/theme';
import { useAppTheme } from '@/lib/useTheme';

interface ProductCardProps {
  product: ProductListItem;
  layout?: ProductLayoutMode;
  hideCategory?: boolean;
  onPress: () => void;
}

export const ProductCard = React.memo(function ProductCard({
  product,
  layout = 'grid',
  hideCategory = false,
  onPress,
}: ProductCardProps) {
  const theme = useAppTheme();
  const [imgError, setImgError] = useState(false);
  const imgUrl = !imgError ? resolveAssetUrl(product.thumbnail_url) : undefined;
  const stock = product.total_available_stock;
  const outOfStock = stock <= 0;
  const lowStock = stock > 0 && stock <= 5;
  const priceText =
    product.min_sale_price === product.max_sale_price
      ? formatVnd(product.min_sale_price)
      : `${formatVnd(product.min_sale_price)} - ${formatVnd(product.max_sale_price)}`;

  if (layout === 'list') {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.listRow,
          {
            borderBottomColor: theme.colors.hairline,
            opacity: pressed ? 0.72 : 1,
          },
        ]}
      >
        <View
          style={[
            styles.listImageWrap,
            {
              backgroundColor: theme.colors.surfaceAlt,
              padding: PRODUCT_IMAGE_FIT === 'contain' ? 6 : 0,
            },
          ]}
        >
          {imgUrl ? (
            <Image
              source={{ uri: imgUrl }}
              style={styles.image}
              resizeMode={PRODUCT_IMAGE_FIT}
              onError={() => setImgError(true)}
            />
          ) : (
            <Package size={26} color={theme.colors.textMuted} strokeWidth={1.5} />
          )}
          {outOfStock ? (
            <View style={styles.oosOverlay}>
              <Text style={[styles.oosText, { fontSize: theme.fs(11) }]}>Hết hàng</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.listBody}>
          <Text
            style={[
              styles.price,
              {
                color: theme.colors.text,
                fontSize: theme.fs(15),
                lineHeight: theme.fs(20),
              },
            ]}
            numberOfLines={1}
          >
            {priceText}
          </Text>
          <Text
            style={[
              styles.title,
              {
                color: theme.colors.textSecondary,
                fontSize: theme.fs(14),
                lineHeight: theme.fs(20),
              },
            ]}
            numberOfLines={2}
          >
            {product.product_name}
          </Text>
          {!hideCategory && product.category_name ? (
            <Text
              style={[
                styles.meta,
                {
                  color: theme.colors.textMuted,
                  fontSize: theme.fs(12),
                  lineHeight: theme.fs(16),
                },
              ]}
              numberOfLines={1}
            >
              {product.category_name}
            </Text>
          ) : null}
          {lowStock ? (
            <Text
              style={[
                styles.lowStock,
                {
                  color: theme.colors.warning,
                  fontSize: theme.fs(12),
                  lineHeight: theme.fs(16),
                },
              ]}
            >
              Sắp hết (còn {stock})
            </Text>
          ) : null}
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.gridCard, { opacity: pressed ? 0.72 : 1 }]}
    >
      <View
        style={[
          styles.gridImageWrap,
          {
            backgroundColor: theme.colors.surfaceAlt,
            padding: PRODUCT_IMAGE_FIT === 'contain' ? 8 : 0,
          },
        ]}
      >
        {imgUrl ? (
          <Image
            source={{ uri: imgUrl }}
            style={styles.image}
            resizeMode={PRODUCT_IMAGE_FIT}
            onError={() => setImgError(true)}
          />
        ) : (
          <Package size={30} color={theme.colors.textMuted} strokeWidth={1.5} />
        )}
        {outOfStock ? (
          <View style={styles.oosOverlay}>
            <Text style={[styles.oosText, { fontSize: theme.fs(12) }]}>Hết hàng</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.gridBody}>
        <Text
          style={[
            styles.price,
            {
              color: theme.colors.text,
              fontSize: theme.fs(15),
              lineHeight: theme.fs(20),
            },
          ]}
          numberOfLines={1}
        >
          {formatVnd(product.min_sale_price)}
        </Text>
        <Text
          style={[
            styles.title,
            {
              color: theme.colors.textSecondary,
              fontSize: theme.fs(13),
              lineHeight: theme.fs(18),
              minHeight: theme.fs(36),
            },
          ]}
          numberOfLines={2}
        >
          {product.product_name}
        </Text>
        {lowStock ? (
          <Text
            style={[
              styles.lowStock,
              {
                color: theme.colors.warning,
                fontSize: theme.fs(12),
                lineHeight: theme.fs(16),
              },
            ]}
            numberOfLines={1}
          >
            Sắp hết (còn {stock})
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  gridCard: {
    flex: 1,
  },
  gridImageWrap: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridBody: {
    paddingTop: 6,
    gap: 2,
  },
  listRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  listImageWrap: {
    width: 88,
    height: 88,
    borderRadius: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  listBody: {
    flex: 1,
    justifyContent: 'center',
    gap: 3,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  oosOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(17,17,17,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  oosText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  price: {
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  title: {
    fontWeight: '400',
  },
  meta: {
    fontWeight: '400',
  },
  lowStock: {
    fontWeight: '500',
  },
});
