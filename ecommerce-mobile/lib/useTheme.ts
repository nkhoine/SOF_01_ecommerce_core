import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { buildTheme, type AppTheme } from '@/lib/theme';
import { usePreferencesStore } from '@/stores/preferences.store';

export function useAppTheme(): AppTheme {
  const systemScheme = useColorScheme();
  const themeMode = usePreferencesStore((s) => s.themeMode);
  const accentColor = usePreferencesStore((s) => s.accentColor);
  const fontScale = usePreferencesStore((s) => s.fontScale);

  const isDark = themeMode === 'system' ? systemScheme === 'dark' : themeMode === 'dark';

  return useMemo(() => buildTheme(isDark, accentColor, fontScale), [isDark, accentColor, fontScale]);
}
