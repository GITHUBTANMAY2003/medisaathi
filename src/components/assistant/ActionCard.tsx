import { CircleCheck, CircleX, ClipboardCheck, ShieldCheck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { Badge, Body, Btn, C, Notice, Row } from '@/components/ui';
import type { AgentAction, ApproveResult } from '@/services/agentService';
import { themedStyles } from '@/theme/colors';

export type ActionState = {
  status: AgentAction['status'];
  busy?: 'approve' | 'reject';
  error?: string;
  result?: ApproveResult['result'];
  deviceNote?: string;
};

/** The "please review" card for a draft the AI proposed. Nothing happens until Approve. */
export function ActionCard({
  action,
  reason,
  state,
  onApprove,
  onReject,
}: {
  action: AgentAction;
  reason?: string;
  state: ActionState;
  onApprove: () => void;
  onReject: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const pending = state.status === 'PENDING_APPROVAL';
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [pending]);

  const left = action.expiresAt
    ? Math.max(0, Math.round((Date.parse(action.expiresAt) - now) / 1000))
    : null;
  const expired = pending && left === 0;

  return (
    <View style={[styles.card, state.status === 'COMPLETED' && { borderColor: C.primaryBar }]}>
      <Row gap={10}>
        <ClipboardCheck size={22} color={C.primary} />
        <Text style={styles.title}>Draft for your approval</Text>
        <View style={{ flex: 1 }} />
        {state.status === 'COMPLETED' ? (
          <Badge label="Approved" tone="ok" />
        ) : state.status === 'REJECTED' ? (
          <Badge label="Rejected" tone="neutral" />
        ) : expired ? (
          <Badge label="Expired" tone="danger" />
        ) : left !== null ? (
          <Badge
            label={`Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
            tone="warn"
          />
        ) : null}
      </Row>
      <Body bold>{action.description}</Body>
      {action.reviewLines?.length ? (
        <View style={styles.lines}>
          {action.reviewLines.map((line) => (
            <Text key={line} style={styles.line}>
              • {line}
            </Text>
          ))}
        </View>
      ) : null}
      {reason ? <Body muted>{reason}</Body> : null}
      {action.disclaimer ? <Notice tone="warn">{action.disclaimer}</Notice> : null}

      {pending && !expired ? (
        <Row wrap>
          <Btn
            label="Approve"
            icon={CircleCheck}
            loading={state.busy === 'approve'}
            disabled={!!state.busy}
            onPress={onApprove}
          />
          <Btn
            label="Reject"
            icon={CircleX}
            variant="danger"
            loading={state.busy === 'reject'}
            disabled={!!state.busy}
            onPress={onReject}
          />
        </Row>
      ) : null}
      {expired ? (
        <Body muted>This draft expired. Ask the assistant again for a new one.</Body>
      ) : null}

      {state.status === 'COMPLETED' ? (
        <View style={{ gap: 6 }}>
          <Row gap={8}>
            <ShieldCheck size={18} color={C.primaryDark} />
            <Body bold style={{ color: C.primaryDark }}>
              Reminder plan saved{state.result?.alreadyExecuted ? ' (already saved earlier)' : ''}.
            </Body>
          </Row>
          {state.deviceNote ? <Body muted>{state.deviceNote}</Body> : null}
        </View>
      ) : null}
      {state.status === 'REJECTED' ? <Body muted>Nothing was changed.</Body> : null}
      {state.error ? <Notice tone="danger">{state.error}</Notice> : null}
    </View>
  );
}

const styles = themedStyles((C) => ({
  card: {
    gap: 10,
    padding: 14,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: C.primary,
    backgroundColor: C.white,
  },
  title: { fontSize: 16, fontWeight: '800', color: C.primaryDark },
  lines: { gap: 6, backgroundColor: C.page, borderRadius: 10, padding: 10 },
  line: { fontSize: 16, color: C.text, lineHeight: 22 },
}));
