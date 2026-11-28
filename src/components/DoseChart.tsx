import { Text, View } from 'react-native';

import { C, themedStyles } from '@/theme/colors';
import type { DayStats } from '@/utils/schedule';

/** Stacked bar chart: taken (green), missed (red), skipped (grey) per day. Text legend included. */
export function DoseChart({ stats, height = 190 }: { stats: DayStats[]; height?: number }) {
  const max = Math.max(1, ...stats.map((s) => s.taken + s.missed + s.skipped + s.pending));
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.legend}>
        <Legend color={C.primaryBar} label="Taken" />
        <Legend color={C.danger} label="Missed" />
        <Legend color={C.skip} label="Skipped" />
        <Legend color={C.track} label="Not yet due" border />
      </View>
      <View style={[styles.bars, { height: height + 28 }]}>
        {stats.map((s) => {
          const unit = height / max;
          const isToday = s.label === 'Today';
          return (
            <View
              key={s.date.toISOString()}
              style={styles.col}
              accessible
              accessibilityLabel={`${s.label}: ${s.taken} taken, ${s.missed} missed, ${s.skipped} skipped`}
            >
              <View style={[styles.stack, { height }]}>
                {s.total === 0 ? <View style={[styles.empty]} /> : null}
                <View style={{ height: s.taken * unit, backgroundColor: C.primaryBar }} />
                <View style={{ height: s.missed * unit, backgroundColor: C.danger }} />
                <View style={{ height: s.skipped * unit, backgroundColor: C.skip }} />
                <View
                  style={{
                    height: s.pending * unit,
                    backgroundColor: C.track,
                    borderTopLeftRadius: 4,
                    borderTopRightRadius: 4,
                  }}
                />
              </View>
              <Text style={[styles.label, isToday && { fontWeight: '700', color: C.text }]}>
                {s.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Legend({ color, label, border }: { color: string; label: string; border?: boolean }) {
  return (
    <View style={styles.legendItem}>
      <View
        style={[
          styles.swatch,
          { backgroundColor: color },
          border ? { borderWidth: 1, borderColor: C.borderStrong } : null,
        ]}
      />
      <Text style={{ fontSize: 13, color: C.muted }}>{label}</Text>
    </View>
  );
}

const styles = themedStyles((C) => ({
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  col: { flex: 1, alignItems: 'center', gap: 6 },
  stack: {
    width: '70%',
    maxWidth: 38,
    flexDirection: 'column-reverse',
    borderRadius: 4,
    overflow: 'hidden',
  },
  empty: { height: 2, backgroundColor: C.border },
  label: { fontSize: 12, color: C.muted, textAlign: 'center' },
}));
