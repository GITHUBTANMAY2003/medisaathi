/**
 * MediSaathi palettes (light from the screen designs, plus a matching dark one).
 * High contrast, calm, elderly-friendly.
 *
 * `C` always returns the ACTIVE palette's colours, and `themedStyles()` builds one StyleSheet
 * per scheme and returns the active one. AppThemeProvider sets the active scheme and remounts
 * the screens when it changes, so every component picks up the new colours.
 */
import { StyleSheet } from 'react-native';

export type Palette = {
  bg: string;
  page: string;
  card: string;
  border: string;
  borderStrong: string;
  text: string;
  muted: string;
  placeholder: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  primaryBar: string;
  /** Text and icons drawn on a primary-coloured background. */
  onPrimary: string;
  onPrimaryMuted: string;
  danger: string;
  dangerSoft: string;
  warn: string;
  warnText: string;
  warnSoft: string;
  info: string;
  infoSoft: string;
  skip: string;
  track: string;
  /** Surface colour for inputs and raised elements (white in light mode). */
  white: string;
};

export const LIGHT: Palette = {
  bg: '#EFEBE3',
  page: '#FBFAF7',
  card: '#FFFFFF',
  border: '#E1DBCF',
  borderStrong: '#CFC8BA',
  text: '#1B2430',
  muted: '#55606E',
  placeholder: '#8A929C',
  primary: '#0F6B5C',
  primaryDark: '#0B4F44',
  primarySoft: '#DDF1EC',
  primaryBar: '#2FA58F',
  onPrimary: '#FFFFFF',
  onPrimaryMuted: '#D7F0EA',
  danger: '#8C1D18',
  dangerSoft: '#F8E4E2',
  warn: '#B45309',
  warnText: '#7A3E00',
  warnSoft: '#FBEEDC',
  info: '#2B3A8C',
  infoSoft: '#E6E9F8',
  skip: '#D5D0C4',
  track: '#EEEAE2',
  white: '#FFFFFF',
};

export const DARK: Palette = {
  bg: '#0E1416',
  page: '#131B1E',
  card: '#182226',
  border: '#27343A',
  borderStrong: '#3A4A51',
  text: '#E9EEF0',
  muted: '#A3B1B7',
  placeholder: '#71808A',
  primary: '#2A9D86',
  primaryDark: '#86DCC8',
  primarySoft: '#173A33',
  primaryBar: '#34B39B',
  onPrimary: '#FFFFFF',
  onPrimaryMuted: '#D7F0EA',
  danger: '#F28B82',
  dangerSoft: '#3B1F1D',
  warn: '#E59A3B',
  warnText: '#F4B770',
  warnSoft: '#3A2B16',
  info: '#A8B4F5',
  infoSoft: '#1E2546',
  skip: '#4B565C',
  track: '#253035',
  white: '#1D282D',
};

export type Scheme = 'light' | 'dark';
const PALETTES: Record<Scheme, Palette> = { light: LIGHT, dark: DARK };

let activeScheme: Scheme = 'light';

/** Called by AppThemeProvider before it renders the app. */
export function setActiveScheme(scheme: Scheme): void {
  activeScheme = scheme;
}

export function getActiveScheme(): Scheme {
  return activeScheme;
}

/** The active palette. Read colours at render time (`C.text`), not at module load. */
export const C: Palette = new Proxy({} as Palette, {
  get: (_target, key) => PALETTES[activeScheme][key as keyof Palette],
});

type StyleInput = Parameters<typeof StyleSheet.create>[0];

/** Like StyleSheet.create, but built per colour scheme from the palette passed to `factory`. */
export function themedStyles<S extends StyleInput>(
  factory: (c: Palette) => S & StyleInput,
): Readonly<S> {
  const cache: Partial<Record<Scheme, Readonly<S>>> = {};
  return new Proxy({} as Readonly<S>, {
    get: (_target, key) => {
      const sheet = (cache[activeScheme] ??= StyleSheet.create(factory(PALETTES[activeScheme])));
      return sheet[key as keyof S];
    },
  });
}
