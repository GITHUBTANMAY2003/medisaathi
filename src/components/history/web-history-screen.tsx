import { useMemo } from 'react';
import { View } from 'react-native';

import { DoseChart } from '@/components/DoseChart';
import { DoseRow } from '@/components/DoseRow';
import { Body, Card, ErrorBox, H2, Loading, Notice, Row, Screen, StatCard } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { usePatientData } from '@/hooks/usePatientData';
import {
  adherence,
  addDays,
  dailyStats,
  medicineStartDays,
  slotsForDay,
  startOfDay,
} from '@/utils/schedule';

const DAYS = 14;

/**
 * The History page: last 14 days of doses for the signed-in patient (or a given patient for an
 * approved caregiver). Served at /web/history and by (patient)/history. Owner: Member 7.
 */
export function WebHistoryScreen({ patientId }: { patientId?: string }) {
  const { user, role } = useAuth();
  const id = patientId ?? (role === 'patient' ? user?.id : undefined);
  const data = usePatientData(id, DAYS);
  const now = useMemo(() => new Date(), []);

  const stats = useMemo(() => dailyStats(data.medicines, data.logs, DAYS, now), [data, now]);
  const week = adherence(stats.slice(-7));
  const all = adherence(stats);
  const starts = useMemo(() => medicineStartDays(data.medicines, data.logs, now), [data, now]);

  if (!id) {
    return (
      <Screen>
        <Notice tone="info">Sign in as a patient to see your history.</Notice>
      </Screen>
    );
  }

  return (
    <Screen refreshing={data.refreshing} onRefresh={() => void data.reload()} maxWidth={960}>
      {data.loading ? (
        <Loading label="Loading history…" />
      ) : data.error ? (
        <ErrorBox message={data.error} onRetry={() => void data.reload()} />
      ) : (
        <>
          <Row wrap gap={16}>
            <StatCard
              label="Last 7 days"
              value={week.pct === null ? '—' : `${week.pct}%`}
              sub={`${week.taken} taken · ${week.missed} missed · ${week.skipped} skipped`}
            />
            <StatCard
              label="Last 14 days"
              value={all.pct === null ? '—' : `${all.pct}%`}
              sub={`${all.taken} taken · ${all.missed} missed · ${all.skipped} skipped`}
            />
          </Row>
          <Card style={{ gap: 10 }}>
            <H2>Doses by day</H2>
            <DoseChart stats={stats} />
          </Card>
          {Array.from({ length: DAYS }, (_, i) => addDays(startOfDay(now), -i)).map((day) => {
            const slots = slotsForDay(data.medicines, data.logs, day, now, starts);
            if (slots.length === 0) return null;
            return (
              <Card key={day.toISOString()} style={{ gap: 8 }}>
                <H2>
                  {day.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })}
                </H2>
                <View style={{ gap: 8 }}>
                  {slots.map((s) => (
                    <DoseRow key={s.key} slot={s} />
                  ))}
                </View>
              </Card>
            );
          })}
          <Body muted>
            Missed = recorded as missed, or not confirmed within an hour of the scheduled time.
          </Body>
        </>
      )}
    </Screen>
  );
}
