import { listEntries } from '@/api/entries';
import { listModules } from '@/api/modules';
import { liveProjectTasks } from '@/lib/projects';
import { supabase } from '@/lib/supabase';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { getNotificationSettings } from './settings';
import { buildSummary, type SummaryEntries } from './summary';
import { upcomingReminders } from './taskReminders';

const ALL_ENTRIES_LIMIT = 10_000;
const TASK_REMINDER_PREFIX = 'task-';

export type SyncStatus =
  | { state: 'idle' | 'connected' | 'off' | 'not-allowed' | 'not-configured' }
  | { state: 'error'; message: string };

let status: SyncStatus = { state: 'idle' };
const statusListeners = new Set<() => void>();

function setStatus(next: SyncStatus) {
  status = next;
  for (const listener of statusListeners) listener();
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (listener) => {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
    () => status,
    () => status,
  );
}

async function loadEntries(): Promise<SummaryEntries> {
  const modules = await listModules();
  const load = async (name: string) => {
    const module = modules.find((candidate) => candidate.name === name);
    return module ? listEntries({ module_id: module.id, limit: ALL_ENTRIES_LIMIT }) : [];
  };
  const [todos, projects, dailyGoals, diet, weight, workout, yearGoals, savings] = await Promise.all(
    [
      'To-Dos',
      'Projects',
      'Daily Goals',
      'Daily Diet',
      'Weight',
      'Daily Workout',
      'Year Goals',
      'Savings Goals',
    ].map(load),
  );
  // The same tasks the board shows, so a project's to-dos get their reminders too.
  return { todos: [...todos, ...liveProjectTasks(projects)], dailyGoals, diet, weight, workout, yearGoals, savings };
}

async function isAllowed(): Promise<boolean> {
  if (Platform.OS === 'android') {
    // Android 13+ won't show the permission prompt until a channel exists.
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Reminders',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;
  return existing.canAskAgain ? (await Notifications.requestPermissionsAsync()).granted : false;
}

async function scheduleTaskReminders(entries: SummaryEntries, enabled: boolean): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const { identifier } of scheduled) {
    if (identifier.startsWith(TASK_REMINDER_PREFIX)) await Notifications.cancelScheduledNotificationAsync(identifier);
  }
  if (!enabled) return;
  for (const reminder of upcomingReminders(entries.todos)) {
    await Notifications.scheduleNotificationAsync({
      identifier: reminder.id,
      content: { title: reminder.title, body: reminder.body, sound: 'default', data: { url: '/open/tasks' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder.date, channelId: 'default' },
    });
  }
}

let pushToken: string | null = null;

async function getPushToken(): Promise<string> {
  if (!pushToken) {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    pushToken = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  }
  return pushToken;
}

async function getUserId(): Promise<string> {
  const { data } = await supabase!.auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: created, error } = await supabase!.auth.signInAnonymously();
  if (error) throw error;
  return created.user!.id;
}

async function sync(): Promise<void> {
  const settings = getNotificationSettings();
  const allowed = settings.enabled && (await isAllowed());
  const entries = await loadEntries();
  await scheduleTaskReminders(entries, allowed);

  if (!supabase) return setStatus({ state: 'not-configured' });
  if (settings.enabled && !allowed) return setStatus({ state: 'not-allowed' });

  const { error } = await supabase.from('devices').upsert({
    user_id: await getUserId(),
    // Dropped when switched off, so turning it back on starts from a fresh token.
    push_token: settings.enabled ? await getPushToken() : null,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    settings,
    summary: buildSummary(entries),
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  setStatus({ state: settings.enabled ? 'connected' : 'off' });
}

let running: Promise<void> | null = null;
let queued = false;

/** Runs one at a time; anything asked for meanwhile is folded into a single follow-up. */
export function syncNow(): Promise<void> {
  if (running) {
    queued = true;
    return running;
  }
  running = sync()
    .catch((err: unknown) => {
      // Reminders are never worth interrupting the app over; the settings page shows this.
      setStatus({ state: 'error', message: (err as Error).message ?? 'Something went wrong.' });
    })
    .finally(() => {
      running = null;
      if (queued) {
        queued = false;
        void syncNow();
      }
    });
  return running;
}
