import { nextDistanceUnit, type ExerciseDraft, type ExerciseKind } from '@/lib/workouts';
import type { ModuleAccentKey } from '@/theme/colors';
import { moduleClassNames } from '@/theme/moduleClassNames';
import { Pressable, Text, TextInput, View } from 'react-native';
import { inputBaseClassName } from '../ui/TextField';

const KIND_LABELS: Record<ExerciseKind, string> = {
  strength: 'Strength',
  cardio: 'Cardio',
};

const KINDS: ExerciseKind[] = ['strength', 'cardio'];

interface KindToggleProps {
  value: ExerciseKind;
  onChange: (kind: ExerciseKind) => void;
  accent: ModuleAccentKey;
}

/** Picks which set of fields an exercise gets — sets and weight, or distance and time. */
export function KindToggle({ value, onChange, accent }: KindToggleProps) {
  const accentClasses = moduleClassNames[accent];
  return (
    <View className="flex-row gap-2">
      {KINDS.map((kind) => {
        const selected = value === kind;
        return (
          <Pressable
            key={kind}
            onPress={() => onChange(kind)}
            className={`rounded-md border px-3 py-1.5 ${
              selected ? `${accentClasses.border} ${accentClasses.bgSubtle}` : 'border-border bg-surface'
            }`}>
            <Text className={`text-xs ${selected ? accentClasses.text : 'text-ink-muted'}`}>
              {KIND_LABELS[kind]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  className: string;
}

/**
 * Labelled above rather than by placeholder: the placeholder disappears the
 * moment a number is typed, and cardio puts five unmarked boxes in a row.
 */
function Field({ label, value, onChangeText, className }: FieldProps) {
  return (
    <View className="gap-1">
      <Text className="text-xs text-ink-muted">{label}</Text>
      <TextInput
        className={`${inputBaseClassName} px-2 py-1.5 text-center ${className}`}
        placeholderTextColor="#626B7A"
        keyboardType="numeric"
        value={value}
        onChangeText={onChangeText}
      />
    </View>
  );
}

interface ExerciseInputsProps {
  draft: ExerciseDraft;
  onChange: (patch: Partial<ExerciseDraft>) => void;
  /**
   * 'target' is the template editor, where the numbers are a plan rather than a
   * record — a plan has no weight to prescribe.
   */
  mode?: 'log' | 'target';
}

/**
 * The number fields for one exercise. Shared by the in-progress card, the
 * one-off log, and the template editor so a workout is entered the same way
 * wherever it's entered. Wraps rather than scrolls: cardio's five controls
 * don't fit one line on a narrow phone inside a modal.
 */
export function ExerciseInputs({ draft, onChange, mode = 'log' }: ExerciseInputsProps) {
  if (draft.exerciseKind === 'cardio') {
    return (
      <View className="flex-row flex-wrap items-end gap-2">
        <Field label="Sets" value={draft.sets} onChangeText={(t) => onChange({ sets: t })} className="w-14" />
        <Field
          label="Distance"
          value={draft.distance}
          onChangeText={(t) => onChange({ distance: t })}
          className="w-16"
        />
        <Pressable
          onPress={() => onChange({ distanceUnit: nextDistanceUnit(draft.distanceUnit) })}
          className="w-11 rounded-md border border-border bg-surface-raised px-2 py-1.5 active:opacity-80">
          <Text className="text-center text-[14px] text-ink">{draft.distanceUnit}</Text>
        </Pressable>
        <Field
          label="Min"
          value={draft.minutes}
          onChangeText={(t) => onChange({ minutes: t })}
          className="w-14"
        />
        <Field
          label="Sec"
          value={draft.seconds}
          onChangeText={(t) => onChange({ seconds: t })}
          className="w-14"
        />
      </View>
    );
  }

  return (
    <View className="flex-row flex-wrap items-end gap-2">
      <Field label="Sets" value={draft.sets} onChangeText={(t) => onChange({ sets: t })} className="w-16" />
      <Field label="Reps" value={draft.reps} onChangeText={(t) => onChange({ reps: t })} className="w-16" />
      {mode === 'log' && (
        <Field
          label="Weight"
          value={draft.weight}
          onChangeText={(t) => onChange({ weight: t })}
          className="w-20"
        />
      )}
    </View>
  );
}
