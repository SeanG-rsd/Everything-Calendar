import { SafeAreaScreen } from '@/components/layout/SafeAreaScreen';
import { TabContent } from '@/tabs/TabContent';
import { useLocalSearchParams } from 'expo-router';

export default function HealthScreen() {
  const { action } = useLocalSearchParams<{ action?: string }>();

  return (
    <SafeAreaScreen>
      <TabContent tabKey="health" action={action} />
    </SafeAreaScreen>
  );
}
