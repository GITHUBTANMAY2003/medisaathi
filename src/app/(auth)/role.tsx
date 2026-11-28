import { router } from 'expo-router';

import { PlaceholderButton, PlaceholderScreen } from '@/components/placeholder-screen';

export default function RoleScreen() {
  return (
    <PlaceholderScreen title="Select Role" owner="Member 2">
      <PlaceholderButton
        label="I am a Patient"
        onPress={() => router.push({ pathname: '/profile', params: { role: 'patient' } })}
      />
      <PlaceholderButton
        label="I am a Caregiver"
        onPress={() => router.push({ pathname: '/profile', params: { role: 'caregiver' } })}
      />
    </PlaceholderScreen>
  );
}
