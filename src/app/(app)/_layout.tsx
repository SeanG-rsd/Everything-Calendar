import { ModulesProvider } from '@/modules/ModulesContext';
import { NotificationsManager } from '@/notifications/NotificationsManager';
import { TabPreferencesProvider } from '@/tabs/TabPreferencesContext';
import { Stack } from 'expo-router';

export default function AppLayout() {
  return (
    <ModulesProvider>
      <TabPreferencesProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="tab-modal/[key]" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="project/[id]" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="month" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="notifications" options={{ presentation: 'fullScreenModal' }} />
        </Stack>
        <NotificationsManager />
      </TabPreferencesProvider>
    </ModulesProvider>
  );
}
