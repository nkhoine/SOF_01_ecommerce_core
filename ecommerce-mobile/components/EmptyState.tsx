import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/lib/useTheme';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon, title, description, actionLabel, onAction }: EmptyStateProps) {
  const theme = useAppTheme();

  return (
    <View style={styles.container}>
      <View style={[styles.iconWrap, { backgroundColor: theme.colors.surfaceAlt }]}>{icon}</View>
      <Text
        style={[
          styles.title,
          { color: theme.colors.text, fontSize: theme.fs(16), lineHeight: theme.fs(22) },
        ]}
      >
        {title}
      </Text>
      {description ? (
        <Text
          style={[
            styles.desc,
            { color: theme.colors.textMuted, fontSize: theme.fs(13), lineHeight: theme.fs(19) },
          ]}
        >
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Pressable
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: theme.colors.primary, opacity: pressed ? 0.78 : 1 },
          ]}
          onPress={onAction}
        >
          <Text style={[styles.buttonText, { fontSize: theme.fs(14), lineHeight: theme.fs(19) }]}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 56,
    paddingHorizontal: 24,
  },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 6,
  },
  desc: {
    textAlign: 'center',
    marginBottom: 18,
  },
  button: {
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 10,
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
});
