import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '@/lib/useTheme';

interface SectionDividerProps {
  height?: number;
}

export function SectionDivider({ height = 8 }: SectionDividerProps) {
  const theme = useAppTheme();
  return <View style={[styles.divider, { height, backgroundColor: theme.colors.sectionGap }]} />;
}

const styles = StyleSheet.create({
  divider: {
    width: '100%',
  },
});
