import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';
import { useColorScheme as useNativeWindColorScheme } from 'nativewind';
import { PaperProvider } from 'react-native-paper';

import { buildPaperTheme } from './paper-theme';

export type ThemeMode = 'system' | 'light' | 'dark';

type AppThemeContextValue = {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  isDark: boolean;
  largeText: boolean;
  setLargeText: (largeText: boolean) => void;
};

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

const subscribeNoop = () => () => {};
const getTrue = () => true;
const getFalse = () => false;

/**
 * Wraps the app in a React Native Paper provider with light/dark themes and a
 * large-text option, and keeps NativeWind's `dark:` classes in step.
 */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useSystemColorScheme();
  const { setColorScheme } = useNativeWindColorScheme();
  const [mode, setMode] = useState<ThemeMode>('system');
  const [largeText, setLargeText] = useState(false);
  // On web the server renders without knowing the system theme (always light).
  // During hydration this returns false so the first render matches; then true.
  const mounted = useSyncExternalStore(subscribeNoop, getTrue, getFalse);

  const isDark = mode === 'system' ? mounted && systemScheme === 'dark' : mode === 'dark';

  useEffect(() => {
    setColorScheme(mode);
  }, [mode, setColorScheme]);

  const theme = useMemo(() => buildPaperTheme(isDark, largeText), [isDark, largeText]);
  const value = useMemo(
    () => ({ mode, setMode, isDark, largeText, setLargeText }),
    [mode, isDark, largeText],
  );

  return (
    <AppThemeContext.Provider value={value}>
      <PaperProvider theme={theme}>{children}</PaperProvider>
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
