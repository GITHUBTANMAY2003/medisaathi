import { router } from 'expo-router';
import { Text } from 'react-native-paper';

import { DataStatus } from '@/components/data-status';
import { PlaceholderButton, PlaceholderScreen } from '@/components/placeholder-screen';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/use-async';
import { getDoseHistory } from '@/services/doseService';

function todayRange() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  end.setMilliseconds(-1);
  return { from: start.toISOString(), to: end.toISOString() };
}

export default function PatientDashboardScreen() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const doses = useAsync(() => getDoseHistory(userId, todayRange()), [userId]);
  const taken = doses.data?.filter((d) => d.status === 'TAKEN').length ?? 0;

  return (
    <PlaceholderScreen title="Patient Dashboard" owner="Member 2">
      <DataStatus
        label="Today's doses"
        loading={doses.loading}
        error={doses.error}
        onRetry={doses.reload}
      >
        {doses.data?.length ? (
          <Text variant="headlineSmall">
            {doses.data.length} doses today · {taken} taken
          </Text>
        ) : (
          <Text variant="titleLarge">No doses scheduled today.</Text>
        )}
      </DataStatus>
      <PlaceholderButton label="Medicines" onPress={() => router.push('/medicines')} />
      <PlaceholderButton label="AI Assistant" onPress={() => router.push('/assistant')} />
      <PlaceholderButton label="Settings" onPress={() => router.push('/settings')} />
      <PlaceholderButton label="History" onPress={() => router.push('/history')} />
    </PlaceholderScreen>
  );
}
