import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { StatusStyle } from '@/lib/constants';
import { useAppTheme } from '@/lib/useTheme';

interface StatusBadgeProps {
  meta: StatusStyle;
  compact?: boolean;
}

export function StatusBadge({ meta, compact = false }: StatusBadgeProps) {
  const theme = useAppTheme();
  return (
    <View
      style={[
        styles.badge,
        compact && styles.compact,
        { backgroundColor: meta.bg },
      ]}
    >
      <Text
        style={[
          styles.label,
          {
            color: meta.text,
            fontSize: theme.fs(compact ? 11 : 12),
            lineHeight: theme.fs(compact ? 15 : 16),
          },
        ]}
        numberOfLines={1}
      >
        {meta.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  compact: {
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  label: {
    fontWeight: '600',
  },
});
