import { C } from './colors';

/** Stack header and background colours (MediSaathi palette). */
export function useStackScreenOptions() {
  return {
    headerStyle: { backgroundColor: C.white },
    headerTintColor: C.text,
    headerTitleStyle: { fontSize: 20, fontWeight: '700' as const },
    headerShadowVisible: false,
    contentStyle: { backgroundColor: C.bg },
  };
}
