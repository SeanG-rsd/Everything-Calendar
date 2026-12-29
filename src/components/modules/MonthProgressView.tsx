import { SafeAreaScreen } from '@/components/layout/SafeAreaScreen';
import { useEntries } from '@/hooks/useEntries';
import { isHistoryEntry, progressBucket, type ProgressBucket } from '@/lib/goalHistory';
import { todayHealthMet, workoutDoneDates, type HealthSection } from '@/lib/healthHistory';
import {
  addMonths,
  isSameMonth,
  monthCells,
  monthLabel,
  monthWeeks,
  startOfMonth,
  type MonthDay,
} from '@/lib/monthHistory';
import { WEEKDAY_LABELS } from '@/lib/quickDates';
import { overallProgress } from '@/lib/totals';
import { useModulesContext } from '@/modules/ModulesContext';
import { colors } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { DayRing } from '../ui/DayRing';
import { Spinner } from '../ui/Spinner';

// Diet/Water/Daily Goals each gain one "history" entry per day forever (see
// db/dailyReset.ts), and a month view reaches back through all of them.
const ALL_ENTRIES_LIMIT = 10_000;

const RING_SIZE = 30;
const RING_STROKE = 5;

/** No dot at all for a day with no goals recorded, so "nothing" doesn't read as "0%". */
const BUCKET_COLORS: Record<ProgressBucket, string | null> = {
  none: null,
  red: colors.progress.red,
  orange: colors.progress.orange,
  yellow: colors.progress.yellow,
  green: colors.progress.green,
};

const SECTION_LEGEND: { key: HealthSection; label: string; color: string }[] = [
  { key: 'diet', label: 'Diet', color: colors.progress.red },
  { key: 'water', label: 'Water', color: colors.water.default },
  { key: 'workout', label: 'Workout', color: colors.progress.orange },
];

const GOAL_LEGEND: { bucket: ProgressBucket; label: string }[] = [
  { bucket: 'red', label: 'Under 25%' },
  { bucket: 'orange', label: 'Under 50%' },
  { bucket: 'yellow', label: 'Under 80%' },
  { bucket: 'green', label: '80%+' },
];

function hasAnything(day: MonthDay): boolean {
  return day.diet || day.water || day.workout || day.goalProgress !== null;
}

function LegendDot({ color }: { color: string }) {
  return <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />;
}

/**
 * A month at a glance, combining what the two weekly bars show a week of: the
 * ring is the day's three health goals (see components/ui/WeeklyHealthBar.tsx)
 * and the dot inside it is how far that day's Daily Goals got (see
 * components/ui/WeeklyProgressBar.tsx).
 */
