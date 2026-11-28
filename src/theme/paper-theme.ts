import { MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';

import { DARK, LIGHT } from './colors';

/** How much bigger text is when the large-text option is on. */
export const LARGE_TEXT_SCALE = 1.3;

type Fonts = MD3Theme['fonts'];

function scaleFonts(fonts: Fonts, scale: number): Fonts {
  const scaled = { ...fonts } as Record<string, unknown>;
  for (const [variant, style] of Object.entries(fonts)) {
    if (style && typeof style === 'object' && 'fontSize' in style) {
      scaled[variant] = {
        ...style,
        fontSize: Math.round(style.fontSize * scale),
        lineHeight: Math.round(style.lineHeight * scale),
      };
    }
  }
  return scaled as Fonts;
}

export function buildPaperTheme(dark: boolean, largeText: boolean): MD3Theme {
  const base = dark ? MD3DarkTheme : MD3LightTheme;
  const P = dark ? DARK : LIGHT;
  const colors = {
    ...base.colors,
    primary: P.primary,
    onPrimary: P.onPrimary,
    primaryContainer: P.primarySoft,
    onPrimaryContainer: P.primaryDark,
    secondary: P.primaryDark,
    background: P.page,
    surface: P.card,
    surfaceVariant: P.page,
    onSurface: P.text,
    onSurfaceVariant: P.muted,
    outline: P.borderStrong,
    error: P.danger,
    onError: dark ? '#1B0B0A' : '#FFFFFF',
  };
  return {
    ...base,
    roundness: 3,
    colors,
    fonts: largeText ? scaleFonts(base.fonts, LARGE_TEXT_SCALE) : base.fonts,
  };
}
