import { useLocalSearchParams } from 'expo-router';

import { PlaceholderButton, PlaceholderScreen } from '@/components/placeholder-screen';
import { useAuth, type UserRole } from '@/context/AuthContext';

export default function ProfileScreen() {
  const { login } = useAuth();
  const params = useLocalSearchParams<{ role?: string }>();
  const role: UserRole = params.role === 'caregiver' ? 'caregiver' : 'patient';

  return (
    <PlaceholderScreen title={`Profile Setup (${role})`} owner="Member 2">
      {/* Mock login: route protection then opens the dashboard for this role. */}
      <PlaceholderButton label="Finish (mock login)" onPress={() => login(role)} />
    </PlaceholderScreen>
  );
}
