import { Stack } from 'expo-router';
import { useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PlaceholderButton, PlaceholderScreen } from '@/components/placeholder-screen';
import { useAuth } from '@/context/AuthContext';
import { useStackScreenOptions } from '@/theme/use-stack-screen-options';

export default function CaregiverLayout() {
  const { caregiverVerified, markCaregiverVerified, logout } = useAuth();
  const screenOptions = useStackScreenOptions();
  const theme = useTheme();

  // Caregiver Authentication step from the handbook's navigation flow.
  // Placeholder: Member 6 provides authenticateCaregiver(); Member 7 calls it here.
  if (!caregiverVerified) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <PlaceholderScreen
          title="Caregiver Authentication"
          owner="Member 7 (uses Member 6's biometrics)"
        >
          <PlaceholderButton label="Continue (placeholder)" onPress={markCaregiverVerified} />
          <PlaceholderButton label="Log out" mode="outlined" onPress={logout} />
        </PlaceholderScreen>
      </SafeAreaView>
    );
  }

  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" options={{ title: 'Caregiver Dashboard' }} />
      <Stack.Screen name="patient" options={{ title: 'Patient Details' }} />
      <Stack.Screen name="link-patient" options={{ title: 'Link Patient' }} />
    </Stack>
  );
}
