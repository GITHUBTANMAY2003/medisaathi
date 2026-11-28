import { router } from 'expo-router';

import { PlaceholderButton, PlaceholderScreen } from '@/components/placeholder-screen';

export default function PatientDashboardScreen() {
  return (
    <PlaceholderScreen title="Patient Dashboard" owner="Member 2">
      <PlaceholderButton label="Medicines" onPress={() => router.push('/medicines')} />
      <PlaceholderButton label="AI Assistant" onPress={() => router.push('/assistant')} />
      <PlaceholderButton label="Settings" onPress={() => router.push('/settings')} />
      <PlaceholderButton label="History" onPress={() => router.push('/history')} />
    </PlaceholderScreen>
  );
}
