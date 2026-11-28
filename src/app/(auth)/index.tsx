import { router } from 'expo-router';

import { PlaceholderButton, PlaceholderScreen } from '@/components/placeholder-screen';

export default function WelcomeScreen() {
  return (
    <PlaceholderScreen title="Welcome" owner="Member 2">
      <PlaceholderButton label="Login / Sign up" onPress={() => router.push('/role')} />
    </PlaceholderScreen>
  );
}
