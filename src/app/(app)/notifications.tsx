import { SafeAreaScreen } from '@/components/layout/SafeAreaScreen';
import { Chip } from '@/components/tasks/Chip';
import { formatDueTime } from '@/lib/tasks';
import { NUDGE_KINDS, saveNotificationSettings, useNotificationSettings } from '@/notifications/settings';
import { useSyncStatus, type SyncStatus } from '@/notifications/sync';
import { colors, moduleAccents } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';

const FREQUENCIES = [
  { value: 4, label: 'A few (4)' },
  { value: 8, label: 'Regular (8)' },
  { value: 12, label: 'Lots (12)' },
];

function statusText(status: SyncStatus): string {
  switch (status.state) {
    case 'connected':
      return 'Connected. Reminders arrive at different times through the day.';
    case 'off':
      return 'Reminders are off.';
    case 'not-allowed':
      return "Your phone isn't allowing notifications from this app.";
    case 'not-configured':
      return 'Supabase details are missing, so only timed task reminders will arrive.';
    case 'error':
      return `Couldn't connect: ${status.message}`;
    case 'idle':
      return 'Connecting…';
  }
}

export default function NotificationsScreen() {
  const router = useRouter();
  const settings = useNotificationSettings();
  const status = useSyncStatus();
  const [picking, setPicking] = useState<'quietStart' | 'quietEnd' | null>(null);

  function handleTime(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === 'android') setPicking(null);
    if (event.type !== 'set' || !selected || !picking) return;
    const time = `${String(selected.getHours()).padStart(2, '0')}:${String(selected.getMinutes()).padStart(2, '0')}`;
    saveNotificationSettings({ [picking]: time });
  }

  function pickerValue(): Date {
    const [hours, minutes] = settings[picking ?? 'quietStart'].split(':').map(Number);
    return new Date(2000, 0, 1, hours, minutes);
  }

  function toggleKind(key: string, on: boolean) {
    saveNotificationSettings({ off: on ? settings.off.filter((k) => k !== key) : [...settings.off, key] });
  }

  return (
    <SafeAreaScreen>
      <View className="flex-row items-center justify-between border-b border-border px-4 py-3">
        <Text className="text-lg font-semibold text-ink">Notifications</Text>
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Close"
          className="p-1">
          <Ionicons name="close" size={24} color={colors.inkMuted} />
        </Pressable>
      </View>
      <ScrollView contentContainerClassName="gap-6 p-4 pb-12">
        <View className="gap-1">
          <ToggleRow label="Reminders" value={settings.enabled} onChange={(enabled) => saveNotificationSettings({ enabled })} />
          <Text className={`text-sm ${status.state === 'error' ? 'text-danger' : 'text-ink-muted'}`}>
            {statusText(status)}
          </Text>
          {status.state === 'not-allowed' && (
            <Pressable onPress={() => Linking.openSettings()} hitSlop={8} accessibilityRole="button">
              <Text className="pt-1 text-sm font-medium text-module-tasks">Open phone settings</Text>
            </Pressable>
          )}
        </View>

        {settings.enabled && (
          <>
            <View className="gap-2">
              <Text className="text-sm font-semibold text-ink-muted">How many a day, at most</Text>
              <View className="flex-row flex-wrap gap-2">
                {FREQUENCIES.map((option) => (
                  <Chip
                    key={option.value}
                    label={option.label}
                    selected={settings.maxPerDay === option.value}
                    onPress={() => saveNotificationSettings({ maxPerDay: option.value })}
                  />
                ))}
              </View>
            </View>

            <View className="gap-2">
              <Text className="text-sm font-semibold text-ink-muted">Quiet hours</Text>
              <View className="flex-row items-center gap-2">
                <Chip
                  label={formatDueTime(settings.quietStart)}
                  selected={picking === 'quietStart'}
                  onPress={() => setPicking(picking === 'quietStart' ? null : 'quietStart')}
                />
                <Text className="text-sm text-ink-muted">to</Text>
                <Chip
                  label={formatDueTime(settings.quietEnd)}
                  selected={picking === 'quietEnd'}
                  onPress={() => setPicking(picking === 'quietEnd' ? null : 'quietEnd')}
                />
              </View>
              {picking && (
                <DateTimePicker
                  key={picking}
                  value={pickerValue()}
                  mode="time"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  themeVariant="dark"
                  onChange={handleTime}
                />
              )}
              <Text className="text-xs text-ink-faint">Tasks you gave a time still remind you at that time.</Text>
            </View>

            <View>
              <Text className="pb-1 text-sm font-semibold text-ink-muted">Remind me about</Text>
              {NUDGE_KINDS.map((kind) => (
                <ToggleRow
                  key={kind.key}
                  label={kind.label}
                  value={!settings.off.includes(kind.key)}
                  onChange={(on) => toggleKind(kind.key, on)}
                />
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaScreen>
  );
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <View className="flex-row items-center justify-between py-2">
      <Text className="text-[15px] text-ink">{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        trackColor={{ true: moduleAccents.tasks.strong, false: colors.border }}
      />
    </View>
  );
}
