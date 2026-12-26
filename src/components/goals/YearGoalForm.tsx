import type { Entry } from '@/api/types';
import { entryWeightLbs, weightLogsSorted } from '@/lib/weight';
import {
  GOAL_AREAS,
  GOAL_YEAR,
  yearGoal,
  type GoalArea,
  type Milestone,
  type YearGoal,
  type YearGoalType,
} from '@/lib/yearGoals';
import { colors, moduleAccents } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Chip } from '../tasks/Chip';
import { Button } from '../ui/Button';
import { ConfirmDialogBody } from '../ui/ConfirmDialog';
import { ErrorBanner } from '../ui/ErrorBanner';
import { DialogCard, FullScreenModal } from '../ui/Modal';
import { TextField } from '../ui/TextField';

interface YearGoalFormProps {
  /** null for a new goal. */
  entry: Entry | null;
  weightEntries: Entry[];
  savingsEntries: Entry[];
  onSave: (goal: YearGoal) => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
}

const TYPES: { value: YearGoalType; label: string }[] = [
  { value: 'number', label: 'A number to reach' },
  { value: 'check', label: 'Done or not' },
  { value: 'weight', label: 'My weight goal' },
  { value: 'savings', label: 'A savings goal' },
];

const QUARTERS = [1, 2, 3, 4] as const;
const ACCENT = moduleAccents.goals.default;

