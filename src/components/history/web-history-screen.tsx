import { PlaceholderScreen } from '@/components/placeholder-screen';

/**
 * The History page. Served at /web/history (works in a web browser), shown
 * inside the patient History WebView on Android, and rendered directly by
 * (patient)/history on web. Owner: Member 7.
 */
export function WebHistoryScreen() {
  return <PlaceholderScreen title="History (web)" owner="Member 7" />;
}
