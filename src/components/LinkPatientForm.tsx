import { Link } from 'lucide-react-native';
import { useState } from 'react';

import { Body, Btn, Card, Field, H2, Notice } from '@/components/ui';
import { errorMessage } from '@/services/api';
import { redeemInvitation } from '@/services/caregiverService';

/** Caregiver enters the 6-digit code from the patient's Settings screen. */
export function LinkPatientForm({ onLinked }: { onLinked?: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: 'ok' | 'danger'; text: string } | null>(null);
  const digits = code.replace(/\D/g, '');

  async function submit() {
    setBusy(true);
    setResult(null);
    try {
      const link = await redeemInvitation(digits);
      setCode('');
      setResult({
        tone: 'ok',
        text:
          link.status === 'APPROVED'
            ? `You are linked to ${link.patientName ?? 'the patient'}.`
            : `Request sent to ${link.patientName ?? 'the patient'}. Ask them to tap “Approve” in their app. This page updates by itself.`,
      });
      onLinked?.();
    } catch (err) {
      setResult({ tone: 'danger', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={{ gap: 12 }}>
      <H2>Link a patient</H2>
      <Body muted>
        Ask the patient to open Settings → “Invite a caregiver” in their MediSaathi app and read you
        the 6-digit code.
      </Body>
      <Field
        label="Invite code"
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        maxLength={7}
        placeholder="123456"
        style={{ fontSize: 26, letterSpacing: 6, fontWeight: '700' }}
        onSubmitEditing={() => digits.length === 6 && void submit()}
      />
      <Btn
        label="Link patient"
        icon={Link}
        loading={busy}
        disabled={digits.length !== 6}
        onPress={() => void submit()}
        style={{ alignSelf: 'flex-start' }}
      />
      {result ? <Notice tone={result.tone}>{result.text}</Notice> : null}
    </Card>
  );
}
