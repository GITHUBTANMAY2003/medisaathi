import { router } from 'expo-router';

import { LinkPatientForm } from '@/components/LinkPatientForm';
import { Btn, Screen } from '@/components/ui';

export default function LinkPatientScreen() {
  return (
    <Screen maxWidth={640}>
      <LinkPatientForm />
      <Btn label="Back to dashboard" variant="outline" onPress={() => router.back()} />
    </Screen>
  );
}
