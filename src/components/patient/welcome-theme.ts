import { Platform } from 'react-native';
import type { MD3Theme } from 'react-native-paper';

/**
 * Hides decorative icons and visual containers from screen readers on each platform
 * without forwarding Android-only props onto web DOM elements.
 */
export const DECORATIVE_A11Y_PROPS =
  Platform.OS === 'web'
    ? ({ 'aria-hidden': true } as const)
    : ({
        importantForAccessibility: 'no-hide-descendants',
        accessibilityElementsHidden: true,
      } as const);

export const BRAND_COLORS = {
  primaryTeal: '#0D9488',
  ctaTeal: '#0F766E',
  deepTeal: '#134E4A',
  lightMint: '#F3FAF8',
} as const;

export type WelcomePalette = {
  background: string;
  cardBackground: string;
  cardPressedBackground: string;
  cardBorder: string;
  heroBackground: string;
  heroWavePrimary: string;
  heroWaveSecondary: string;
  heroArc: string;
  iconBadgeBg: string;
  iconColor: string;
  heading: string;
  body: string;
  muted: string;
  ctaBackground: string;
  ctaText: string;
  floatingBadgeBg: string;
  floatingBadgeBorder: string;
  progressTrack: string;
  progressFill: string;
};

/**
 * Returns contrast-checked colors for the onboarding screens using the active Paper theme.
 */
export function getWelcomePalette(theme: MD3Theme): WelcomePalette {
  if (theme.dark) {
    return {
      background: theme.colors.background,
      cardBackground: '#222C2B',
      cardPressedBackground: '#2A3A38',
      cardBorder: '#314D4A',
      heroBackground: '#172927',
      heroWavePrimary: '#1E3A37',
      heroWaveSecondary: '#264945',
      heroArc: '#2DD4BF',
      iconBadgeBg: '#193C38',
      iconColor: '#5EEAD4',
      heading: '#F0FDFA',
      body: '#D1DFDD',
      muted: theme.colors.onSurfaceVariant,
      ctaBackground: BRAND_COLORS.ctaTeal,
      ctaText: '#FFFFFF',
      floatingBadgeBg: '#223634',
      floatingBadgeBorder: '#355A55',
      progressTrack: '#2C4240',
      progressFill: '#2DD4BF',
    };
  }

  return {
    background: BRAND_COLORS.lightMint,
    cardBackground: '#FFFFFF',
    cardPressedBackground: '#EBF7F5',
    cardBorder: '#CBE7E3',
    heroBackground: '#E4F4F1',
    heroWavePrimary: '#D2EDE8',
    heroWaveSecondary: '#BCE2DC',
    heroArc: BRAND_COLORS.primaryTeal,
    iconBadgeBg: '#E6F6F4',
    iconColor: BRAND_COLORS.deepTeal,
    heading: BRAND_COLORS.deepTeal,
    body: '#334E4B',
    muted: '#48625F',
    ctaBackground: BRAND_COLORS.ctaTeal,
    ctaText: '#FFFFFF',
    floatingBadgeBg: '#FFFFFF',
    floatingBadgeBorder: '#CBE7E3',
    progressTrack: '#D3ECE8',
    progressFill: BRAND_COLORS.primaryTeal,
  };
}

export type StatusColorSet = {
  background: string;
  border: string;
  foreground: string;
};

export type DashboardPalette = WelcomePalette & {
  heroCardBg: string;
  heroCardBorder: string;
  heroCardTitle: string;
  heroCardSubtitle: string;
  heroCardBadgeBg: string;
  heroCardButtonBg: string;
  heroCardButtonText: string;
  warningBg: string;
  warningBorder: string;
  warningBadgeBg: string;
  warningHeading: string;
  warningBody: string;
  statusTaken: StatusColorSet;
  statusPending: StatusColorSet;
  statusUnconfirmed: StatusColorSet;
  statusMissed: StatusColorSet;
  statusSkipped: StatusColorSet;
};

/**
 * Returns contrast-checked dashboard colors extending the onboarding palette.
 */
export function getDashboardPalette(theme: MD3Theme): DashboardPalette {
  const base = getWelcomePalette(theme);

  if (theme.dark) {
    return {
      ...base,
      heroCardBg: '#113B38',
      heroCardBorder: '#2A5B56',
      heroCardTitle: '#F0FDFA',
      heroCardSubtitle: '#B2F5EA',
      heroCardBadgeBg: '#1B524E',
      heroCardButtonBg: '#CCFBF1',
      heroCardButtonText: '#042F2E',
      warningBg: '#332614',
      warningBorder: '#785620',
      warningBadgeBg: '#4A3619',
      warningHeading: '#FDE68A',
      warningBody: '#FCD34D',
      statusTaken: { background: '#143625', border: '#24593E', foreground: '#86EFAC' },
      statusPending: { background: '#193C38', border: '#2D615B', foreground: '#5EEAD4' },
      statusUnconfirmed: { background: '#3B2E16', border: '#6E5528', foreground: '#FCD34D' },
      statusMissed: { background: '#3F1B1E', border: '#692B30', foreground: '#FCA5A5' },
      statusSkipped: { background: '#27313D', border: '#425163', foreground: '#CBD5E1' },
    };
  }

  return {
    ...base,
    heroCardBg: BRAND_COLORS.deepTeal,
    heroCardBorder: '#0F3F3C',
    heroCardTitle: '#FFFFFF',
    heroCardSubtitle: '#CCFBF1',
    heroCardBadgeBg: '#1B615C',
    heroCardButtonBg: '#FFFFFF',
    heroCardButtonText: BRAND_COLORS.deepTeal,
    warningBg: '#FFFBEB',
    warningBorder: '#FCD34D',
    warningBadgeBg: '#FEF3C7',
    warningHeading: '#92400E',
    warningBody: '#78350F',
    statusTaken: { background: '#DCFCE7', border: '#BBF7D0', foreground: '#166534' },
    statusPending: { background: '#E6F6F4', border: '#B8E3DD', foreground: BRAND_COLORS.deepTeal },
    statusUnconfirmed: { background: '#FEF3C7', border: '#FDE68A', foreground: '#92400E' },
    statusMissed: { background: '#FEE2E2', border: '#FECACA', foreground: '#991B1B' },
    statusSkipped: { background: '#F1F5F9', border: '#CBD5E1', foreground: '#334155' },
  };
}
