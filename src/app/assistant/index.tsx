/**
 * AI Assistant (Member 5). Chat with the backend agent (Gemini behind /api/agent/chat).
 * The agent reads real data through server tools and can only PROPOSE a reminder plan;
 * the person approves or rejects it here. Works for patients and approved caregivers.
 */
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { Bot, Send, Sparkles, Square, User } from 'lucide-react-native';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { ActionCard, type ActionState } from '@/components/assistant/ActionCard';
import { VoiceInputButton } from '@/components/VoiceInputButton';
import { Badge, Btn, C, Notice, Row } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import {
  agentErrorText,
  approveAgentAction,
  rejectAgentAction,
  sendAgentMessage,
  type AgentResponse,
} from '@/services/agentService';
import { getMedicines } from '@/services/medicineService';
import { scheduleMedicineReminder } from '@/services/notificationService';
import { themedStyles } from '@/theme/colors';

type ChatItem =
  | { id: string; role: 'user'; text: string }
  | { id: string; role: 'assistant'; text: string; response?: AgentResponse }
  | { id: string; role: 'error'; text: string; retry?: string };

const PATIENT_PROMPTS = [
  'Set up reminders for my medicines',
  "What's my schedule today?",
  'Do I need to refill anything?',
  'How was my adherence this week?',
];
const CAREGIVER_PROMPTS = [
  'How was the adherence over the last 7 days?',
  'What is left to take today?',
  'Which medicines need a refill?',
  'Organise reminders for their medicines',
];

let seq = 0;
const nextId = () => `m${Date.now()}_${(seq += 1)}`;

