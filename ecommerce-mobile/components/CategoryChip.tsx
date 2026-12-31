import { Pin } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useAppTheme } from '@/lib/useTheme';

interface CategoryChipProps {
  label: string;
  active: boolean;
  pinned?: boolean;
  onPress: () => void;
}

export const CategoryChip = React.memo(function CategoryChip({
  label,
  active,
  pinned = false,
  onPress,
}: CategoryChipProps) {
  const theme = useAppTheme();

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? theme.colors.activeChipBg : theme.colors.surfaceAlt,
          opacity: pressed ? 0.72 : 1,
        },
      ]}
    >
      {pinned ? (
        <Pin
          size={11}
          color={active ? theme.colors.activeChipText : theme.colors.primary}
          strokeWidth={2}
        />
      ) : null}
      <Text
        style={[
          styles.label,
          {
            color: active ? theme.colors.activeChipText : theme.colors.text,
            fontSize: theme.fs(13),
            lineHeight: theme.fs(18),
          },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  chip: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  label: {
    fontWeight: '600',
  },
});
