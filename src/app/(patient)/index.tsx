import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DataStatus } from '@/components/data-status';
import { AdherenceCard } from '@/components/patient/adherence-card';
import { AiCompanionCard } from '@/components/patient/ai-companion-card';
import {
  buildTodaySchedule,
  computeTodayProgress,
  formatLocalDate,
  getNextScheduledDose,
  getRefillWarnings,
  getTimeGreeting,
  getTodayLocalRange,
  resolvePatientDisplayName,
} from '@/components/patient/dashboard-utils';
import { GreetingCard } from '@/components/patient/greeting-card';
import { NextDoseCard } from '@/components/patient/next-dose-card';
import { QuickActions, type QuickActionDestination } from '@/components/patient/quick-actions';
import { RefillWarningCard } from '@/components/patient/refill-warning-card';
import { TodayDoseCard } from '@/components/patient/today-dose-card';
import { BRAND_COLORS, getDashboardPalette } from '@/components/patient/welcome-theme';
import { useAuth } from '@/context/AuthContext';
import { useAsync } from '@/hooks/use-async';
import { getDoseHistory } from '@/services/doseService';
import { getMedicines } from '@/services/medicineService';
import { getUserProfile } from '@/services/userService';

const QUICK_ACTION_ROUTES: Record<
  QuickActionDestination,
  '/medicines' | '/history' | '/settings' | '/assistant'
> = {
  medicines: '/medicines',
  history: '/history',
  settings: '/settings',
  assistant: '/assistant',
};

export default function PatientDashboardScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const palette = getDashboardPalette(theme);
  const { user } = useAuth();
  const userId = user?.id ?? '';

  const dashboard = useAsync(async () => {
    if (!userId) {
      return null;
    }
    const now = new Date();
    const [profile, medicines, doseLogs] = await Promise.all([
      getUserProfile(userId),
      getMedicines(userId),
      getDoseHistory(userId, getTodayLocalRange(now)),
    ]);
    return { profile, medicines, doseLogs, loadedAt: now };
  }, [userId]);

  const reload = dashboard.reload;
  const isFirstFocusRef = useRef(true);

  useFocusEffect(
    useCallback(() => {
      if (isFirstFocusRef.current) {
        isFirstFocusRef.current = false;
        return;
      }
      reload();
    }, [reload]),
  );

  const navigateTo = (destination: QuickActionDestination) => {
    router.push(QUICK_ACTION_ROUTES[destination]);
  };

  const referenceTime = dashboard.data?.loadedAt ?? new Date();
  const displayName = resolvePatientDisplayName(user, dashboard.data?.profile ?? null);
  const greeting = getTimeGreeting(referenceTime);
  const dateLabel = formatLocalDate(referenceTime);

  const friendlyError = dashboard.error
    ? new Error('Please check your connection and try again.')
    : null;

  const medicines = dashboard.data?.medicines ?? [];
  const doseLogs = dashboard.data?.doseLogs ?? [];
  const schedule = buildTodaySchedule(medicines, doseLogs, referenceTime);
  const nextDose = getNextScheduledDose(schedule, medicines, referenceTime);
  const progress = computeTodayProgress(schedule.items);
  const refillSummary = getRefillWarnings(medicines);

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: palette.background }]}
      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingTop: 18,
          paddingBottom: Math.max(insets.bottom, 28),
          paddingLeft: Math.max(insets.left, 18),
          paddingRight: Math.max(insets.right, 18),
        },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={dashboard.loading}
          onRefresh={reload}
          tintColor={BRAND_COLORS.primaryTeal}
          colors={[BRAND_COLORS.primaryTeal]}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.innerContainer}>
        <GreetingCard
          dateLabel={dateLabel}
          greeting={greeting}
          patientName={displayName}
          refreshing={dashboard.loading}
          onRefresh={reload}
          onOpenSettings={() => navigateTo('settings')}
        />

        {dashboard.loading || friendlyError || !dashboard.data ? (
          <DataStatus
            label="Today's care summary"
            loading={dashboard.loading}
            error={friendlyError}
            onRetry={reload}
          >
            <View />
          </DataStatus>
        ) : (
          <View style={styles.dataSections}>
            <NextDoseCard nextDose={nextDose} onViewMedicines={() => navigateTo('medicines')} />

            <AdherenceCard progress={progress} />

            <TodayDoseCard
              items={schedule.items}
              hasMedicines={medicines.length > 0}
              onManageMedicines={() => navigateTo('medicines')}
            />

            <RefillWarningCard
              refillSummary={refillSummary}
              onManageMedicines={() => navigateTo('medicines')}
            />
          </View>
        )}

        <AiCompanionCard onOpenAssistant={() => navigateTo('assistant')} />

        <QuickActions onNavigate={navigateTo} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  innerContainer: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    gap: 20,
  },
  dataSections: {
    gap: 20,
  },
});
