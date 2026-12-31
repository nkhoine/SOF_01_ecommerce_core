export type ThemeMode = 'light' | 'dark' | 'system';
export type FontScaleKey = 'small' | 'medium' | 'large';
export type ProductLayoutMode = 'grid' | 'list';

export type AccentKey = 'orange' | 'blue' | 'teal' | 'purple' | 'rose';

export const PRODUCT_IMAGE_FIT: 'cover' | 'contain' = 'cover';

export const ACCENT_PALETTES: Record<
  AccentKey,
  { label: string; primary: string; primaryDark: string; softLight: string; softDark: string }
> = {
  blue: {
    label: 'Xanh ECom',
    primary: '#1D4ED8',
    primaryDark: '#1E40AF',
    softLight: '#E7F3FF',
    softDark: '#172554',
  },
  orange: {
    label: 'Cam TMĐT',
    primary: '#F97316',
    primaryDark: '#EA580C',
    softLight: '#FFF7ED',
    softDark: '#431407',
  },
  teal: {
    label: 'Xanh ngọc',
    primary: '#0D9488',
    primaryDark: '#0F766E',
    softLight: '#F0FDFA',
    softDark: '#042F2E',
  },
  purple: {
    label: 'Tím hiện đại',
    primary: '#7C3AED',
    primaryDark: '#6D28D9',
    softLight: '#F5F3FF',
    softDark: '#2E1065',
  },
  rose: {
    label: 'Đỏ nổi bật',
    primary: '#E11D48',
    primaryDark: '#BE123C',
    softLight: '#FFF1F2',
    softDark: '#4C0519',
  },
};

export const FONT_SCALE_VALUES: Record<FontScaleKey, { label: string; factor: number }> = {
  small: { label: 'Nhỏ (0.9x)', factor: 0.9 },
  medium: { label: 'Vừa (1.0x)', factor: 1.0 },
  large: { label: 'Lớn (1.15x)', factor: 1.15 },
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const RADIUS = {
  image: 8,
  control: 10,
  pill: 999,
} as const;

export interface AppTheme {
  isDark: boolean;
  colors: {
    background: string;
    surface: string;
    surfaceAlt: string;
    sectionGap: string;
    card: string;
    text: string;
    textSecondary: string;
    textMuted: string;
    border: string;
    hairline: string;
    activeChipBg: string;
    activeChipText: string;
    primary: string;
    primarySoft: string;
    danger: string;
    dangerSoft: string;
    warning: string;
    warningSoft: string;
    success: string;
    successSoft: string;
    tabBar: string;
    inputBg: string;
    overlay: string;
    floatingBg: string;
  };
  spacing: typeof SPACING;
  radius: typeof RADIUS;
  fontScale: number;
  fs: (size: number) => number;
}

export function buildTheme(isDark: boolean, accent: AccentKey, fontScaleKey: FontScaleKey): AppTheme {
  const palette = ACCENT_PALETTES[accent] ?? ACCENT_PALETTES.blue;
  const factor = FONT_SCALE_VALUES[fontScaleKey]?.factor ?? 1.0;

  return {
    isDark,
    colors: isDark
      ? {
          background: '#000000',
          surface: '#121212',
          surfaceAlt: '#1C1C1E',
          sectionGap: '#161618',
          card: '#000000',
          text: '#F5F5F5',
          textSecondary: '#D4D4D4',
          textMuted: '#8E8E93',
          border: '#262626',
          hairline: '#262626',
          activeChipBg: '#FFFFFF',
          activeChipText: '#111111',
          primary: palette.primary,
          primarySoft: palette.softDark,
          danger: '#F87171',
          dangerSoft: '#450A0A',
          warning: '#FBBF24',
          warningSoft: '#422006',
          success: '#4ADE80',
          successSoft: '#052E16',
          tabBar: '#000000',
          inputBg: '#1C1C1E',
          overlay: 'rgba(0,0,0,0.6)',
          floatingBg: 'rgba(18,18,18,0.82)',
        }
      : {
          background: '#FFFFFF',
          surface: '#FFFFFF',
          surfaceAlt: '#F2F3F5',
          sectionGap: '#F0F2F5',
          card: '#FFFFFF',
          text: '#111111',
          textSecondary: '#262626',
          textMuted: '#737373',
          border: '#DBDBDB',
          hairline: '#DBDBDB',
          activeChipBg: '#111111',
          activeChipText: '#FFFFFF',
          primary: palette.primary,
          primarySoft: palette.softLight,
          danger: '#DC2626',
          dangerSoft: '#FEE2E2',
          warning: '#D97706',
          warningSoft: '#FEF3C7',
          success: '#16A34A',
          successSoft: '#DCFCE7',
          tabBar: '#FFFFFF',
          inputBg: '#F2F3F5',
          overlay: 'rgba(0,0,0,0.45)',
          floatingBg: 'rgba(255,255,255,0.88)',
        },
    spacing: SPACING,
    radius: RADIUS,
    fontScale: factor,
    fs: (size: number) => Math.round(size * factor),
  };
}
