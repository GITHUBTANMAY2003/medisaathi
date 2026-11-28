import { router } from 'expo-router';
import { ChevronRight, Stethoscope, Users } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Body, C, H2, IconBubble, Screen, Title } from '@/components/ui';
import type { UserRole } from '@/types';
import { themedStyles } from '@/theme/colors';

export default function RoleScreen() {
  const choose = (role: UserRole) => router.push({ pathname: '/profile', params: { role } });
  return (
    <Screen maxWidth={720}>
      <Title>Who is this account for?</Title>
      <Body muted>You cannot change this later.</Body>
      <RoleCard
        icon={Stethoscope}
        title="I take medicines"
        text="Track doses, get reminders, and ask the AI assistant. (Patient)"
        onPress={() => choose('patient')}
      />
      <RoleCard
        icon={Users}
        title="I care for someone"
        text="See a family member's doses, missed medicines and low stock. (Caregiver)"
        onPress={() => choose('caregiver')}
      />
    </Screen>
  );
}

function RoleCard({
  icon,
  title,
  text,
  onPress,
}: {
  icon: typeof Users;
  title: string;
  text: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
    >
      <IconBubble icon={icon} size={56} />
      <View style={{ flex: 1, gap: 4 }}>
        <H2>{title}</H2>
        <Body muted>{text}</Body>
      </View>
      <ChevronRight size={26} color={C.primary} />
    </Pressable>
  );
}

const styles = themedStyles((C) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 20,
    borderRadius: 16,
    backgroundColor: C.white,
    borderWidth: 2,
    borderColor: C.border,
  },
}));
