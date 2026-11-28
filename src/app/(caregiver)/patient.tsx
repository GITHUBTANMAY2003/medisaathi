import { router, useLocalSearchParams } from 'expo-router';
import { Bot, Clock, Package, Pill } from 'lucide-react-native';
import { useMemo } from 'react';
import { Text, View } from 'react-native';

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
} from '@/components/ui';
import { usePatientData } from '@/hooks/usePatientData';
import { daysLeft, isLowStock } from '@/services/medicineService';
import { formatHHmm, slotsForDay } from '@/utils/schedule';
import { themedStyles } from '@/theme/colors';

/** Patient details, today's doses and refill status (read-only for the caregiver). */
export default function PatientDetailsScreen() {
  const { patientId } = useLocalSearchParams<{ patientId?: string }>();
  const data = usePatientData(patientId, 1, 15_000);
  const now = useMemo(() => data.updatedAt ?? new Date(), [data.updatedAt]);
  const today = useMemo(
    () => slotsForDay(data.medicines, data.logs, now, now),
    [data.medicines, data.logs, now],
  );

  if (!patientId) {
    return (
      <Screen>
        <Notice tone="info">Choose a patient on the dashboard first.</Notice>
        <Btn label="Back" variant="outline" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen refreshing={data.refreshing} onRefresh={() => void data.reload()} maxWidth={900}>
      {data.loading ? (
        <Loading />
      ) : data.error ? (
        <ErrorBox message={data.error} onRetry={() => void data.reload()} />
      ) : (
        <>
          <Card style={{ gap: 8 }}>
            <H2>Today</H2>
            {today.length === 0 ? <Body muted>No doses scheduled today.</Body> : null}
            {today.map((s) => (
              <DoseRow key={s.key} slot={s} />
            ))}
          </Card>
          <H2>Medicines</H2>
          {data.medicines.map((m) => (
            <Card key={m.id} style={{ gap: 8 }}>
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
                <Badge
                  label={isLowStock(m) ? 'Low stock' : 'In stock'}
                  tone={isLowStock(m) ? 'warn' : 'ok'}
                />
              </Row>
              <Row wrap gap={8}>
                {m.prescribedTimes.map((t) => (
                  <View key={t} style={styles.chip}>
                    <Clock size={15} color={C.primaryDark} />
                    <Text style={styles.chipText}>{formatHHmm(t)}</Text>
                  </View>
                ))}
              </Row>
              <Row gap={8}>
                <Package size={16} color={C.muted} />
                <Body muted>
                  {m.stock} left{daysLeft(m) !== null ? ` · about ${daysLeft(m)} days` : ''}
                </Body>
              </Row>
              {m.instructions ? <Body>{m.instructions}</Body> : null}
            </Card>
          ))}
          <Btn
            label="Ask the AI about these medicines"
            icon={Bot}
            onPress={() =>
              router.push({
                pathname: '/assistant',
                params: { patientId, q: 'Which medicines need a refill?' },
              })
            }
          />
        </>
      )}
    </Screen>
  );
}

const styles = themedStyles((C) => ({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
  },
  chipText: { fontSize: 15, fontWeight: '700', color: C.primaryDark },
}));
