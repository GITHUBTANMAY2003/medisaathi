import { router } from 'expo-router';
import {
  Bell,
  Bot,
  Calendar,
  Database,
  LogOut,
  Package,
  Pill,
  Plus,
  Settings,
  Sparkles,
  TriangleExclamationPoint,
  Users,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DoseRow } from '@/components/DoseRow';
import {
  Badge,
  Body,
  Btn,
  C,
  Card,
  ErrorBox,
  H2,
  IconBubble,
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
import {
  approveCaregiver,
  getMyLinks,
  revokeCaregiverLink,
  type LinkSummary,
} from '@/services/caregiverService';
import { seedDemoData } from '@/services/demoDataService';
import { logDose } from '@/services/doseService';
import { daysLeft, isLowStock } from '@/services/medicineService';
import type { DoseStatus } from '@/types';
import { adherence, dailyStats, greeting, slotsForDay, type DoseSlot } from '@/utils/schedule';
import { themedStyles } from '@/theme/colors';

const AI_PROMPTS = [
  'Set up reminders for my medicines',
  "What's my schedule today?",
  'Do I need to refill anything?',
  'How was my week?',
];

export default function PatientDashboardScreen() {
  const { user, logout } = useAuth();
  const patientId = user?.id ?? '';
  const data = usePatientData(patientId, 7);
  const [now, setNow] = useState(() => new Date());
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [links, setLinks] = useState<LinkSummary[]>([]);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const loadLinks = useCallback(async () => {
    try {
      setLinks(await getMyLinks());
    } catch {
      // the dashboard still works without links
    }
  }, []);
  useEffect(() => {
    const first = setTimeout(() => void loadLinks(), 0);
    return () => clearTimeout(first);
  }, [loadLinks]);

  const slots = useMemo(
    () => slotsForDay(data.medicines, data.logs, now, now),
    [data.medicines, data.logs, now],
  );
  const week = useMemo(
    () => adherence(dailyStats(data.medicines, data.logs, 7, now)),
    [data.medicines, data.logs, now],
  );
  const taken = slots.filter((s) => s.state === 'TAKEN').length;
  const low = data.medicines.filter(isLowStock);
  const pendingLinks = links.filter((l) => l.status === 'PENDING');
  const next = slots.find((s) => s.state === 'DUE' || s.state === 'UPCOMING');

  async function mark(slot: DoseSlot, status: DoseStatus) {
    setBusyKey(slot.key);
    setActionError(null);
    try {
      const saved = await logDose({
        userId: patientId,
        medicineId: slot.medicine.id,
        scheduledTime: slot.scheduledAt.toISOString(),
        status,
      });
      data.upsertLog(saved);
      if (typeof saved.stock === 'number') {
        data.setMedicines((meds) =>
          meds.map((m) => (m.id === slot.medicine.id ? { ...m, stock: saved.stock } : m)),
        );
      }
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusyKey(null);
    }
  }

  async function seed() {
    setSeeding(true);
    setActionError(null);
    try {
      await seedDemoData(patientId);
      await data.reload();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setSeeding(false);
    }
  }

  async function decideLink(link: LinkSummary, approve: boolean) {
    setBusyKey(link.id);
    try {
      if (approve) await approveCaregiver(link.id);
      else await revokeCaregiverLink(link.id);
      await loadLinks();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusyKey(null);
    }
  }

  const firstName = user?.name.split(' ')[0] ?? '';

  return (
    <Screen refreshing={data.refreshing} onRefresh={() => void data.reload()}>
      {/* Top bar */}
      <Row style={{ justifyContent: 'space-between' }} wrap>
        <View style={{ gap: 2 }}>
          <Text style={styles.greet}>
            {greeting(now)}, {firstName}
          </Text>
          <Body muted>
            {now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}
          </Body>
        </View>
        <Row gap={8} wrap>
          <Btn
            label="Medicines"
            icon={Pill}
            variant="outline"
            small
            onPress={() => router.push('/medicines')}
          />
          <Btn
            label="History"
            icon={Calendar}
            variant="outline"
            small
            onPress={() => router.push('/history')}
          />
          <Btn
            label="Settings"
            icon={Settings}
            variant="outline"
            small
            onPress={() => router.push('/settings')}
          />
          <ThemeToggle />
          <Btn label="Log out" icon={LogOut} variant="ghost" small onPress={logout} />
        </Row>
      </Row>

      {/* AI assistant */}
      <View style={styles.ai}>
        <Row gap={14}>
          <View style={styles.aiIcon}>
            <Bot size={30} color={C.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.aiTitle}>MediSaathi AI Assistant</Text>
            <Text style={styles.aiSub}>
              Ask in plain words. It reads your saved medicines and drafts plans you approve.
            </Text>
          </View>
        </Row>
        <View style={styles.chips}>
          {AI_PROMPTS.map((q) => (
            <Pressable
              key={q}
              onPress={() => router.push({ pathname: '/assistant', params: { q } })}
              style={({ pressed }) => [styles.chip, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
            >
              <Sparkles size={16} color={C.primaryDark} />
              <Text style={styles.chipText}>{q}</Text>
            </Pressable>
          ))}
        </View>
        <Btn
          label="Open assistant"
          icon={Bot}
          variant="soft"
          onPress={() => router.push('/assistant')}
          style={{ alignSelf: 'flex-start' }}
        />
      </View>

      {actionError ? <Notice tone="danger">{actionError}</Notice> : null}

      {pendingLinks.map((link) => (
        <Card key={link.id} borderColor={C.info} style={{ gap: 10 }}>
          <Row gap={10}>
            <IconBubble icon={Users} tone="info" />
            <View style={{ flex: 1 }}>
              <H2>{link.counterpartName} wants to be your caregiver</H2>
              <Body muted>
                They will be able to see your medicines and doses. They cannot change anything.
              </Body>
            </View>
          </Row>
          <Row wrap>
            <Btn
              label="Approve"
              loading={busyKey === link.id}
              onPress={() => void decideLink(link, true)}
            />
            <Btn
              label="Decline"
              variant="danger"
              disabled={busyKey === link.id}
              onPress={() => void decideLink(link, false)}
            />
          </Row>
        </Card>
      ))}

      {data.loading ? (
        <Loading label="Loading your medicines…" />
      ) : data.error ? (
        <ErrorBox message={data.error} onRetry={() => void data.reload()} />
      ) : data.medicines.length === 0 ? (
        <Card style={{ gap: 12, alignItems: 'flex-start' }}>
          <IconBubble icon={Pill} size={56} />
          <H2>No medicines yet</H2>
          <Body muted>
            Add your medicines and their times. Then ask the assistant to set up reminders.
          </Body>
          <Row wrap>
            <Btn label="Add a medicine" icon={Plus} onPress={() => router.push('/medicines')} />
            <Btn
              label="Load a sample week (demo)"
              icon={Database}
              variant="outline"
              loading={seeding}
              onPress={() => void seed()}
            />
          </Row>
        </Card>
      ) : (
        <>
          <View style={styles.stats}>
            <StatCard label="Today" value={`${taken}/${slots.length}`} sub="doses taken" />
            <StatCard
              label="Adherence, last 7 days"
              value={week.pct === null ? '—' : `${week.pct}%`}
              sub={`${week.taken} taken · ${week.missed} missed · ${week.skipped} skipped`}
            />
            <StatCard
              label="Low stock"
              value={String(low.length)}
              sub={low.length ? low.map((m) => m.name).join(', ') : 'All medicines stocked'}
              {...(low.length ? { tone: 'warn' as const } : {})}
            />
          </View>

          {next ? (
            <Notice tone="ok">
              Next: {next.medicine.name} {next.medicine.dosage} at {next.time}
            </Notice>
          ) : null}

          <Card style={{ gap: 10 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <H2>Today&apos;s doses</H2>
              <Badge
                label={`${taken} of ${slots.length} taken`}
                tone={taken === slots.length ? 'ok' : 'neutral'}
              />
            </Row>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${slots.length ? Math.round((taken / slots.length) * 100) : 0}%` },
                ]}
              />
            </View>
            {slots.map((slot) => (
              <DoseRow
                key={slot.key}
                slot={slot}
                busy={busyKey === slot.key}
                onTake={() => void mark(slot, 'TAKEN')}
                onSkip={() => void mark(slot, 'SKIPPED')}
                onUndo={() => void mark(slot, 'PENDING')}
              />
            ))}
          </Card>

          {low.length ? (
            <Card borderColor={C.warn} style={{ gap: 10 }}>
              <Row gap={10}>
                <IconBubble icon={TriangleExclamationPoint} tone="warn" />
                <H2>Running low</H2>
              </Row>
              {low.map((m) => (
                <Row key={m.id} style={{ justifyContent: 'space-between' }} wrap>
                  <Row gap={8}>
                    <Package size={18} color={C.warnText} />
                    <Body bold>{m.name}</Body>
                  </Row>
                  <Body style={{ color: C.warnText }}>
                    {m.stock} left{daysLeft(m) !== null ? ` · about ${daysLeft(m)} days` : ''}
                  </Body>
                </Row>
              ))}
              <Btn
                label="Ask the assistant about refills"
                icon={Bell}
                variant="outline"
                small
                style={{ alignSelf: 'flex-start' }}
                onPress={() =>
                  router.push({
                    pathname: '/assistant',
                    params: { q: 'Do I need to refill any medicines?' },
                  })
                }
              />
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = themedStyles((C) => ({
  greet: { fontSize: 28, fontWeight: '800', color: C.text },
  ai: {
    backgroundColor: C.primary,
    borderRadius: 20,
    padding: 20,
    gap: 14,
  },
  aiIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: C.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiTitle: { fontSize: 22, fontWeight: '800', color: C.onPrimary },
  aiSub: { fontSize: 15, color: C.onPrimaryMuted, lineHeight: 21 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 20,
  },
  chipText: { fontSize: 15, fontWeight: '700', color: C.primaryDark },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  progressTrack: { height: 10, borderRadius: 5, backgroundColor: C.track, overflow: 'hidden' },
  progressFill: { height: 10, backgroundColor: C.primaryBar, borderRadius: 5 },
}));