export function MonthProgressView() {
  const router = useRouter();
  const { findByName, loading: modulesLoading } = useModulesContext();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));

  const diet = useEntries({ moduleId: findByName('Daily Diet')?.id, limit: ALL_ENTRIES_LIMIT });
  const water = useEntries({ moduleId: findByName('Water')?.id, limit: ALL_ENTRIES_LIMIT });
  const workout = useEntries({ moduleId: findByName('Daily Workout')?.id, limit: ALL_ENTRIES_LIMIT });
  const goals = useEntries({ moduleId: findByName('Daily Goals')?.id, limit: ALL_ENTRIES_LIMIT });

  const loading =
    modulesLoading || diet.loading || water.loading || workout.loading || goals.loading;

  const weeks = (() => {
    if (loading) return null;

    const doneDates = workoutDoneDates(workout.entries);
    const cells = monthCells(
      month,
      {
        dietHistory: diet.entries.filter(isHistoryEntry),
        waterHistory: water.entries.filter(isHistoryEntry),
        workoutDoneDates: doneDates,
        goalsHistory: goals.entries.filter(isHistoryEntry),
      },
      {
        ...todayHealthMet(diet.entries, water.entries, doneDates),
        goalProgress: overallProgress(goals.entries.filter((entry) => !isHistoryEntry(entry))),
      },
    );
    return monthWeeks(cells);
  })();

  const atCurrentMonth = isSameMonth(month, new Date());
  const recorded = weeks?.flat().filter((day) => day.inMonth && hasAnything(day)).length ?? 0;

  return (
    <SafeAreaScreen>
      <View className="flex-row items-center justify-between border-b border-border px-4 py-3">
        <Text className="flex-1 text-lg font-semibold text-ink">Progress</Text>
        <Pressable onPress={() => router.back()} hitSlop={8} className="p-1">
          <Ionicons name="close" size={24} color={colors.inkMuted} />
        </Pressable>
      </View>

      <View className="flex-row items-center justify-between px-4 py-3">
        <Pressable onPress={() => setMonth(addMonths(month, -1))} hitSlop={8} className="p-1">
          <Ionicons name="chevron-back" size={20} color={colors.inkMuted} />
        </Pressable>
        <Text className="text-base font-semibold text-ink">{monthLabel(month)}</Text>
        {/* Next stops at the current month — there's nothing recorded past today. */}
        <Pressable
          onPress={() => setMonth(addMonths(month, 1))}
          disabled={atCurrentMonth}
          hitSlop={8}
          className="p-1">
          <Ionicons
            name="chevron-forward"
            size={20}
            color={atCurrentMonth ? colors.borderSubtle : colors.inkMuted}
          />
        </Pressable>
      </View>

      {loading || !weeks ? (
        <View className="flex-1 items-center justify-center">
          <Spinner />
        </View>
      ) : (
        <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-12">
          <View className="gap-2 rounded-md border border-border bg-surface p-3">
            <View className="flex-row">
              {WEEKDAY_LABELS.map((letter, index) => (
                <Text
                  key={index}
                  className="flex-1 text-center text-xs font-medium text-ink-muted">
                  {letter}
                </Text>
              ))}
            </View>
            {weeks.map((week) => (
              <View key={week[0].date} className="flex-row">
                {week.map((day) => (
                  <View key={day.date} className="flex-1 items-center gap-1 py-1">
                    <Text
                      className={`text-[10px] ${
                        !day.inMonth
                          ? 'text-transparent'
                          : day.isToday
                            ? 'font-semibold text-ink'
                            : 'text-ink-faint'
                      }`}>
                      {day.day}
                    </Text>
                    {/* Days still to come get no ring rather than three grey arcs —
                        nothing was missed, it just hasn't happened yet. */}
                    {day.inMonth && !day.isFuture ? (
                      <DayRing
                        diet={day.diet}
                        water={day.water}
                        workout={day.workout}
                        centerColor={BUCKET_COLORS[progressBucket(day.goalProgress)]}
                        size={RING_SIZE}
                        stroke={RING_STROKE}
                      />
                    ) : (
                      <View style={{ width: RING_SIZE, height: RING_SIZE }} />
                    )}
                  </View>
                ))}
              </View>
            ))}
          </View>

          {recorded === 0 && (
            <Text className="text-center text-sm text-ink-muted">
              Nothing recorded this month.
            </Text>
          )}

          <View className="gap-3 rounded-md border border-border bg-surface p-3">
            <View className="flex-row items-center gap-3">
              <DayRing
                diet
                water
                workout
                centerColor={colors.progress.green}
                size={RING_SIZE}
                stroke={RING_STROKE}
              />
              <Text className="flex-1 text-xs text-ink-muted">
                The ring is the day&apos;s three health goals. The dot inside it is how far that
                day&apos;s daily goals got.
              </Text>
            </View>
            <View className="flex-row flex-wrap gap-x-4 gap-y-1">
              {SECTION_LEGEND.map((section) => (
                <View key={section.key} className="flex-row items-center gap-1.5">
                  <LegendDot color={section.color} />
                  <Text className="text-xs text-ink-faint">{section.label}</Text>
                </View>
              ))}
            </View>
            <View className="flex-row flex-wrap gap-x-4 gap-y-1">
              {GOAL_LEGEND.map((step) => (
                <View key={step.bucket} className="flex-row items-center gap-1.5">
                  <LegendDot color={BUCKET_COLORS[step.bucket]!} />
                  <Text className="text-xs text-ink-faint">{step.label}</Text>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      )}
    </SafeAreaScreen>
  );
}
