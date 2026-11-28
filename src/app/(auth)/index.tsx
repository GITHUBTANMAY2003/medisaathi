import { router } from 'expo-router';
import { Bot, HeartPulse, LogIn, ShieldCheck, Stethoscope, Users } from 'lucide-react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';

import {
  Body,
  Btn,
  C,
  Card,
  Divider,
  Field,
  H2,
  IconBubble,
  Notice,
  Row,
  Screen,
  ThemeToggle,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import type { UserRole } from '@/types';
import { themedStyles } from '@/theme/colors';

export default function WelcomeScreen() {
  const { signIn, demoLogin, status, email: signedInEmail, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  const demo = (role: UserRole) => run(role, () => demoLogin(role));

  return (
    <Screen maxWidth={980}>
      <View style={styles.hero}>
        <Row gap={12} style={{ justifyContent: 'space-between' }} wrap>
          <Row gap={12}>
            <View style={styles.logo}>
              <HeartPulse size={30} color={C.onPrimary} />
            </View>
            <View>
              <Text style={styles.brand}>MediSaathi</Text>
              <Body muted>Your medicine companion</Body>
            </View>
          </Row>
          <ThemeToggle />
        </Row>
        <Text style={styles.tagline}>
          Never miss a dose. Let family keep an eye on you. Ask the AI assistant anything about your
          medicines.
        </Text>
        <Row wrap gap={10}>
          <Feature icon={Stethoscope} text="Daily dose tracker" />
          <Feature icon={Bot} text="AI reminder plans" />
          <Feature icon={Users} text="Caregiver view" />
          <Feature icon={ShieldCheck} text="You approve every change" />
        </Row>
      </View>

      {status === 'needsProfile' ? (
        <Card style={{ gap: 12 }}>
          <H2>Finish setting up your account</H2>
          <Body muted>
            You are signed in as {signedInEmail}. Choose your role and name to continue.
          </Body>
          <Row wrap>
            <Btn label="Continue" onPress={() => router.push('/role')} />
            <Btn label="Sign out" variant="outline" onPress={logout} />
          </Row>
        </Card>
      ) : null}

      <View style={styles.columns}>
        <Card style={[styles.col, { gap: 14 }]}>
          <H2>Sign in</H2>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            placeholder="you@example.com"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="At least 6 characters"
            onSubmitEditing={() => run('signin', () => signIn(email, password))}
          />
          <Btn
            label="Sign in"
            icon={LogIn}
            loading={busy === 'signin'}
            disabled={!!busy || !email || !password}
            onPress={() => run('signin', () => signIn(email, password))}
          />
          <Divider />
          <Row style={{ justifyContent: 'space-between' }} wrap>
            <Body muted>New to MediSaathi?</Body>
            <Btn
              label="Create an account"
              variant="ghost"
              small
              onPress={() => router.push('/role')}
            />
          </Row>
        </Card>

        <Card style={[styles.col, { gap: 14 }]}>
          <H2>Try the demo</H2>
          <Body muted>
            One tap signs in (the account is created the first time). Open the patient in one
            browser window and the caregiver in a private window to see them work together.
          </Body>
          <Btn
            label="Demo patient · Ramesh"
            icon={Stethoscope}
            loading={busy === 'patient'}
            disabled={!!busy}
            onPress={() => demo('patient')}
          />
          <Btn
            label="Demo caregiver · Priya"
            icon={Users}
            variant="outline"
            loading={busy === 'caregiver'}
            disabled={!!busy}
            onPress={() => demo('caregiver')}
          />
        </Card>
      </View>

      {error ? <Notice tone="danger">{error}</Notice> : null}
    </Screen>
  );
}

function Feature({ icon, text }: { icon: typeof Bot; text: string }) {
  return (
    <Row gap={8} style={styles.feature}>
      <IconBubble icon={icon} size={32} />
      <Text style={{ fontSize: 15, fontWeight: '700', color: C.text }}>{text}</Text>
    </Row>
  );
}

const styles = themedStyles((C) => ({
  hero: { gap: 16, paddingVertical: 16 },
  logo: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { fontSize: 30, fontWeight: '800', color: C.text },
  tagline: { fontSize: 20, lineHeight: 28, color: C.text, maxWidth: 680 },
  feature: {
    backgroundColor: C.white,
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  col: { flex: 1, minWidth: 300 },
}));
