import { StatusBar } from 'expo-status-bar';
import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Platform, useColorScheme as useSystemColorScheme } from 'react-native';
import { useColorScheme as useNativeWindColorScheme } from 'nativewind';
import { PaperProvider } from 'react-native-paper';

import { setActiveScheme } from './colors';
import { buildPaperTheme } from './paper-theme';

export type ThemeMode = 'system' | 'light' | 'dark';

type AppThemeContextValue = {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  isDark: boolean;
  /** Switches to the opposite of what is showing now. */
  toggle: () => void;
  largeText: boolean;
  setLargeText: (largeText: boolean) => void;
};

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

const subscribeNoop = () => () => {};
const getTrue = () => true;
const getFalse = () => false;

const STORAGE_KEY = 'medisaathi.theme';

function readSavedMode(): ThemeMode | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === 'light' || v === 'dark' || v === 'system' ? v : null;
  } catch {
    return null;
  }
}

function saveMode(mode: ThemeMode): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // private mode etc.: the choice just is not remembered
  }
}

/**
 * Wraps the app in a React Native Paper provider with light/dark themes and a
 * large-text option, and keeps NativeWind's `dark:` classes in step.
 */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useSystemColorScheme();
  const { setColorScheme } = useNativeWindColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  const [largeText, setLargeText] = useState(false);
  // On web the server renders without knowing the system theme (always light).
  // During hydration this returns false so the first render matches; then true.
  const mounted = useSyncExternalStore(subscribeNoop, getTrue, getFalse);

  useEffect(() => {
    const saved = readSavedMode();
    if (saved) {
      const id = setTimeout(() => setModeState(saved), 0);
      return () => clearTimeout(id);
    }
  }, []);

  const effectiveMode: ThemeMode = mounted ? mode : 'light';
  const isDark =
    effectiveMode === 'system' ? mounted && systemScheme === 'dark' : effectiveMode === 'dark';
  setActiveScheme(isDark ? 'dark' : 'light');

  useEffect(() => {
    setColorScheme(mode);
  }, [mode, setColorScheme]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    saveMode(next);
  }, []);
  const toggle = useCallback(() => setMode(isDark ? 'light' : 'dark'), [isDark, setMode]);

  const theme = useMemo(() => buildPaperTheme(isDark, largeText), [isDark, largeText]);
  const value = useMemo(
    () => ({ mode, setMode, isDark, toggle, largeText, setLargeText }),
    [mode, setMode, isDark, toggle, largeText],
  );

  return (
    <AppThemeContext.Provider value={value}>
      <PaperProvider theme={theme}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        {children}
      </PaperProvider>
    </AppThemeContext.Provider>
  );
}

export function useAppTheme(): AppThemeContextValue {
  const context = useContext(AppThemeContext);
  if (!context) {
    throw new Error('useAppTheme must be used inside AppThemeProvider');
  }
  return context;
}

/**
 * Remounts its children when light/dark changes, so every screen re-reads the palette.
 * Used inside AuthProvider (sign-in state is kept).
 */
export function ThemeRemount({ children }: { children: ReactNode }) {
  const { isDark } = useAppTheme();
  return <Fragment key={isDark ? 'dark' : 'light'}>{children}</Fragment>;
}
