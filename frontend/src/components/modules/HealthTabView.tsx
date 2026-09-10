import { useEntries } from '@/hooks/useEntries';
import { isHistoryEntry } from '@/lib/goalHistory';
import { lastSevenDaysHealth, todayHealthMet, workoutDoneDates } from '@/lib/healthHistory';
import { useModulesContext } from '@/modules/ModulesContext';
import { useNavigation, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { WeeklyHealthBar } from '../ui/WeeklyHealthBar';
import { DietModuleView } from './DietModuleView';
import { SegmentedModulesView } from './SegmentedModulesView';
import { WaterModuleView } from './WaterModuleView';
import { WorkoutModuleView } from './WorkoutModuleView';

// Diet/Water gain one "history" entry per day forever (see db/dailyReset.ts),
// same reason TotalsModuleView bumps its own fetch for Daily Goals.
const ALL_ENTRIES_LIMIT = 10_000;

export function HealthTabView({ action }: { action?: string }) {
  const { findByName, loading: modulesLoading } = useModulesContext();
  const router = useRouter();
  const navigation = useNavigation<{ setParams: (params: { action?: string }) => void }>();

  // Deep links (e.g. the "Log Food" Shortcut) pass ?action=addFood to jump
  // straight into the Add-food prompt. Strip it once consumed, or every later
  // remount of DietModuleView (any Diet/Water/Workout segment switch) reopens
  // the modal. Must go through the screen's own navigation object, not the
  // global `router` — the latter dispatches SET_PARAMS without a `source`, so
  // the root navigator applies it to its own focused route instead of this one.
  useEffect(() => {
    if (action) navigation.setParams({ action: undefined });
  }, [action, navigation]);

  const diet = useEntries({ moduleId: findByName('Daily Diet')?.id, limit: ALL_ENTRIES_LIMIT });
  const water = useEntries({ moduleId: findByName('Water')?.id, limit: ALL_ENTRIES_LIMIT });
  const workout = useEntries({ moduleId: findByName('Daily Workout')?.id, limit: ALL_ENTRIES_LIMIT });

  const weekDays = (() => {
    if (modulesLoading || diet.loading || water.loading || workout.loading) return null;

    const doneDates = workoutDoneDates(workout.entries);
    return lastSevenDaysHealth(
      diet.entries.filter(isHistoryEntry),
      water.entries.filter(isHistoryEntry),
      doneDates,
      todayHealthMet(diet.entries, water.entries, doneDates),
    );
  })();

  return (
    <>
      {weekDays && (
        <View className="bg-background px-4 pt-4">
          <WeeklyHealthBar days={weekDays} onPress={() => router.push('/month')} />
        </View>
      )}
      <SegmentedModulesView
        accent="health"
        sections={[
          {
            name: 'Daily Diet',
            label: 'Diet',
            accent: 'diet',
            render: () => <DietModuleView entries={diet} autoOpenAdd={action === 'addFood'} />,
          },
          { name: 'Water', label: 'Water', accent: 'water', render: () => <WaterModuleView entries={water} /> },
          {
            name: 'Daily Workout',
            label: 'Workout',
            accent: 'workout',
            render: () => <WorkoutModuleView entries={workout} />,
          },
        ]}
      />
    </>
  );
}
