import { Database, KeyRound, LogOut, ShieldCheck, UserPlus, Users } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import {
  Badge,
  Body,
  Btn,
  C,
  Card,
  Divider,
  H2,
  IconBubble,
  Notice,
  Row,
  Screen,
} from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { errorMessage } from '@/services/api';
import {
  approveCaregiver,
  createInvitation,
  getMyLinks,
  revokeCaregiverLink,
  type CaregiverInvitation,
  type LinkSummary,
} from '@/services/caregiverService';
import { seedDemoData } from '@/services/demoDataService';
import { getMedicines } from '@/services/medicineService';
import { themedStyles } from '@/theme/colors';

export default function SettingsScreen() {
  const { user, email, logout } = useAuth();
  const [invite, setInvite] = useState<CaregiverInvitation | null>(null);
  const [links, setLinks] = useState<LinkSummary[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'danger'; text: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const loadLinks = useCallback(async () => {
    try {
      setLinks(await getMyLinks());
    } catch (err) {
      setMessage({ tone: 'danger', text: errorMessage(err) });
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void loadLinks(), 0);
    // Refresh every 5 s so a caregiver redeeming the code appears here by itself.
    const poll = setInterval(() => void loadLinks(), 5000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [loadLinks]);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setMessage(null);
    try {
      await fn();
    } catch (err) {
      setMessage({ tone: 'danger', text: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  const secondsLeft = invite
    ? Math.max(0, Math.round((Date.parse(invite.expiresAt) - now) / 1000))
    : 0;

  return (
    <Screen maxWidth={820}>
      <Card style={{ gap: 6 }}>
        <Row gap={12}>
          <IconBubble icon={ShieldCheck} />
          <View>
            <H2>{user?.name}</H2>
            <Body muted>{email} · Patient account</Body>
          </View>
        </Row>
      </Card>

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

      <Card style={{ gap: 14 }}>
        <Row gap={12}>
          <IconBubble icon={Users} tone="info" />
          <View style={{ flex: 1 }}>
            <H2>Caregivers</H2>
            <Body muted>
              Family can see your doses, missed medicines and low stock. They can never change your
              medicines.
            </Body>
          </View>
        </Row>

        {invite && secondsLeft > 0 ? (
          <View style={styles.codeBox}>
            <Body muted>Share this code with your caregiver</Body>
            <Text style={styles.code} selectable>
              {invite.code.slice(0, 3)} {invite.code.slice(3)}
            </Text>
            <Body muted>
              Single use · expires in {Math.floor(secondsLeft / 60)}:
              {String(secondsLeft % 60).padStart(2, '0')}
            </Body>
          </View>
        ) : (
          <Btn
            label="Invite a caregiver"
            icon={UserPlus}
            loading={busy === 'invite'}
            style={{ alignSelf: 'flex-start' }}
            onPress={() => void run('invite', async () => setInvite(await createInvitation()))}
          />
        )}

        {links.length > 0 ? <Divider /> : null}
        {links.map((link) => (
          <Row key={link.id} style={{ justifyContent: 'space-between' }} wrap>
            <View style={{ gap: 4 }}>
              <Body bold>{link.counterpartName}</Body>
              <Badge
                label={
                  link.status === 'APPROVED' ? 'Can see your data' : 'Waiting for your approval'
                }
                tone={link.status === 'APPROVED' ? 'ok' : 'warn'}
              />
            </View>
            <Row gap={8}>
              {link.status === 'PENDING' ? (
                <Btn
                  label="Approve"
                  small
                  loading={busy === `a${link.id}`}
                  onPress={() =>
                    void run(`a${link.id}`, async () => {
                      await approveCaregiver(link.id);
                      setInvite(null);
                      await loadLinks();
                      setMessage({
                        tone: 'ok',
                        text: `${link.counterpartName} can now see your medicines.`,
                      });
                    })
                  }
                />
              ) : null}
              <Btn
                label={link.status === 'PENDING' ? 'Decline' : 'Remove'}
                variant="danger"
                small
                loading={busy === `r${link.id}`}
                onPress={() =>
                  void run(`r${link.id}`, async () => {
                    await revokeCaregiverLink(link.id);
                    await loadLinks();
                  })
                }
              />
            </Row>
          </Row>
        ))}
      </Card>

      <Card style={{ gap: 12 }}>
        <Row gap={12}>
          <IconBubble icon={Database} tone="neutral" />
          <View style={{ flex: 1 }}>
            <H2>Demo data</H2>
            <Body muted>
              Adds Metformin, Amlodipine and Calcium syrup with a week of dose history, through the
              real API. Only works on an account with no medicines.
            </Body>
          </View>
        </Row>
        <Btn
          label="Load a sample week"
          icon={KeyRound}
          variant="outline"
          loading={busy === 'seed'}
          style={{ alignSelf: 'flex-start' }}
          onPress={() =>
            void run('seed', async () => {
              const existing = await getMedicines(user!.id);
              if (existing.length > 0) {
                setMessage({
                  tone: 'danger',
                  text: 'You already have medicines saved, so no sample data was added.',
                });
                return;
              }
              const n = await seedDemoData(user!.id);
              setMessage({ tone: 'ok', text: `Added 3 medicines and ${n} dose records.` });
            })
          }
        />
      </Card>

      <Btn label="Log out" icon={LogOut} variant="danger" onPress={logout} />
    </Screen>
  );
}

const styles = themedStyles((C) => ({
  codeBox: {
    alignItems: 'center',
    gap: 6,
    padding: 18,
    borderRadius: 14,
    backgroundColor: C.primarySoft,
  },
  code: { fontSize: 44, fontWeight: '800', letterSpacing: 6, color: C.primaryDark },
}));
