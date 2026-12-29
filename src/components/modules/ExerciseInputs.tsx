import {
  nextDistanceUnit,
  plannedSetsOf,
  type ExerciseDraft,
  type ExerciseKind,
  type SessionExercise,
} from '@/lib/workouts';
import type { ModuleAccentKey } from '@/theme/colors';
import { moduleClassNames } from '@/theme/moduleClassNames';
import { Pressable, Text, View } from 'react-native';
import { NextFieldInput } from '../ui/NextField';
import { inputBaseClassName } from '../ui/TextField';
import { SetTable } from './SetTable';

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
  section: number;
  place: number;
}

/**
 * Labelled above rather than by placeholder: the placeholder disappears the
 * moment a number is typed, and cardio puts five unmarked boxes in a row.
 */
function Field({ label, value, onChangeText, className, section, place }: FieldProps) {
  return (
    <View className="gap-1">
      <Text className="text-xs text-ink-muted">{label}</Text>
      <NextFieldInput
        section={section}
        place={place}
        accessibilityLabel={label}
        className={`${inputBaseClassName} px-2 py-1.5 text-center ${className}`}
        placeholderTextColor="#626B7A"
        keyboardType="numeric"
        selectTextOnFocus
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
   * The template behind an exercise being logged, whose plan shows beside the
   * sets. Left off in the routine editor, where the numbers are the plan.
   */
  target?: SessionExercise;
  /** For cardio logged as a workout of its own, which isn't done in sets. */
  hideSets?: boolean;
  /** Which exercise of the workout this is, so the keyboard's Next button carries on from one to the next. */
  position?: number;
}

/**
 * The number fields for one exercise. Shared by the in-progress card, the
 * one-off log, and the routine editor so a workout is entered the same way
 * wherever it's entered. Cardio's wrap rather than scroll: its five controls
 * don't fit one line on a narrow phone inside a modal.
 */
export function ExerciseInputs({ draft, onChange, target, hideSets = false, position = 0 }: ExerciseInputsProps) {
  if (draft.exerciseKind !== 'cardio') {
    return (
      <SetTable
        lines={draft.setLines}
        onChange={(setLines) => onChange({ setLines })}
        expected={target ? plannedSetsOf(target) : undefined}
        position={position}
      />
    );
  }

  return (
    <View className="flex-row flex-wrap items-end gap-2">
      {!hideSets && (
        <Field
          label="Sets"
          value={draft.sets}
          onChangeText={(t) => onChange({ sets: t })}
          className="w-14"
          section={position}
          place={0}
        />
      )}
      <Field
        label="Distance"
        value={draft.distance}
        onChangeText={(t) => onChange({ distance: t })}
        className="w-16"
        section={position}
        place={1}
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
        section={position}
        place={2}
      />
      <Field
        label="Sec"
        value={draft.seconds}
        onChangeText={(t) => onChange({ seconds: t })}
        className="w-14"
        section={position}
        place={3}
      />
    </View>
  );
}
