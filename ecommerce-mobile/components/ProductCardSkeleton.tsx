import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import type { ProductLayoutMode } from '@/lib/theme';
import { useAppTheme } from '@/lib/useTheme';

interface ProductCardSkeletonProps {
  layout?: ProductLayoutMode;
  count?: number;
}

export function ProductCardSkeleton({ layout = 'grid', count = 6 }: ProductCardSkeletonProps) {
  const theme = useAppTheme();
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 650,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  const items = Array.from({ length: count }, (_, i) => i);
  const bg = theme.colors.surfaceAlt;

  if (layout === 'list') {
    return (
      <View style={styles.listContainer}>
        {items.map((idx) => (
          <View
            key={idx}
            style={[
              styles.listRow,
              { borderBottomColor: theme.colors.hairline },
            ]}
          >
            <Animated.View style={[styles.listThumb, { backgroundColor: bg, opacity }]} />
            <View style={styles.listTextCol}>
              <Animated.View style={[styles.lineShort, { backgroundColor: bg, opacity }]} />
              <Animated.View style={[styles.lineLong, { backgroundColor: bg, opacity }]} />
              <Animated.View style={[styles.lineMed, { backgroundColor: bg, opacity }]} />
            </View>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.gridContainer}>
      {items.map((idx) => (
        <View key={idx} style={styles.gridItem}>
          <Animated.View style={[styles.gridThumb, { backgroundColor: bg, opacity }]} />
          <Animated.View style={[styles.gridPrice, { backgroundColor: bg, opacity }]} />
          <Animated.View style={[styles.gridLine1, { backgroundColor: bg, opacity }]} />
          <Animated.View style={[styles.gridLine2, { backgroundColor: bg, opacity }]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    paddingTop: 8,
    columnGap: 10,
    rowGap: 16,
  },
  gridItem: {
    width: '48.4%',
    gap: 6,
  },
  gridThumb: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 8,
  },
  gridPrice: {
    width: '48%',
    height: 15,
    borderRadius: 4,
    marginTop: 2,
  },
  gridLine1: {
    width: '92%',
    height: 12,
    borderRadius: 4,
  },
  gridLine2: {
    width: '65%',
    height: 12,
    borderRadius: 4,
  },
  listContainer: {
    paddingHorizontal: 16,
  },
  listRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  listThumb: {
    width: 88,
    height: 88,
    borderRadius: 8,
  },
  listTextCol: {
    flex: 1,
    justifyContent: 'center',
    gap: 8,
  },
  lineShort: {
    width: '40%',
    height: 15,
    borderRadius: 4,
  },
  lineLong: {
    width: '95%',
    height: 12,
    borderRadius: 4,
  },
  lineMed: {
    width: '65%',
    height: 12,
    borderRadius: 4,
  },
});
