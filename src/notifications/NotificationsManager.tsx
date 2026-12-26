import { onDataChanged } from '@/lib/dataEvents';
import * as Notifications from 'expo-notifications';
import type { Href } from 'expo-router';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { onSettingsChanged } from './settings';
import { syncNow } from './sync';

/** Long enough that ticking off several things in a row makes one update, not one each. */
const SETTLE_MS = 3000;

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Keeps reminders in step with the app's data, and opens the right tab when one is tapped. */
export function NotificationsManager() {
  // Neither push tokens nor scheduled notifications exist in a browser.
  return Platform.OS === 'web' ? null : <NativeNotificationsManager />;
}

function NativeNotificationsManager() {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const syncSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(syncNow, SETTLE_MS);
    };
    const syncAtOnce = () => {
      clearTimeout(timer);
      void syncNow();
    };

    syncAtOnce();
    const stopData = onDataChanged(syncSoon);
    const stopSettings = onSettingsChanged(syncSoon);
    // Leaving the app syncs at once: iOS suspends it before a timer would fire.
    const appState = AppState.addEventListener('change', (state) => {
      if (state !== 'inactive') syncAtOnce();
    });
    return () => {
      clearTimeout(timer);
      stopData();
      stopSettings();
      appState.remove();
    };
  }, []);

  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const url = response.notification.request.content.data?.url;
    // Cleared so the same tap doesn't navigate again on the next launch.
    void Notifications.clearLastNotificationResponseAsync();
    if (typeof url === 'string' && url.startsWith('/open/')) router.push(url as Href);
  }, [response, router]);

  return null;
}
