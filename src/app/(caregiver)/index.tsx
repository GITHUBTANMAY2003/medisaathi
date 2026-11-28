import { router } from 'expo-router';

import { PlaceholderButton, PlaceholderScreen } from '@/components/placeholder-screen';
import { useAuth } from '@/context/AuthContext';

export default function CaregiverDashboardScreen() {
  const { logout } = useAuth();
  return (
    <PlaceholderScreen title="Caregiver Dashboard" owner="Member 7">
      <PlaceholderButton label="Patient Details" onPress={() => router.push('/patient')} />
      <PlaceholderButton label="Link Patient" onPress={() => router.push('/link-patient')} />
      <PlaceholderButton label="Log out" mode="outlined" onPress={logout} />
    </PlaceholderScreen>
  );
}
