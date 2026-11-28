import '../global.css';

import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppThemeProvider } from '@/theme/app-theme-provider';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <Stack />
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}
