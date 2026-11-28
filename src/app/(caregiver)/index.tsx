import { router } from 'expo-router';
import {
  Activity,
  Bot,
  ChevronRight,
  HeartPulse,
  LogOut,
  Package,
  RefreshCw,
  TriangleExclamationPoint,
  UserPlus,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DoseChart } from '@/components/DoseChart';
import { LinkPatientForm } from '@/components/LinkPatientForm';
import {
  Badge,
  Body,
  Btn,
  C,
  Card,
  Divider,
  ErrorBox,
  H2,
  Loading,
  Notice,
  Row,
  Screen,
  StatCard,
  ThemeToggle,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { usePatientData } from '@/hooks/usePatientData';
import { errorMessage } from '@/services/api';
import { getLinkedPatients, getMyLinks, type LinkSummary } from '@/services/caregiverService';
import { daysLeft, isLowStock } from '@/services/medicineService';
import type { UserProfile } from '@/types';
import { adherence, dailyStats, formatTime, slotsForDay } from '@/utils/schedule';
import { themedStyles } from '@/theme/colors';

const LIVE_POLL_MS = 10_000;

export default function CaregiverDashboardScreen() {
  const { user, logout } = useAuth();
  const [patients, setPatients] = useState<UserProfile[] | null>(null);
  const [pending, setPending] = useState<LinkSummary[]>([]);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadLinks = useCallback(async () => {
    try {
      const [approved, all] = await Promise.all([getLinkedPatients(), getMyLinks()]);
      setPatients(approved);
      setPending(all.filter((l) => l.status === 'PENDING'));
      setLinkError(null);
      setSelectedId((cur) =>
        cur && approved.some((p) => p.id === cur) ? cur : (approved[0]?.id ?? null),
      );
    } catch (err) {
      setLinkError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void loadLinks(), 0);
    const id = setInterval(() => void loadLinks(), LIVE_POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [loadLinks]);

  const patient = patients?.find((p) => p.id === selectedId) ?? null;
  const data = usePatientData(patient?.id, 8, LIVE_POLL_MS);
  const now = useMemo(() => data.updatedAt ?? new Date(), [data.updatedAt]);

  const stats = useMemo(
    () => dailyStats(data.medicines, data.logs, 8, now),
    [data.medicines, data.logs, now],
  );
  const adh = adherence(stats);
  const today = useMemo(
    () => slotsForDay(data.medicines, data.logs, now, now),
    [data.medicines, data.logs, now],
  );
  const missedToday = today.filter((s) => s.state === 'MISSED');
  const low = data.medicines.filter(isLowStock);
  const medName = new Map(data.medicines.map((m) => [m.id, m.name]));
  const activity = [...data.logs]
    .filter((l) => l.status !== 'PENDING')
    .sort((a, b) => (b.takenAt ?? b.scheduledTime).localeCompare(a.takenAt ?? a.scheduledTime))
    .slice(0, 6);

  const askAi = (q: string) =>
    patient && router.push({ pathname: '/assistant', params: { q, patientId: patient.id } });

  return (
    <Screen
      refreshing={data.refreshing}
      onRefresh={() => {
        void loadLinks();
        void data.reload();
      }}
    >
      {/* Header bar */}
      <View style={styles.header}>
        <View style={styles.logo}>
          <HeartPulse size={20} color={C.onPrimary} />
        </View>
        <Text style={styles.headerTitle}>Caregiver view</Text>
        <View style={{ flex: 1 }} />
        {(patients ?? []).map((p) => (
          <Pressable
            key={p.id}
            onPress={() => setSelectedId(p.id)}
            style={[styles.patientChip, p.id === selectedId && styles.patientChipOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: p.id === selectedId }}
          >
            <Text style={[styles.patientChipText, p.id === selectedId && { color: C.onPrimary }]}>
              {p.name}
            </Text>
          </Pressable>
        ))}
        {patient ? <Badge label={`Live · ${formatTime(now)}`} tone="ok" /> : null}
        <Btn
          label="Link"
          icon={UserPlus}
          variant="ghost"
          small
          onPress={() => router.push('/link-patient')}
        />
        <ThemeToggle />
        <Btn label="Log out" icon={LogOut} variant="ghost" small onPress={logout} />
      </View>

      <Body muted>
        Signed in as {user?.name}. Read-only: you can see doses and stock, but only the patient can
        change medicines.
      </Body>

      {linkError ? <ErrorBox message={linkError} onRetry={() => void loadLinks()} /> : null}

      {pending.map((l) => (
        <Notice key={l.id} tone="warn">
          Waiting for {l.counterpartName} to approve your request in their app (Settings →
          Caregivers).
        </Notice>
      ))}

      {patients === null && !linkError ? (
        <Loading />
      ) : patients && patients.length === 0 ? (
        <LinkPatientForm onLinked={() => void loadLinks()} />
      ) : patient ? (
        data.loading ? (
          <Loading label={`Loading ${patient.name}'s data…`} />
        ) : data.error ? (
          <ErrorBox message={data.error} onRetry={() => void data.reload()} />
        ) : (
          <>
            <View style={styles.stats}>
              <StatCard
                label="Adherence, last 8 days"
                value={adh.pct === null ? '—' : `${adh.pct}%`}
                sub={`${adh.taken} taken · ${adh.missed} missed · ${adh.skipped} skipped`}
              />
              <StatCard
                label="Missed today"
                value={String(missedToday.length)}
                sub={
                  missedToday.length
                    ? missedToday.map((s) => `${s.medicine.name}, ${s.time}`).join(' · ')
                    : 'Nothing missed so far'
                }
                {...(missedToday.length ? { tone: 'danger' as const } : {})}
              />
              <StatCard
                label="Low stock"
                value={String(low.length)}
                sub={
                  low.length
                    ? low.map((m) => `${m.name}, about ${daysLeft(m) ?? 0} days left`).join(' · ')
                    : 'All medicines stocked'
                }
                {...(low.length ? { tone: 'warn' as const } : {})}
              />
            </View>

            <Card style={{ gap: 10 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <H2>Doses by day</H2>
                <Btn
                  label="Refresh"
                  icon={RefreshCw}
                  variant="ghost"
                  small
                  onPress={() => void data.reload()}
                />
              </Row>
              {data.medicines.length === 0 ? (
                <Body muted>{patient.name} has not added any medicines yet.</Body>
              ) : (
                <DoseChart stats={stats} />
              )}
            </Card>

            <View style={styles.two}>
              <Card style={[styles.col, { gap: 10 }]}>
                <H2>Needs attention</H2>
                {missedToday.length === 0 && low.length === 0 ? (
                  <Body muted>All good right now.</Body>
                ) : null}
                {missedToday.map((s) => (
                  <View key={s.key} style={styles.attnRow}>
                    <TriangleExclamationPoint size={20} color={C.danger} />
                    <View style={{ flex: 1 }}>
                      <Body bold>
                        {s.medicine.name} {s.medicine.dosage}
                      </Body>
                      <Text style={{ color: C.danger, fontWeight: '700', fontSize: 14 }}>
                        Missed today, {s.time}
                      </Text>
                    </View>
                    <Btn
                      label="Ask AI"
                      variant="outline"
                      small
                      onPress={() => askAi(`What has ${patient.name} missed today?`)}
                    />
                  </View>
                ))}
                {low.map((m) => (
                  <View key={m.id} style={styles.attnRow}>
                    <Package size={20} color={C.warnText} />
                    <View style={{ flex: 1 }}>
                      <Body bold>
                        {m.name} {m.dosage}
                      </Body>
                      <Text style={{ color: C.warnText, fontWeight: '700', fontSize: 14 }}>
                        {m.stock === 0
                          ? 'Out of stock'
                          : `About ${daysLeft(m) ?? 0} days left (${m.stock})`}
                      </Text>
                    </View>
                    <Btn
                      label="Ask AI"
                      variant="outline"
                      small
                      onPress={() => askAi('Which medicines need a refill?')}
                    />
                  </View>
                ))}
              </Card>

              <Card style={[styles.col, { gap: 10 }]}>
                <H2>Activity log</H2>
                {activity.length === 0 ? <Body muted>No dose activity yet.</Body> : null}
                {activity.map((l, i) => (
                  <View key={l.id} style={{ gap: 10 }}>
                    {i > 0 ? <Divider /> : null}
                    <Row gap={8}>
                      <Activity size={16} color={C.muted} />
                      <Body style={{ flex: 1 }}>
                        <Text style={{ fontWeight: '700' }}>
                          {new Date(l.takenAt ?? l.scheduledTime).toLocaleDateString([], {
                            day: 'numeric',
                            month: 'short',
                          })}{' '}
                          {formatTime(l.takenAt ?? l.scheduledTime)}
                        </Text>{' '}
                        · {medName.get(l.medicineId) ?? 'Medicine'} marked {l.status.toLowerCase()}
                      </Body>
                    </Row>
                  </View>
                ))}
              </Card>
            </View>

            <View style={styles.ai}>
              <Bot size={28} color={C.onPrimary} />
              <View style={{ flex: 1, minWidth: 200 }}>
                <Text style={styles.aiTitle}>Ask the AI about {patient.name}</Text>
                <Text style={styles.aiSub}>
                  Summaries are computed by the server from real dose records.
                </Text>
              </View>
              <Btn
                label="How was this week?"
                variant="soft"
                small
                onPress={() => askAi(`How was ${patient.name}'s adherence over the last 7 days?`)}
              />
              <Btn label="Open assistant" variant="soft" small onPress={() => askAi('')} />
            </View>

            <Pressable
              onPress={() =>
                router.push({ pathname: '/patient', params: { patientId: patient.id } })
              }
              style={styles.detailsLink}
              accessibilityRole="button"
            >
              <Body bold style={{ color: C.primary }}>
                See all medicines and stock for {patient.name}
              </Body>
              <ChevronRight size={20} color={C.primary} />
            </Pressable>
          </>
        )
      ) : null}
    </Screen>
  );
}

const styles = themedStyles((C) => ({
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  logo: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: C.text },
  patientChip: {
    borderWidth: 2,
    borderColor: C.borderStrong,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  patientChipOn: { backgroundColor: C.primary, borderColor: C.primary },
  patientChipText: { fontSize: 15, fontWeight: '700', color: C.text },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  two: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  col: { flex: 1, minWidth: 300 },
  attnRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  ai: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.primary,
    borderRadius: 16,
    padding: 16,
  },
  aiTitle: { fontSize: 18, fontWeight: '800', color: C.onPrimary },
  aiSub: { fontSize: 14, color: C.onPrimaryMuted },
  detailsLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
}));
