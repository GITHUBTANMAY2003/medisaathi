import { WebHistoryScreen } from '@/components/history/web-history-screen';

/** On web there is no WebView: render the History page directly. */
export default function PatientHistoryScreen() {
  return <WebHistoryScreen />;
}
