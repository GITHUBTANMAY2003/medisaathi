import { useLocalSearchParams } from 'expo-router';
import { Clock, Package, Pencil, Pill, Plus, Trash, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import {
  Badge,
  Body,
  Btn,
  C,
  Card,
  ErrorBox,
  Field,
  H2,
  IconBubble,
  Loading,
  Notice,
  Row,
  Screen,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { usePatientData } from '@/hooks/usePatientData';
import { errorMessage } from '@/services/api';
import {
  addMedicine,
  daysLeft,
  deleteMedicine,
  isLowStock,
  updateMedicine,
} from '@/services/medicineService';
import type { Medicine } from '@/types';
import { formatHHmm } from '@/utils/schedule';
import { themedStyles } from '@/theme/colors';

const FREQUENCIES = ['Once daily', 'Twice daily', 'Three times daily', 'Every night', 'As needed'];
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

type Draft = {
  name: string;
  dosage: string;
  frequency: string;
  times: string[];
  newTime: string;
  stock: string;
  refillThreshold: string;
  instructions: string;
};

const EMPTY: Draft = {
  name: '',
  dosage: '',
  frequency: 'Once daily',
  times: ['08:00'],
  newTime: '',
  stock: '30',
  refillThreshold: '7',
  instructions: '',
};

function toDraft(m: Medicine): Draft {
  return {
    name: m.name,
    dosage: m.dosage,
    frequency: m.frequency,
    times: [...m.prescribedTimes],
    newTime: '',
    stock: String(m.stock ?? 0),
    refillThreshold: m.refillThreshold !== undefined ? String(m.refillThreshold) : '',
    instructions: m.instructions ?? '',
  };
}

/** Accepts "8", "8:5", "830", "08:30" and returns "HH:mm", or null. */
function normalizeTime(raw: string): string | null {
  const t = raw.trim();
  let h: number;
  let m = 0;
  if (/^\d{1,2}$/.test(t)) h = Number(t);
  else if (/^\d{3,4}$/.test(t)) {
    h = Number(t.slice(0, -2));
    m = Number(t.slice(-2));
  } else {
    const match = /^(\d{1,2})[:.](\d{1,2})$/.exec(t);
    if (!match) return null;
    h = Number(match[1]);
    m = Number(match[2]);
  }
  const out = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  return TIME_RE.test(out) ? out : null;
}

export default function MedicinesScreen() {
  const { user } = useAuth();
  const params = useLocalSearchParams<{ medicineId?: string }>();
  const data = usePatientData(user?.id, 1);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  function startNew() {
    setDraft(EMPTY);
    setEditing('new');
    setFormError(null);
  }

  function startEdit(m: Medicine) {
    setDraft(toDraft(m));
    setEditing(m.id);
    setFormError(null);
  }

  function addTime() {
    const t = normalizeTime(draft.newTime);
    if (!t) {
      setFormError('Enter a time like 08:00 or 20:30 (24-hour).');
      return;
    }
    setFormError(null);
    set({ times: Array.from(new Set([...draft.times, t])).sort(), newTime: '' });
  }

  async function save() {
    const stock = Number(draft.stock);
    const threshold =
      draft.refillThreshold.trim() === '' ? undefined : Number(draft.refillThreshold);
    if (!draft.name.trim() || !draft.dosage.trim())
      return setFormError('Name and dose are required.');
    if (draft.times.length === 0) return setFormError('Add at least one time.');
    if (!Number.isInteger(stock) || stock < 0) return setFormError('Stock must be a whole number.');
    if (threshold !== undefined && (!Number.isInteger(threshold) || threshold < 0))
      return setFormError('Refill level must be a whole number.');

    setSaving(true);
    setFormError(null);
    try {
      const fields = {
        name: draft.name,
        dosage: draft.dosage,
        frequency: draft.frequency || 'Once daily',
        prescribedTimes: draft.times,
        stock,
        ...(threshold !== undefined ? { refillThreshold: threshold } : {}),
        ...(draft.instructions.trim() ? { instructions: draft.instructions } : {}),
      };
      if (editing === 'new') {
        await addMedicine({ ...fields, userId: user!.id, active: true });
        setMessage(`${draft.name} added. Ask the assistant to set up reminders for it.`);
      } else if (editing) {
        await updateMedicine(editing, {
          ...fields,
          ...(draft.instructions.trim() === '' ? { instructions: '' } : {}),
        });
        setMessage(`${draft.name} updated.`);
      }
      setEditing(null);
      await data.reload();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove(m: Medicine) {
    if (confirmDelete !== m.id) {
      setConfirmDelete(m.id);
      return;
    }
    setConfirmDelete(null);
    try {
      await deleteMedicine(m.id);
      setMessage(`${m.name} removed.`);
      await data.reload();
    } catch (err) {
      setMessage(errorMessage(err));
    }
  }

  const form = (
    <Card style={{ gap: 14 }} borderColor={C.primary}>
      <Row style={{ justifyContent: 'space-between' }}>
        <H2>{editing === 'new' ? 'Add a medicine' : 'Edit medicine'}</H2>
        <Btn label="Cancel" icon={X} variant="ghost" small onPress={() => setEditing(null)} />
      </Row>
      <View style={styles.grid}>
        <View style={styles.cell}>
          <Field
            label="Medicine name"
            value={draft.name}
            onChangeText={(name) => set({ name })}
            placeholder="e.g. Metformin"
          />
        </View>
        <View style={styles.cell}>
          <Field
            label="Dose"
            value={draft.dosage}
            onChangeText={(dosage) => set({ dosage })}
            placeholder="e.g. 500 mg tablet"
          />
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={styles.label}>How often</Text>
        <Row wrap gap={8}>
          {FREQUENCIES.map((f) => (
            <Pressable
              key={f}
              onPress={() => set({ frequency: f })}
              style={[styles.choice, draft.frequency === f && styles.choiceOn]}
              accessibilityRole="button"
              accessibilityState={{ selected: draft.frequency === f }}
            >
              <Text style={[styles.choiceText, draft.frequency === f && { color: C.onPrimary }]}>
                {f}
              </Text>
            </Pressable>
          ))}
        </Row>
      </View>
      <View style={{ gap: 6 }}>
        <Text style={styles.label}>Times (24-hour, as prescribed)</Text>
        <Row wrap gap={8}>
          {draft.times.map((t) => (
            <Pressable
              key={t}
              onPress={() => set({ times: draft.times.filter((x) => x !== t) })}
              style={styles.timeChip}
              accessibilityLabel={`Remove ${t}`}
            >
              <Clock size={15} color={C.primaryDark} />
              <Text style={styles.timeChipText}>{t}</Text>
              <X size={15} color={C.primaryDark} />
            </Pressable>
          ))}
        </Row>
        <Row gap={8}>
          <View style={{ flex: 1, maxWidth: 200 }}>
            <Field
              label="Add a time"
              value={draft.newTime}
              onChangeText={(newTime) => set({ newTime })}
              placeholder="20:00"
              onSubmitEditing={addTime}
            />
          </View>
          <Btn
            label="Add time"
            icon={Plus}
            variant="outline"
            small
            onPress={addTime}
            style={{ marginTop: 26 }}
          />
        </Row>
      </View>
      <View style={styles.grid}>
        <View style={styles.cell}>
          <Field
            label="Stock (tablets or ml left)"
            value={draft.stock}
            onChangeText={(stock) => set({ stock })}
            keyboardType="number-pad"
          />
        </View>
        <View style={styles.cell}>
          <Field
            label="Refill alert at"
            value={draft.refillThreshold}
            onChangeText={(refillThreshold) => set({ refillThreshold })}
            keyboardType="number-pad"
            hint="Warn when stock falls to this number"
          />
        </View>
      </View>
      <Field
        label="Instructions (optional)"
        value={draft.instructions}
        onChangeText={(instructions) => set({ instructions })}
        placeholder="e.g. After food"
      />
      {formError ? <Notice tone="danger">{formError}</Notice> : null}
      <Btn
        label={editing === 'new' ? 'Save medicine' : 'Save changes'}
        loading={saving}
        onPress={() => void save()}
      />
    </Card>
  );

  return (
    <Screen refreshing={data.refreshing} onRefresh={() => void data.reload()} maxWidth={900}>
      <Row style={{ justifyContent: 'space-between' }} wrap>
        <Body muted>
          Your doctor&apos;s prescription is the source of truth. Times here drive your reminders.
        </Body>
        {editing === null ? <Btn label="Add medicine" icon={Plus} onPress={startNew} /> : null}
      </Row>
      {message ? <Notice tone="ok">{message}</Notice> : null}
      {editing === 'new' ? form : null}

      {data.loading ? (
        <Loading />
      ) : data.error ? (
        <ErrorBox message={data.error} onRetry={() => void data.reload()} />
      ) : data.medicines.length === 0 && editing === null ? (
        <Card style={{ gap: 10, alignItems: 'flex-start' }}>
          <IconBubble icon={Pill} size={56} />
          <H2>No medicines saved</H2>
          <Body muted>Tap “Add medicine” to add your first one.</Body>
        </Card>
      ) : (
        data.medicines.map((m) =>
          editing === m.id ? (
            <View key={m.id}>{form}</View>
          ) : (
            <Card
              key={m.id}
              style={{ gap: 10 }}
              {...(params.medicineId === m.id ? { borderColor: C.primary } : {})}
            >
              <Row style={{ justifyContent: 'space-between' }} wrap>
                <Row gap={12}>
                  <IconBubble icon={Pill} />
                  <View>
                    <H2>{m.name}</H2>
                    <Body muted>
                      {m.dosage} · {m.frequency}
                    </Body>
                  </View>
                </Row>
                {isLowStock(m) ? (
                  <Badge label={m.stock === 0 ? 'Out of stock' : 'Low stock'} tone="warn" />
                ) : (
                  <Badge label="In stock" tone="ok" />
                )}
              </Row>
              <Row wrap gap={8}>
                {m.prescribedTimes.map((t) => (
                  <View key={t} style={styles.timeChip}>
                    <Clock size={15} color={C.primaryDark} />
                    <Text style={styles.timeChipText}>{formatHHmm(t)}</Text>
                  </View>
                ))}
              </Row>
              <Row gap={8} wrap>
                <Package size={16} color={C.muted} />
                <Body muted>
                  {m.stock} left{daysLeft(m) !== null ? ` · about ${daysLeft(m)} days` : ''}
                  {m.refillThreshold !== undefined ? ` · alert at ${m.refillThreshold}` : ''}
                </Body>
              </Row>
              {m.instructions ? <Body>{m.instructions}</Body> : null}
              <Row wrap gap={8}>
                <Btn
                  label="Edit"
                  icon={Pencil}
                  variant="outline"
                  small
                  onPress={() => startEdit(m)}
                />
                <Btn
                  label={confirmDelete === m.id ? 'Tap again to delete' : 'Delete'}
                  icon={Trash}
                  variant="danger"
                  small
                  onPress={() => void remove(m)}
                />
              </Row>
            </Card>
          ),
        )
      )}
    </Screen>
  );
}

const styles = themedStyles((C) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  cell: { flex: 1, minWidth: 220 },
  label: { fontSize: 15, fontWeight: '700', color: C.text },
  choice: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: C.borderStrong,
    backgroundColor: C.white,
  },
  choiceOn: { backgroundColor: C.primary, borderColor: C.primary },
  choiceText: { fontSize: 15, fontWeight: '700', color: C.text },
  timeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
  },
  timeChipText: { fontSize: 15, fontWeight: '700', color: C.primaryDark },
}));
