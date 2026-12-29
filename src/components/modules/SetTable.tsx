import { describeSet, nextSetLine, setLineDraft, type SetLine, type SetLineDraft } from '@/lib/workouts';
import { colors } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View } from 'react-native';
import { Button } from '../ui/Button';
import { NextFieldInput } from '../ui/NextField';
import { inputBaseClassName } from '../ui/TextField';

// Shared by the header and every row, so the columns line up.
const SET_COLUMN = 'w-8';
const EXPECTED_COLUMN = 'w-20';
const REMOVE_COLUMN = 'w-4';

function hasPlan(expected: SetLine[] | undefined): expected is SetLine[] {
  return expected != null && expected.some((line) => describeSet(line) != null);
}

function SetBadge({ number }: { number: number }) {
  return (
    <View className={`${SET_COLUMN} h-8 items-center justify-center rounded-md bg-surface-raised`}>
      <Text className="text-sm font-medium text-ink">{number}</Text>
    </View>
  );
}

function Header({ showExpected, removable }: { showExpected: boolean; removable: boolean }) {
  return (
    <View className="flex-row items-center gap-2">
      <Text className={`${SET_COLUMN} text-center text-xs text-ink-muted`}>Set</Text>
      {showExpected && (
        <Text className={`${EXPECTED_COLUMN} text-center text-xs text-ink-muted`}>Expected</Text>
      )}
      <Text className="flex-1 text-center text-xs text-ink-muted">lbs</Text>
      <Text className="flex-1 text-center text-xs text-ink-muted">Reps</Text>
      {removable && <View className={REMOVE_COLUMN} />}
    </View>
  );
}

function numberHint(value: number | null | undefined): string | undefined {
  return value == null ? undefined : String(value);
}

interface SetTableProps {
  lines: SetLineDraft[];
  onChange: (lines: SetLineDraft[]) => void;
  /**
   * The template's plan, set by set, shown beside the lines being logged.
   * Left off in the routine editor, where the lines are the plan itself.
   */
  expected?: SetLine[];
  /** Which exercise of the workout this is, for the keyboard's Next button. */
  position: number;
}

/**
 * A strength exercise's sets, one editable line each — how a routine is
 * planned and how a workout is logged alike, so the two read the same.
 */
export function SetTable({ lines, onChange, expected, position }: SetTableProps) {
  const showExpected = hasPlan(expected);

  function updateLine(index: number, patch: Partial<SetLineDraft>) {
    onChange(lines.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  return (
    <View className="gap-2">
      <Header showExpected={showExpected} removable />
      {lines.map((line, index) => {
        const plan = showExpected ? expected[index] : undefined;
        const planText = plan ? describeSet(plan) : null;
        return (
          <View key={index} className="flex-row items-center gap-2">
            <SetBadge number={index + 1} />
            {showExpected && (
              // Tapping what was expected logs it as done, for the sets that
              // went to plan — the rest get typed over.
              <Pressable
                onPress={() => plan && updateLine(index, setLineDraft(plan))}
                disabled={planText == null}
                accessibilityRole="button"
                accessibilityLabel={planText ? `Fill set ${index + 1} with ${planText}` : undefined}
                className={`${EXPECTED_COLUMN} rounded-md py-1.5 active:bg-surface-raised`}>
                <Text className="text-center text-sm text-ink-muted">{planText ?? '—'}</Text>
              </Pressable>
            )}
            <NextFieldInput
              section={position}
              place={index * 2}
              className={`${inputBaseClassName} flex-1 px-2 py-1.5 text-center`}
              placeholderTextColor={colors.inkFaint}
              keyboardType="numeric"
              selectTextOnFocus
              value={line.weight}
              onChangeText={(text) => updateLine(index, { weight: text })}
              placeholder={numberHint(plan?.weight)}
              accessibilityLabel={`Set ${index + 1} weight`}
            />
            <NextFieldInput
              section={position}
              place={index * 2 + 1}
              className={`${inputBaseClassName} flex-1 px-2 py-1.5 text-center`}
              placeholderTextColor={colors.inkFaint}
              keyboardType="numeric"
              selectTextOnFocus
              value={line.reps}
              onChangeText={(text) => updateLine(index, { reps: text })}
              placeholder={numberHint(plan?.reps)}
              accessibilityLabel={`Set ${index + 1} reps`}
            />
            <View className={REMOVE_COLUMN}>
              {lines.length > 1 && (
                <Pressable
                  onPress={() => onChange(lines.filter((_, i) => i !== index))}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove set ${index + 1}`}>
                  <Ionicons name="close" size={16} color={colors.inkMuted} />
                </Pressable>
              )}
            </View>
          </View>
        );
      })}
      <Button
        variant="secondary"
        onPress={() => onChange([...lines, nextSetLine(lines)])}
        className="self-center">
        Add set
      </Button>
    </View>
  );
}

/** Read-only twin of SetTable, for a finished workout. */
export function SetList({ logged, expected }: { logged: SetLine[]; expected: SetLine[] }) {
  const showExpected = hasPlan(expected);
  // Sets planned but never done still get a row, so what was skipped shows.
  const rows = Math.max(logged.length, showExpected ? expected.length : 0, 1);
  return (
    <View className="gap-2">
      <Header showExpected={showExpected} removable={false} />
      {Array.from({ length: rows }, (_, index) => {
        const line = logged[index];
        const plan = showExpected ? expected[index] : undefined;
        return (
          <View key={index} className="flex-row items-center gap-2">
            <SetBadge number={index + 1} />
            {showExpected && (
              <Text className={`${EXPECTED_COLUMN} text-center text-sm text-ink-muted`}>
                {(plan && describeSet(plan)) ?? '—'}
              </Text>
            )}
            <LoggedCell value={line?.weight} />
            <LoggedCell value={line?.reps} />
          </View>
        );
      })}
    </View>
  );
}

function LoggedCell({ value }: { value: number | null | undefined }) {
  return (
    <Text
      className={`flex-1 rounded-md border border-border bg-surface px-2 py-1.5 text-center text-[14px] ${
        value == null ? 'text-ink-faint' : 'text-ink'
      }`}>
      {value == null ? '—' : value}
    </Text>
  );
}
