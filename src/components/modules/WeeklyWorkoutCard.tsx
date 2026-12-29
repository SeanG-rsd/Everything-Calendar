import {
  daysLeftInWeek,
  WORKOUT_TYPE_LABELS,
  WORKOUT_TYPES,
  type WeekProgress,
  type WorkoutType,
} from '@/lib/weeklyWorkouts';
import type { ModuleAccentKey } from '@/theme/colors';
import { moduleClassNames } from '@/theme/moduleClassNames';
import { Pressable, Text, View } from 'react-native';

interface WeeklyWorkoutCardProps {
  progress: Record<WorkoutType, WeekProgress>;
  selected: WorkoutType;
  onSelect: (type: WorkoutType) => void;
  onEditGoals: () => void;
  accent: ModuleAccentKey;
}

function remaining({ done, goal }: WeekProgress): string {
  if (goal === 0) return 'No goal set';
  return done >= goal ? 'Goal met' : `${goal - done} to go`;
}

/** Chooses between the gym and cardio, with each one's week so far on its button. */
export function WeeklyWorkoutCard({ progress, selected, onSelect, onEditGoals, accent }: WeeklyWorkoutCardProps) {
  const accentClasses = moduleClassNames[accent];
  const daysLeft = daysLeftInWeek();

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between">
        <Text className="text-sm font-semibold text-ink-muted">
          {`This week · ${daysLeft === 1 ? 'last day' : `${daysLeft} days left`}`}
        </Text>
        <Pressable onPress={onEditGoals} hitSlop={8} accessibilityRole="button">
          <Text className={`text-sm ${accentClasses.text}`}>Edit goals</Text>
        </Pressable>
      </View>
      <View className="flex-row gap-2">
        {WORKOUT_TYPES.map((type) => {
          const week = progress[type];
          const active = type === selected;
          const fill = week.goal > 0 ? Math.min(1, week.done / week.goal) : 0;
          return (
            <Pressable
              key={type}
              onPress={() => onSelect(type)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              className={`flex-1 gap-2 rounded-md border p-3 ${
                active ? `${accentClasses.border} ${accentClasses.bgSubtle}` : 'border-border bg-surface'
              }`}>
              <View className="flex-row items-baseline justify-between">
                <Text className={`text-base font-semibold ${active ? accentClasses.text : 'text-ink-muted'}`}>
                  {WORKOUT_TYPE_LABELS[type]}
                </Text>
                <Text className="text-base font-semibold text-ink">
                  {week.goal > 0 ? `${week.done}/${week.goal}` : week.done}
                </Text>
              </View>
              <View className="h-2 overflow-hidden rounded-full bg-surface-raised">
                <View
                  className={`h-2 rounded-full ${accentClasses.bg}`}
                  style={{ width: `${Math.round(fill * 100)}%` }}
                />
              </View>
              <Text className="text-xs text-ink-muted">{remaining(week)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
