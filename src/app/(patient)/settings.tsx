import { PlaceholderButton, PlaceholderScreen } from '@/components/placeholder-screen';
import { useAuth } from '@/context/AuthContext';

export default function SettingsScreen() {
  const { logout } = useAuth();
  return (
    <PlaceholderScreen title="Settings" owner="Member 2">
      <PlaceholderButton label="Log out" mode="outlined" onPress={logout} />
    </PlaceholderScreen>
  );
}
