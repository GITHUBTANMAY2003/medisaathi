import { Check, Clock, Undo2, X } from 'lucide-react-native';
import { Text, View } from 'react-native';

import { Badge, Btn, C, type Tone } from '@/components/ui';
import { formatHHmm, formatTime, type DoseSlot } from '@/utils/schedule';
import { themedStyles } from '@/theme/colors';

const STATE: Record<DoseSlot['state'], { label: string; tone: Tone }> = {
  TAKEN: { label: 'Taken', tone: 'ok' },
  SKIPPED: { label: 'Skipped', tone: 'neutral' },
  MISSED: { label: 'Missed', tone: 'danger' },
  DUE: { label: 'Due now', tone: 'warn' },
  UPCOMING: { label: 'Upcoming', tone: 'info' },
};

export function DoseRow({
  slot,
  busy,
  onTake,
  onSkip,
  onUndo,
}: {
  slot: DoseSlot;
  busy?: boolean;
  onTake?: () => void;
  onSkip?: () => void;
  onUndo?: () => void;
}) {
  const s = STATE[slot.state];
  const done = slot.state === 'TAKEN' || slot.state === 'SKIPPED';
  const accent =
    slot.state === 'MISSED'
      ? C.danger
      : slot.state === 'DUE'
        ? C.warn
        : done
          ? C.primaryBar
          : C.border;
  return (
    <View style={[styles.row, { borderLeftColor: accent }]}>
      <View style={styles.time}>
        <Clock size={16} color={C.muted} />
        <Text style={styles.timeText}>{formatHHmm(slot.time)}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 160, gap: 2 }}>
        <Text style={styles.name}>
          {slot.medicine.name} <Text style={styles.dose}>· {slot.medicine.dosage}</Text>
        </Text>
        {slot.medicine.instructions ? (
          <Text style={styles.sub}>{slot.medicine.instructions}</Text>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 4 }}>
          <Badge label={s.label} tone={s.tone} />
          {slot.state === 'TAKEN' && slot.log?.takenAt ? (
            <Text style={styles.sub}>at {formatTime(slot.log.takenAt)}</Text>
          ) : null}
        </View>
      </View>
      {onTake || onSkip || onUndo ? (
        <View style={styles.actions}>
          {done ? (
            onUndo ? (
              <Btn
                label="Undo"
                icon={Undo2}
                variant="ghost"
                small
                loading={busy}
                onPress={onUndo}
              />
            ) : null
          ) : (
            <>
              {onTake ? (
                <Btn label="Take" icon={Check} small loading={busy} onPress={onTake} />
              ) : null}
              {onSkip ? (
                <Btn
                  label="Skip"
                  icon={X}
                  variant="outline"
                  small
                  disabled={busy}
                  onPress={onSkip}
                />
              ) : null}
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles((C) => ({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderLeftWidth: 5,
    borderRadius: 10,
    backgroundColor: C.page,
  },
  time: { width: 92, flexDirection: 'row', alignItems: 'center', gap: 6 },
  timeText: { fontSize: 16, fontWeight: '700', color: C.text },
  name: { fontSize: 17, fontWeight: '700', color: C.text },
  dose: { fontSize: 15, fontWeight: '400', color: C.muted },
  sub: { fontSize: 14, color: C.muted },
  actions: { flexDirection: 'row', gap: 8 },
}));