export function YearGoalForm({ entry, weightEntries, savingsEntries, onSave, onDelete, onClose }: YearGoalFormProps) {
  const existing = entry ? yearGoal(entry) : null;
  const [title, setTitle] = useState(existing?.title ?? '');
  const [area, setArea] = useState<GoalArea>(existing?.area ?? 'Health');
  const [type, setType] = useState<YearGoalType>(existing?.type ?? 'number');
  const [target, setTarget] = useState(existing?.target != null ? String(existing.target) : '');
  const [current, setCurrent] = useState(existing?.current != null ? String(existing.current) : '');
  const [unit, setUnit] = useState(existing?.unit ?? '');
  const [savingsId, setSavingsId] = useState<number | undefined>(existing?.savingsId);
  const [milestones, setMilestones] = useState<Milestone[]>(existing?.milestones ?? []);
  const [quarter, setQuarter] = useState<Milestone['quarter']>(1);
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function withNewMilestone(): Milestone[] {
    const text = milestoneTitle.trim();
    return text ? [...milestones, { id: `${Date.now()}`, quarter, title: text, done: false }] : milestones;
  }

  function addMilestone() {
    setMilestones(withNewMilestone());
    setMilestoneTitle('');
  }

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError((err as Error).message ?? 'Something went wrong.');
    }
  }

  function save() {
    // Opened by mistake and left blank: nothing to keep, nothing to complain about.
    if (!entry && !title.trim()) return onClose();
    if (!title.trim()) return setError('Give the goal a name.');
    if (type === 'number' && !(Number(target) > 0)) return setError('Set a target above zero.');
    if (type === 'number' && !Number.isFinite(Number(current))) return setError('"So far" has to be a number.');
    if (type === 'savings' && savingsId == null) return setError('Pick which savings goal to follow.');

    const logs = weightLogsSorted(weightEntries);
    const latestWeight = logs.length > 0 ? entryWeightLbs(logs[logs.length - 1]) : null;
    return run(() =>
      onSave({
        year: existing?.year ?? GOAL_YEAR,
        title: title.trim(),
        area,
        type,
        milestones: withNewMilestone(),
        ...(type === 'number' ? { target: Number(target), current: Number(current) || 0, unit: unit.trim() } : {}),
        ...(type === 'savings' ? { savingsId } : {}),
        ...(type === 'weight' ? { startWeightLbs: existing?.startWeightLbs ?? latestWeight ?? undefined } : {}),
      }),
    );
  }

  return (
    <FullScreenModal
      title={entry ? 'Edit goal' : `New ${GOAL_YEAR} goal`}
      accent="goals"
      onClose={save}
      overlay={
        confirmingDelete ? (
          <DialogCard title="Delete goal" onClose={() => setConfirmingDelete(false)}>
            <ConfirmDialogBody
              message={`Delete "${existing?.title}"?`}
              confirmLabel="Delete"
              onConfirm={() => run(onDelete)}
              onCancel={() => setConfirmingDelete(false)}
            />
          </DialogCard>
        ) : null
      }>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-6 p-4 pb-12">
        <ErrorBanner message={error} />
        <TextField
          label="Goal"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Read 24 books"
          autoFocus={!entry}
        />

        <View className="gap-2">
          <Text className="text-sm font-medium text-ink-muted">Area</Text>
          <View className="flex-row flex-wrap gap-2">
            {GOAL_AREAS.map((option) => (
              <Chip key={option} label={option} color={area === option ? ACCENT : undefined} selected={area === option} onPress={() => setArea(option)} />
            ))}
          </View>
        </View>

        <View className="gap-2">
          <Text className="text-sm font-medium text-ink-muted">Track it as</Text>
          <View className="flex-row flex-wrap gap-2">
            {TYPES.map((option) => (
              <Chip key={option.value} label={option.label} color={type === option.value ? ACCENT : undefined} selected={type === option.value} onPress={() => setType(option.value)} />
            ))}
          </View>
        </View>

        {type === 'number' && (
          <View className="flex-row gap-3">
            <View className="flex-1">
              <TextField label="So far" value={current} onChangeText={setCurrent} keyboardType="numeric" placeholder="0" />
            </View>
            <View className="flex-1">
              <TextField label="Target" value={target} onChangeText={setTarget} keyboardType="numeric" placeholder="24" />
            </View>
            <View className="flex-1">
              <TextField label="Unit" value={unit} onChangeText={setUnit} placeholder="books" />
            </View>
          </View>
        )}
        {type === 'weight' && (
          <Text className="text-sm text-ink-muted">Follows the goal and weigh-ins in your Weight tab.</Text>
        )}
        {type === 'savings' && (
          <View className="flex-row flex-wrap gap-2">
            {savingsEntries.length === 0 && (
              <Text className="text-sm text-ink-muted">Add a savings goal in the Financial tab first.</Text>
            )}
            {savingsEntries.map((savings) => (
              <Chip
                key={savings.id}
                label={String(savings.payload.title ?? `Goal #${savings.id}`)}
                color={savingsId === savings.id ? ACCENT : undefined}
                selected={savingsId === savings.id}
                onPress={() => setSavingsId(savings.id)}
              />
            ))}
          </View>
        )}

        <View className="gap-2">
          <Text className="text-sm font-medium text-ink-muted">Quarterly milestones (optional)</Text>
          {[...milestones]
            .sort((a, b) => a.quarter - b.quarter)
            .map((milestone) => (
              <View key={milestone.id} className="flex-row items-center gap-3 border-b border-border-subtle py-2">
                <Text className="w-7 text-xs font-semibold text-module-goals">Q{milestone.quarter}</Text>
                <Text className="flex-1 text-[15px] text-ink">{milestone.title}</Text>
                <Pressable
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${milestone.title}`}
                  onPress={() => setMilestones((all) => all.filter((m) => m.id !== milestone.id))}>
                  <Ionicons name="close" size={18} color={colors.inkFaint} />
                </Pressable>
              </View>
            ))}
          <View className="flex-row items-center gap-2">
            {QUARTERS.map((option) => (
              <Chip key={option} label={`Q${option}`} color={quarter === option ? ACCENT : undefined} selected={quarter === option} onPress={() => setQuarter(option)} />
            ))}
          </View>
          <TextInput
            value={milestoneTitle}
            onChangeText={setMilestoneTitle}
            onSubmitEditing={addMilestone}
            submitBehavior="submit"
            returnKeyType="done"
            placeholder={`Add a Q${quarter} milestone`}
            placeholderTextColor={colors.inkFaint}
            className="py-2 text-[15px] text-ink"
          />
        </View>

        {entry && (
          <Button variant="secondary" onPress={() => setConfirmingDelete(true)}>
            Delete goal
          </Button>
        )}
      </ScrollView>
    </FullScreenModal>
  );
}
