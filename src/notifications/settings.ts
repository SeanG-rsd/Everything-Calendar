import 'expo-sqlite/localStorage/install';

import { useSyncExternalStore } from 'react';

/** The kinds that can be switched off. Names match Category in supabase/functions/nudge/plan.ts. */
export const NUDGE_KINDS = [
  { key: 'morning', label: 'Morning plan' },
  { key: 'todos', label: 'To-dos' },
  { key: 'dailyGoals', label: 'Daily goals' },
  { key: 'calories', label: 'Calories' },
  { key: 'workout', label: 'Workouts' },
  { key: 'weight', label: 'Weigh-in' },
  { key: 'praise', label: 'Well done' },
  { key: 'wrapUp', label: 'Evening wrap-up' },
  { key: 'yearGoals', label: 'Monthly goal check-in' },
  { key: 'away', label: "When I've been away" },
] as const;

export interface NotificationSettings {
  enabled: boolean;
  /** 'HH:MM', local. */
  quietStart: string;
  quietEnd: string;
  maxPerDay: number;
  off: string[];
}

export const DEFAULT_SETTINGS: NotificationSettings = {
  enabled: true,
  quietStart: '22:00',
  quietEnd: '07:30',
  maxPerDay: 8,
  off: [],
};

const STORAGE_KEY = 'notification-settings';

function load(): NotificationSettings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

let current: NotificationSettings | null = null;
const listeners = new Set<() => void>();

export function getNotificationSettings(): NotificationSettings {
  current ??= load();
  return current;
}

export function saveNotificationSettings(patch: Partial<NotificationSettings>): void {
  current = { ...getNotificationSettings(), ...patch };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  for (const listener of listeners) listener();
}

export function onSettingsChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useNotificationSettings(): NotificationSettings {
  return useSyncExternalStore(onSettingsChanged, getNotificationSettings, () => DEFAULT_SETTINGS);
}
