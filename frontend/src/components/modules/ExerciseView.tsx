import {
  describeTarget,
  formatDistance,
  formatDuration,
  isCardio,
  unitOf,
  type SessionExercise,
} from '@/lib/workouts';
import { ScrollView, Text, View } from 'react-native';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

interface ExerciseViewProps {
  title: string;
  workout: SessionExercise[];
  onCancel: () => void;
}

/** Read-only twin of the active session's inputs, so a logged set reads the same as a typed one. */
function LoggedValue({ label, value, className }: { label: string; value: string | null; className: string }) {
  return (
    <View className="gap-1">
      <Text className="text-xs text-ink-muted">{label}</Text>
      <Text
        className={`rounded-md border border-border bg-surface px-2 py-1.5 text-center text-[14px] ${
          value == null ? 'text-ink-faint' : 'text-ink'
        } ${className}`}>
        {value == null ? '—' : value}
      </Text>
    </View>
  );
}

function loggedNumber(value: number | null | undefined): string | null {
  return value == null ? null : String(value);
}

/**
 * The view's contents without a <Modal> of its own — same reason as
 * ConfirmDialogBody: iOS won't present a second RN Modal over an open one.
 */
export function ExerciseViewBody({ workout, onCancel }: Omit<ExerciseViewProps, 'title'>) {
  return (
    <>
      {workout.length === 0 ? (
        <Text className="text-sm text-ink-muted">No exercises were logged for this workout.</Text>
      ) : (
        // `shrink` + a capped height keeps a long workout from pushing the
        // footer out of the card — same trick as the exercise editor.
        <ScrollView className="shrink" style={{ maxHeight: 420 }}>
          <View className="gap-3">
            {workout.map((ex, index) => {
              const target = describeTarget(ex);
              return (
                <View key={index} className="gap-1 border-t border-border-subtle pt-2">
                  <Text className="text-sm font-medium text-ink">
                    {ex.title}
                    {target != null && (
                      <Text className="text-xs text-ink-muted">{` (target: ${target})`}</Text>
                    )}
                  </Text>
                  <View className="flex-row flex-wrap gap-2">
                    {isCardio(ex) ? (
                      <>
                        <LoggedValue label="Sets" value={loggedNumber(ex.actualSets)} className="w-14" />
                        <LoggedValue
                          label="Distance"
                          value={formatDistance(ex.distance, unitOf(ex))}
                          className="w-20"
                        />
                        <LoggedValue
                          label="Time"
                          value={formatDuration(ex.durationSeconds)}
                          className="w-16"
                        />
                      </>
                    ) : (
                      <>
                        <LoggedValue label="Sets" value={loggedNumber(ex.actualSets)} className="w-16" />
                        <LoggedValue label="Reps" value={loggedNumber(ex.actualReps)} className="w-16" />
                        <LoggedValue label="Weight" value={loggedNumber(ex.weight)} className="w-20" />
                      </>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}
      <View className="mt-4 flex-row justify-end">
        <Button variant="secondary" onPress={onCancel}>
          Close
        </Button>
      </View>
    </>
  );
}

export function ExerciseView({ title, onCancel, ...body }: ExerciseViewProps) {
  return (
    <Modal title={title} onClose={onCancel}>
      <ExerciseViewBody onCancel={onCancel} {...body} />
    </Modal>
  );
}