export default function AssistantScreen() {
  const { user, role } = useAuth();
  const params = useLocalSearchParams<{ q?: string; patientId?: string }>();
  const navigation = useNavigation();
  const patientId = role === 'caregiver' ? params.patientId : undefined;

  const [items, setItems] = useState<ChatItem[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [actions, setActions] = useState<Record<string, ActionState>>({});
  const conversationId = useRef<string | undefined>(undefined);
  const abort = useRef<AbortController | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const autoSent = useRef(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: role === 'caregiver' ? 'Assistant · caregiver' : 'MediSaathi Assistant',
    });
  }, [navigation, role]);

  useEffect(() => {
    if (!sending) return;
    setElapsed(0);
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [sending]);

  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [items, sending]);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || sending) return;
      setInput('');
      setItems((prev) => [...prev, { id: nextId(), role: 'user', text }]);
      setSending(true);
      const controller = new AbortController();
      abort.current = controller;
      try {
        const res = await sendAgentMessage(text, {
          ...(conversationId.current ? { conversationId: conversationId.current } : {}),
          ...(patientId ? { patientId } : {}),
          signal: controller.signal,
        });
        conversationId.current = res.conversationId;
        const newActions: Record<string, ActionState> = {};
        for (const a of res.actions) newActions[a.actionId] = { status: a.status };
        setActions((prev) => ({ ...prev, ...newActions }));
        setItems((prev) => [
          ...prev,
          { id: nextId(), role: 'assistant', text: res.message, response: res },
        ]);
      } catch (err) {
        const cancelled = (err as { name?: string })?.name === 'AbortError';
        setItems((prev) => [
          ...prev,
          cancelled
            ? { id: nextId(), role: 'error', text: 'Stopped.' }
            : { id: nextId(), role: 'error', text: agentErrorText(err), retry: text },
        ]);
      } finally {
        abort.current = null;
        setSending(false);
      }
    },
    [sending, patientId],
  );

  // Opened from a suggestion chip on a dashboard: send that question straight away.
  useEffect(() => {
    if (!autoSent.current && params.q && params.q.trim()) {
      autoSent.current = true;
      void send(params.q);
    }
  }, [params.q, send]);

  const decide = useCallback(
    async (actionId: string, approve: boolean) => {
      setActions((prev) => ({
        ...prev,
        [actionId]: { ...prev[actionId]!, busy: approve ? 'approve' : 'reject', error: undefined },
      }));
      try {
        const res = approve
          ? await approveAgentAction(actionId)
          : await rejectAgentAction(actionId);
        let deviceNote: string | undefined;
        if (approve && res.result) {
          deviceNote = await scheduleOnThisDevice(
            res.result,
            role === 'patient' ? user?.id : undefined,
          );
        }
        setActions((prev) => ({
          ...prev,
          [actionId]: {
            status: res.action.status,
            ...(res.result ? { result: res.result } : {}),
            ...(deviceNote ? { deviceNote } : {}),
          },
        }));
      } catch (err) {
        setActions((prev) => ({
          ...prev,
          [actionId]: { ...prev[actionId]!, busy: undefined, error: agentErrorText(err) },
        }));
      }
    },
    [role, user?.id],
  );

  const prompts = role === 'caregiver' ? CAREGIVER_PROMPTS : PATIENT_PROMPTS;

  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <ScrollView
        ref={scroll}
        style={styles.fill}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.inner}>
          <View style={styles.welcome}>
            <View style={styles.botIcon}>
              <Bot size={30} color={C.onPrimary} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.welcomeTitle}>
                Namaste{user ? `, ${user.name.split(' ')[0]}` : ''}!
              </Text>
              <Text style={styles.welcomeText}>
                I can read {role === 'caregiver' ? 'your patient’s' : 'your'} saved medicines and
                dose records, summarise adherence, check refills and draft a reminder plan. I never
                change anything without your approval, and I am not a doctor.
              </Text>
            </View>
          </View>

          {items.length === 0 ? (
            <View style={styles.chips}>
              {prompts.map((p) => (
                <Pressable
                  key={p}
                  onPress={() => void send(p)}
                  style={({ pressed }) => [styles.chip, pressed && { opacity: 0.8 }]}
                  accessibilityRole="button"
                >
                  <Sparkles size={16} color={C.primaryDark} />
                  <Text style={styles.chipText}>{p}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {items.map((item) =>
            item.role === 'user' ? (
              <View key={item.id} style={[styles.bubbleRow, { justifyContent: 'flex-end' }]}>
                <View style={[styles.bubble, styles.userBubble]}>
                  <Text style={styles.userText}>{item.text}</Text>
                </View>
                <View style={styles.avatarUser}>
                  <User size={18} color={C.primaryDark} />
                </View>
              </View>
            ) : item.role === 'error' ? (
              <View key={item.id} style={{ gap: 8 }}>
                <Notice tone="danger">{item.text}</Notice>
                {item.retry ? (
                  <Btn
                    label="Try again"
                    variant="outline"
                    small
                    style={{ alignSelf: 'flex-start' }}
                    onPress={() => void send(item.retry!)}
                  />
                ) : null}
              </View>
            ) : (
              <View key={item.id} style={styles.bubbleRow}>
                <View style={styles.avatarBot}>
                  <Bot size={18} color={C.onPrimary} />
                </View>
                <View style={[styles.bubble, styles.botBubble]}>
                  <RichText text={item.text} />
                  {item.response?.summary ? <SummaryChips response={item.response} /> : null}
                  {item.response?.warnings
                    .filter((w) => w !== item.response?.pendingAction?.disclaimer)
                    .map((w) => (
                      <Notice key={w} tone="warn">
                        {w}
                      </Notice>
                    ))}
                  {item.response?.actions.map((a) => (
                    <ActionCard
                      key={a.actionId}
                      action={a}
                      {...(item.response?.reason ? { reason: item.response.reason } : {})}
                      state={actions[a.actionId] ?? { status: a.status }}
                      onApprove={() => void decide(a.actionId, true)}
                      onReject={() => void decide(a.actionId, false)}
                    />
                  ))}
                  {item.response?.toolsUsed?.length ? (
                    <Text style={styles.tools}>
                      Checked: {item.response.toolsUsed.map(toolLabel).join(', ')}
                    </Text>
                  ) : null}
                </View>
              </View>
            ),
          )}

          {sending ? (
            <View style={styles.bubbleRow}>
              <View style={styles.avatarBot}>
                <Bot size={18} color={C.onPrimary} />
              </View>
              <View style={[styles.bubble, styles.botBubble, styles.thinking]}>
                <ActivityIndicator color={C.primary} />
                <Text style={{ fontSize: 16, color: C.text, fontWeight: '700' }}>
                  Thinking… {elapsed}s
                </Text>
                <Btn
                  label="Stop"
                  icon={Square}
                  variant="ghost"
                  small
                  onPress={() => abort.current?.abort()}
                />
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View style={styles.composerWrap}>
        <View style={styles.composer}>
          <Row gap={10} style={{ alignItems: 'flex-end' }}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Ask about medicines, doses or refills…"
              placeholderTextColor={C.placeholder}
              style={styles.input}
              multiline
              maxLength={1000}
              accessibilityLabel="Message to the assistant"
              onKeyPress={(e) => {
                const ne = e.nativeEvent as { key: string; shiftKey?: boolean };
                if (Platform.OS === 'web' && ne.key === 'Enter' && !ne.shiftKey) {
                  (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                  void send(input);
                }
              }}
            />
            <Btn
              label="Send"
              icon={Send}
              disabled={!input.trim() || sending}
              onPress={() => void send(input)}
            />
          </Row>
          <Row wrap gap={8} style={{ justifyContent: 'space-between' }}>
            <View style={{ flexGrow: 1, minWidth: 220 }}>
              <VoiceInputButton
                onTranscript={(t) => setInput((cur) => (cur ? `${cur} ${t}` : t))}
                disabled={sending}
              />
            </View>
            {items.length > 0 ? (
              <Btn
                label="New chat"
                variant="ghost"
                small
                onPress={() => {
                  conversationId.current = undefined;
                  setItems([]);
                }}
              />
            ) : null}
          </Row>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** After approval on the patient's own phone, schedule the approved times as local reminders. */
async function scheduleOnThisDevice(
  result: NonNullable<Awaited<ReturnType<typeof approveAgentAction>>['result']>,
  patientId: string | undefined,
): Promise<string> {
  if (!patientId || result.requiresPatientDeviceSync) {
    return 'The plan is saved. Reminders will ring on the patient’s phone.';
  }
  if (Platform.OS === 'web') {
    return 'Plan saved. Phone reminders ring in the MediSaathi Android app.';
  }
  try {
    const meds = await getMedicines(patientId);
    let count = 0;
    for (const r of result.reminders) {
      const med = meds.find((m) => m.id === r.medicineId);
      if (!med) continue;
      const res = await scheduleMedicineReminder({ ...med, prescribedTimes: r.times });
      if (res.success) count += res.notificationIds.length;
    }
    return count > 0
      ? `${count} daily reminder${count === 1 ? '' : 's'} set on this phone.`
      : 'Plan saved. Allow notifications to get reminders on this phone.';
  } catch {
    return 'Plan saved. Reminders could not be set on this phone.';
  }
}

function toolLabel(tool: string): string {
  return (
    (
      {
        get_my_medicines: 'medicines',
        get_today_schedule: 'today’s schedule',
        get_adherence_summary: 'adherence',
        get_refill_status: 'stock',
        propose_reminder_plan: 'reminder draft',
      } as Record<string, string>
    )[tool] ?? tool
  );
}

function SummaryChips({ response }: { response: AgentResponse }) {
  const s = response.summary!;
  const chips: { label: string; tone: 'ok' | 'warn' | 'danger' | 'info' }[] = [];
  if (s.today?.totals) {
    const t = s.today.totals;
    chips.push({ label: `Today: ${t.TAKEN ?? 0} taken`, tone: 'ok' });
    if (t.UPCOMING) chips.push({ label: `${t.UPCOMING} upcoming`, tone: 'info' });
    if (t.UNCONFIRMED) chips.push({ label: `${t.UNCONFIRMED} not confirmed`, tone: 'warn' });
    if (t.RECORDED_MISSED) chips.push({ label: `${t.RECORDED_MISSED} missed`, tone: 'danger' });
  }
  if (s.adherence) {
    const rate = s.adherence.confirmedRate;
    chips.push({
      label: `${s.adherence.period === 'last_7_days' ? '7-day' : 'Today'} adherence: ${typeof rate === 'number' ? `${Math.round(rate * 100)}%` : '—'}`,
      tone: 'ok',
    });
  }
  for (const r of s.refill?.needsAttention ?? []) {
    chips.push({
      label: `${r.medicineName}: ${r.state === 'OUT' ? 'out of stock' : r.state === 'LOW' ? `low (${r.stock})` : r.state.toLowerCase().replace(/_/g, ' ')}`,
      tone: r.state === 'OUT' ? 'danger' : 'warn',
    });
  }
  if (chips.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {chips.map((c) => (
        <Badge key={c.label} label={c.label} tone={c.tone} />
      ))}
    </View>
  );
}

/** Minimal markdown: **bold** and bullet lines. */
function RichText({ text }: { text: string }) {
  const lines = text.split(/\n+/).filter((l) => l.trim().length > 0);
  return (
    <View style={{ gap: 6 }}>
      {lines.map((line, i) => {
        const bullet = /^\s*([*-]|\d+\.)\s+/.test(line);
        const clean = line.replace(/^\s*[*-]\s+/, '').replace(/^#+\s*/, '');
        const parts = clean.split('**');
        return (
          <Text key={i} style={styles.botText}>
            {bullet ? '•  ' : ''}
            {parts.map((p, j) =>
              j % 2 === 1 ? (
                <Text key={j} style={{ fontWeight: '800' }}>
                  {p}
                </Text>
              ) : (
                p
              ),
            )}
          </Text>
        );
      })}
    </View>
  );
}

const styles = themedStyles((C) => ({
  fill: { flex: 1, backgroundColor: C.bg },
  list: { flexGrow: 1, alignItems: 'center', paddingBottom: 16 },
  inner: { width: '100%', maxWidth: 860, padding: 16, gap: 14 },
  welcome: {
    flexDirection: 'row',
    gap: 14,
    backgroundColor: C.primary,
    borderRadius: 18,
    padding: 16,
  },
  botIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: C.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  welcomeTitle: { fontSize: 20, fontWeight: '800', color: C.onPrimary },
  welcomeText: { fontSize: 15, lineHeight: 21, color: C.onPrimaryMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.white,
    borderWidth: 2,
    borderColor: C.primarySoft,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 22,
  },
  chipText: { fontSize: 15, fontWeight: '700', color: C.primaryDark },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  bubble: { borderRadius: 16, padding: 14, gap: 10, maxWidth: '88%' },
  userBubble: { backgroundColor: C.primary, borderTopRightRadius: 4 },
  botBubble: {
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.border,
    borderTopLeftRadius: 4,
    flexShrink: 1,
  },
  userText: { fontSize: 17, color: C.onPrimary, lineHeight: 24 },
  botText: { fontSize: 17, color: C.text, lineHeight: 25 },
  avatarBot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarUser: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tools: { fontSize: 13, color: C.muted },
  composerWrap: {
    borderTopWidth: 1,
    borderTopColor: C.border,
    backgroundColor: C.white,
    alignItems: 'center',
  },
  composer: { width: '100%', maxWidth: 860, padding: 12, gap: 10 },
  input: {
    flex: 1,
    minHeight: 52,
    maxHeight: 140,
    borderWidth: 2,
    borderColor: C.borderStrong,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingTop: 13,
    paddingBottom: 13,
    fontSize: 17,
    color: C.text,
    backgroundColor: C.white,
  },
}));
