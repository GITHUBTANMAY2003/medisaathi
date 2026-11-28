import { useTheme } from 'react-native-paper';

/** Stack header and background colours taken from the current Paper theme. */
export function useStackScreenOptions() {
  const theme = useTheme();
  return {
    headerStyle: { backgroundColor: theme.colors.surface },
    headerTintColor: theme.colors.onSurface,
    headerTitleStyle: { fontSize: 22 },
    contentStyle: { backgroundColor: theme.colors.background },
  };
}
