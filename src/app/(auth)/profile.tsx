import { useLocalSearchParams } from 'expo-router';
import { UserPlus } from 'lucide-react-native';
import { useState } from 'react';

import { Badge, Body, Btn, Card, Field, Notice, Screen, Title } from '@/components/ui';
import { useAuth, type UserRole } from '@/context/AuthContext';

export default function ProfileScreen() {
  const { signUp, completeProfile, status, email: signedInEmail } = useAuth();
  const params = useLocalSearchParams<{ role?: string }>();
  const role: UserRole = params.role === 'caregiver' ? 'caregiver' : 'patient';
  const finishing = status === 'needsProfile';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valid =
    name.trim().length > 0 && (finishing || (email.includes('@') && password.length >= 6));

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (finishing) await completeProfile(name.trim(), role);
      else await signUp({ email, password, name: name.trim(), role });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen maxWidth={620}>
      <Title>{finishing ? 'Finish your profile' : 'Create your account'}</Title>
      <Badge label={role === 'patient' ? 'Patient account' : 'Caregiver account'} tone="ok" />
      <Card style={{ gap: 16 }}>
        <Field
          label="Your name"
          value={name}
          onChangeText={setName}
          placeholder={role === 'patient' ? 'e.g. Ramesh Sharma' : 'e.g. Priya Sharma'}
          autoComplete="name"
        />
        {finishing ? (
          <Body muted>Signed in as {signedInEmail}</Body>
        ) : (
          <>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="you@example.com"
            />
            <Field
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              hint="At least 6 characters"
              onSubmitEditing={() => valid && void submit()}
            />
          </>
        )}
        <Btn
          label={finishing ? 'Save and continue' : 'Create account'}
          icon={UserPlus}
          loading={busy}
          disabled={!valid || busy}
          onPress={() => void submit()}
        />
      </Card>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Screen>
  );
}
