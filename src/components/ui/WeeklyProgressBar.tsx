import { progressBucket, type DayProgress, type ProgressBucket } from '@/lib/goalHistory';
import { Pressable, Text, View } from 'react-native';

interface WeeklyProgressBarProps {
  days: DayProgress[];
  /** Opens the month view. Without it the bar is just a readout. */
  onPress?: () => void;
}

// Tailwind's JIT scanner needs literal class strings — same reasoning as
// theme/moduleClassNames.ts.
const BUCKET_CLASSES: Record<ProgressBucket, string> = {
  none: 'bg-progress-gray',
  red: 'bg-progress-red',
  orange: 'bg-progress-orange',
  yellow: 'bg-progress-yellow',
  green: 'bg-progress-green',
};

export function WeeklyProgressBar({ days, onPress }: WeeklyProgressBarProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      className="mb-4 flex-row justify-between rounded-md border border-border bg-surface px-3 py-3">
      {days.map((day) => (
        <View key={day.date} className="items-center gap-1.5">
          <Text className="text-xs font-medium text-ink-muted">{day.letter}</Text>
          <View className={`h-6 w-6 rounded-full ${BUCKET_CLASSES[progressBucket(day.progress)]}`} />
        </View>
      ))}
    </Pressable>
  );
}
