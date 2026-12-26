import type { Entry } from '@/api/types';
import { useEntries } from '@/hooks/useEntries';
import {
  averageProgress,
  GOAL_AREAS,
  GOAL_YEAR,
  readGoal,
  yearElapsed,
  yearGoal,
  yearGoalsFor,
  type GoalReading,
} from '@/lib/yearGoals';
import { useModulesContext } from '@/modules/ModulesContext';
import { colors, moduleAccents } from '@/theme/colors';
import { BOTTOM_NAV_CLEARANCE } from '@/theme/layout';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Spinner } from '../ui/Spinner';
import { YearGoalForm } from './YearGoalForm';

const ALL_ENTRIES_LIMIT = 10_000;

function Bar({ progress, color }: { progress: number; color: string }) {
  return (
    <View className="h-2 overflow-hidden rounded-full bg-surface-raised">
      <View className="h-2 rounded-full" style={{ width: `${progress * 100}%`, backgroundColor: color }} />
    </View>
  );
}

export function YearGoalsView() {
  const { findByName, loading: modulesLoading, error: modulesError } = useModulesContext();
  const module = findByName('Year Goals');
  const { entries, loading, error, create, update, remove } = useEntries({
    moduleId: module?.id,
    limit: ALL_ENTRIES_LIMIT,
  });
  const weight = useEntries({ moduleId: findByName('Weight')?.id, limit: ALL_ENTRIES_LIMIT });
  const savings = useEntries({ moduleId: findByName('Savings Goals')?.id, limit: ALL_ENTRIES_LIMIT });

  /** null while closed, 'new', or the goal being edited. */
  const [editing, setEditing] = useState<Entry | 'new' | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  if (modulesLoading || (loading && entries.length === 0)) return <Spinner />;
  if (modulesError || !module) {
    return (
      <View className="p-4">
        <ErrorBanner message={modulesError ?? `"Year Goals" module isn't set up yet.`} />
      </View>
    );
  }

  const goals = yearGoalsFor(entries, GOAL_YEAR).map((entry) => ({
    entry,
    reading: readGoal(entry, weight.entries, savings.entries),
  }));
  const elapsed = yearElapsed(GOAL_YEAR);
  const average = averageProgress(goals.map((goal) => goal.reading));

  async function run(action: () => Promise<unknown>) {
    setPageError(null);
    try {
      await action();
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  return (
    <View className="flex-1">
      <ScrollView contentContainerClassName={`gap-6 p-4 ${BOTTOM_NAV_CLEARANCE}`}>
        <View className="flex-row items-center justify-between">
          <Text className="text-2xl font-bold text-ink">{GOAL_YEAR} goals</Text>
          <Button accent="goals" onPress={() => setEditing('new')}>
            Add goal
          </Button>
        </View>
        <ErrorBanner message={error} />
        <ErrorBanner message={pageError} />

        {goals.length === 0 ? (
          <Text className="text-[15px] text-ink-muted">
            No goals yet. Add a number to reach, something to finish, or link your weight or savings goal.
          </Text>
        ) : (
          <View className="gap-3">
            <View className="gap-1.5">
              <View className="flex-row justify-between">
                <Text className="text-sm text-ink-muted">Goals achieved</Text>
                <Text className="text-sm font-semibold text-ink">{Math.round(average * 100)}%</Text>
              </View>
              <Bar progress={average} color={moduleAccents.goals.default} />
            </View>
            <View className="gap-1.5">
              <View className="flex-row justify-between">
                <Text className="text-sm text-ink-muted">Year gone by</Text>
                <Text className="text-sm font-semibold text-ink">{Math.round(elapsed * 100)}%</Text>
              </View>
              <Bar progress={elapsed} color={colors.inkFaint} />
            </View>
          </View>
        )}

        {GOAL_AREAS.map((area) => {
          const inArea = goals.filter((goal) => yearGoal(goal.entry).area === area);
          if (inArea.length === 0) return null;
          return (
            <View key={area}>
              <Text className="border-b border-border pb-2 text-[15px] font-semibold text-ink">{area}</Text>
              {inArea.map(({ entry, reading }) => (
                <GoalRow
                  key={entry.id}
                  entry={entry}
                  reading={reading}
                  onEdit={() => setEditing(entry)}
                  onUpdate={(patch) => run(() => update(entry.id, patch))}
                />
              ))}
            </View>
          );
        })}
      </ScrollView>

      {editing && (
        <YearGoalForm
          entry={editing === 'new' ? null : editing}
          weightEntries={weight.entries}
          savingsEntries={savings.entries}
          onSave={async (goal) => {
            const payload = { ...goal };
            if (editing === 'new') await create({ payload });
            else await update(editing.id, { payload });
            setEditing(null);
          }}
          onDelete={async () => {
            if (editing !== 'new') await remove(editing.id);
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </View>
  );
}

interface GoalRowProps {
  entry: Entry;
  reading: GoalReading;
  onEdit: () => void;
  onUpdate: (patch: { status?: string; payload?: Record<string, unknown> }) => void;
}

function GoalRow({ entry, reading, onEdit, onUpdate }: GoalRowProps) {
  const goal = yearGoal(entry);
  const complete = reading.progress >= 1;

  function step(amount: number) {
    onUpdate({ payload: { ...entry.payload, current: Math.max(0, (goal.current ?? 0) + amount) } });
  }

  function toggleMilestone(id: string) {
    onUpdate({
      payload: {
        ...entry.payload,
        milestones: goal.milestones.map((m) => (m.id === id ? { ...m, done: !m.done } : m)),
      },
    });
  }

  return (
    <Pressable
      onPress={onEdit}
      accessibilityHint="Edits this goal"
      className="gap-2 border-b border-border-subtle py-3 active:bg-surface">
      <View className="flex-row items-center gap-3">
        {goal.type === 'check' && (
          <Pressable
            hitSlop={10}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: entry.status === 'done' }}
            accessibilityLabel={`Complete ${goal.title}`}
            onPress={() => onUpdate({ status: entry.status === 'done' ? 'active' : 'done' })}>
            <Ionicons
              name={entry.status === 'done' ? 'checkmark-circle' : 'ellipse-outline'}
              size={24}
              color={moduleAccents.goals.default}
            />
          </Pressable>
        )}
        <View className="flex-1">
          <Text className={`text-[15px] ${complete ? 'text-ink-muted' : 'text-ink'}`}>{goal.title}</Text>
          <Text className="text-xs text-ink-muted">{reading.detail}</Text>
        </View>
        {goal.type === 'number' && (
          <View className="flex-row items-center gap-4">
            <Pressable hitSlop={8} onPress={() => step(-1)} accessibilityRole="button" accessibilityLabel={`Subtract one from ${goal.title}`}>
              <Ionicons name="remove-circle-outline" size={26} color={colors.inkMuted} />
            </Pressable>
            <Pressable hitSlop={8} onPress={() => step(1)} accessibilityRole="button" accessibilityLabel={`Add one to ${goal.title}`}>
              <Ionicons name="add-circle-outline" size={26} color={moduleAccents.goals.default} />
            </Pressable>
          </View>
        )}
        <Text className="w-11 text-right text-sm font-semibold text-ink">{Math.round(reading.progress * 100)}%</Text>
      </View>
      <Bar progress={reading.progress} color={complete ? colors.progress.green : moduleAccents.goals.default} />
      {[...goal.milestones]
        .sort((a, b) => a.quarter - b.quarter)
        .map((milestone) => (
          <Pressable
            key={milestone.id}
            onPress={() => toggleMilestone(milestone.id)}
            hitSlop={4}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: milestone.done }}
            className="flex-row items-center gap-2 py-1">
            <Ionicons name={milestone.done ? 'checkbox' : 'square-outline'} size={18} color={colors.inkMuted} />
            <Text className="text-xs font-semibold text-module-goals">Q{milestone.quarter}</Text>
            <Text className={`flex-1 text-sm ${milestone.done ? 'text-ink-faint line-through' : 'text-ink-muted'}`}>
              {milestone.title}
            </Text>
          </Pressable>
        ))}
    </Pressable>
  );
}
