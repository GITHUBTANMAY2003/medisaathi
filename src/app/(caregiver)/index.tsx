import { router } from 'expo-router';
import { Text } from 'react-native-paper';

import { DataStatus } from '@/components/data-status';
import { PlaceholderButton, PlaceholderScreen } from '@/components/placeholder-screen';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/use-async';
import { getLinkedPatient } from '@/services/caregiverService';

export default function CaregiverDashboardScreen() {
  const { user, logout } = useAuth();
  const caregiverId = user?.id ?? '';
  const patient = useAsync(() => getLinkedPatient(caregiverId), [caregiverId]);

  return (
    <PlaceholderScreen title="Caregiver Dashboard" owner="Member 7">
      <DataStatus
        label="Linked patient"
        loading={patient.loading}
        error={patient.error}
        onRetry={patient.reload}
      >
        <Text variant="headlineSmall">
          {patient.data ? patient.data.name : 'No linked patient yet.'}
        </Text>
      </DataStatus>
      <PlaceholderButton label="Patient Details" onPress={() => router.push('/patient')} />
      <PlaceholderButton label="Link Patient" onPress={() => router.push('/link-patient')} />
      <PlaceholderButton label="Log out" mode="outlined" onPress={logout} />
    </PlaceholderScreen>
  );
}
