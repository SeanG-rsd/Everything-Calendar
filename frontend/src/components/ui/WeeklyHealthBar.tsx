import type { DaySectionsMet } from '@/lib/healthHistory';
import { Pressable, Text, View } from 'react-native';
import { DayRing } from './DayRing';

interface WeeklyHealthBarProps {
  days: DaySectionsMet[];
  /** Opens the month view. Without it the bar is just a readout. */
  onPress?: () => void;
}

// 24px matches WeeklyProgressBar's h-6 w-6 dots, so the two bars are the same height.
const SIZE = 24;

export function WeeklyHealthBar({ days, onPress }: WeeklyHealthBarProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      className="mb-4 flex-row justify-between rounded-md border border-border bg-surface px-3 py-3">
      {days.map((day) => (
        <View key={day.date} className="items-center gap-1.5">
          <Text className="text-xs font-medium text-ink-muted">{day.letter}</Text>
          <DayRing diet={day.diet} water={day.water} workout={day.workout} size={SIZE} />
        </View>
      ))}
    </Pressable>
  );
}
