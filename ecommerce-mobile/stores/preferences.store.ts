import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { AccentKey, FontScaleKey, ProductLayoutMode, ThemeMode } from '@/lib/theme';

export interface PreferencesState {
  themeMode: ThemeMode;
  accentColor: AccentKey;
  fontScale: FontScaleKey;
  productLayout: ProductLayoutMode;
  pinnedCategories: string[];
  setThemeMode: (mode: ThemeMode) => void;
  setAccentColor: (accent: AccentKey) => void;
  setFontScale: (scale: FontScaleKey) => void;
  setProductLayout: (layout: ProductLayoutMode) => void;
  togglePinnedCategory: (categoryName: string) => void;
  resetDefaults: () => void;
}

const DEFAULT_PREFS = {
  themeMode: 'system' as ThemeMode,
  accentColor: 'blue' as AccentKey,
  fontScale: 'medium' as FontScaleKey,
  productLayout: 'grid' as ProductLayoutMode,
  pinnedCategories: [] as string[],
};

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_PREFS,
      setThemeMode: (themeMode) => set({ themeMode }),
      setAccentColor: (accentColor) => set({ accentColor }),
      setFontScale: (fontScale) => set({ fontScale }),
      setProductLayout: (productLayout) => set({ productLayout }),
      togglePinnedCategory: (categoryName) => {
        const current = get().pinnedCategories;
        if (current.includes(categoryName)) {
          set({ pinnedCategories: current.filter((c) => c !== categoryName) });
        } else {
          set({ pinnedCategories: [...current, categoryName] });
        }
      },
      resetDefaults: () => set({ ...DEFAULT_PREFS }),
    }),
    {
      name: 'ecommerce_mobile_preferences_v1',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
