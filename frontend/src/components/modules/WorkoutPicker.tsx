import type { Entry } from '@/api/types';
import { dayName, isDayPaused } from '@/lib/workoutDays';
import { templateTitle } from '@/lib/workouts';
import { colors, type ModuleAccentKey } from '@/theme/colors';
import { moduleClassNames } from '@/theme/moduleClassNames';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Button } from '../ui/Button';

interface WorkoutPickerProps {
  /** The whole rotation in order. Paused days are listed too — pausing only keeps a day from being suggested. */
  days: Entry[];
  templates: Entry[];
  nextDay: string | null;
  onPick: (day: string) => void;
  onCancel: () => void;
  accent: ModuleAccentKey;
}

/**
 * Starts a rotation workout other than the suggested one, as a one-off that
 * doesn't move the cycle along. Rendered inside the caller's <Modal>, like
 * CustomWorkoutForm.
 */
export function WorkoutPicker({ days, templates, nextDay, onPick, onCancel, accent }: WorkoutPickerProps) {
  return (
    <>
      <ScrollView className="shrink" style={{ maxHeight: 420 }}>
        <View className="gap-2">
          {days.map((dayEntry) => {
            const day = dayName(dayEntry);
            const paused = isDayPaused(dayEntry);
            const titles = templates.filter((t) => t.payload.day === day).map(templateTitle);
            return (
              <Pressable
                key={day}
                className="flex-row items-center gap-2 rounded-md border border-border bg-surface p-3 active:bg-surface-raised"
                onPress={() => onPick(day)}>
                <View className="flex-1 gap-0.5">
                  <Text className={`text-sm font-medium ${paused ? 'text-ink-faint' : 'text-ink'}`}>
                    {day}
                    {day === nextDay ? (
                      <Text className={`text-xs font-normal ${moduleClassNames[accent].text}`}> · next up</Text>
                    ) : null}
                    {paused ? <Text className="text-xs font-normal"> · paused</Text> : null}
                  </Text>
                  <Text className="text-xs text-ink-muted" numberOfLines={1}>
                    {titles.length === 0 ? 'No exercises yet' : titles.join(', ')}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
      <View className="mt-4 flex-row justify-end">
        <Button variant="secondary" onPress={onCancel}>
          Cancel
        </Button>
      </View>
    </>
  );
}
