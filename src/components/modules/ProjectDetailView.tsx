import type { Entry } from '@/api/types';
import { SafeAreaScreen } from '@/components/layout/SafeAreaScreen';
import { useEntries } from '@/hooks/useEntries';
import { formatDateDisplay, formatDateOnly, parseDateOnly } from '@/lib/date';
import {
  isProjectArchived,
  PROJECT_STATUS_LABELS,
  PROJECT_STATUSES,
  projectDescription,
  projectEndDate,
  projectNotes,
  projectStartDate,
  projectStatus,
  payloadForColumn,
  projectTitle,
  tasksForProject,
  type ProjectStatus,
} from '@/lib/projects';
import { compareBoardTasks, togglePatch } from '@/lib/tasks';
import { useModulesContext } from '@/modules/ModulesContext';
import { colors } from '@/theme/colors';
import { getModuleAccentKey } from '@/theme/moduleAccent';
import { moduleClassNames } from '@/theme/moduleClassNames';
import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { ColumnHeader, ColumnTasks } from '../tasks/TaskColumn';
import { TaskModals, type TaskModal } from '../tasks/TaskModals';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Modal } from '../ui/Modal';
import { Spinner } from '../ui/Spinner';
import { TextField } from '../ui/TextField';

const MODULE_NAME = 'Projects';
const accentKey = getModuleAccentKey(MODULE_NAME);
const accentClasses = moduleClassNames[accentKey];
const ALL_ENTRIES_LIMIT = 1000;

interface ProjectDetailViewProps {
  projectId: number;
}

export function ProjectDetailView({ projectId }: ProjectDetailViewProps) {
  const router = useRouter();
  const { findByName, loading: modulesLoading, error: modulesError } = useModulesContext();
  const module = findByName(MODULE_NAME);

  const { entries, loading, error, create, update, remove } = useEntries({
    moduleId: module?.id,
    limit: ALL_ENTRIES_LIMIT,
  });

  const entry = entries.find((e) => e.id === projectId);
  const tasks = tasksForProject(entries, projectId).sort(compareBoardTasks);

  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [pageError, setPageError] = useState<string | null>(null);
  const [taskModal, setTaskModal] = useState<TaskModal | null>(null);
  const [startPickerOpen, setStartPickerOpen] = useState(false);
  const [endPickerOpen, setEndPickerOpen] = useState(false);

  const scrollRef = useRef<ScrollView>(null);
  const fieldOffsets = useRef<Record<string, number>>({});
  const [focusedField, setFocusedField] = useState<string | null>(null);

  /** Records a field's offset within the scrolled content as it lays out. */
  function rememberOffset(key: string) {
    return (event: LayoutChangeEvent) => {
      fieldOffsets.current[key] = event.nativeEvent.layout.y;
    };
  }

  /**
   * Pulls a field to the top of the viewport so the keyboard — which covers
   * roughly the bottom half — can't sit over what's being typed.
   */
  function scrollFieldIntoView(key: string) {
    const y = fieldOffsets.current[key];
    if (y === undefined) return;
    scrollRef.current?.scrollTo({ y: Math.max(y - 12, 0), animated: true });
  }

  function handleFieldFocus(key: string) {
    setFocusedField(key);
    // Focus moving between fields while the keyboard is already up: no
    // keyboardDidShow follows, so this is the only chance to scroll.
    scrollFieldIntoView(key);
  }

  useEffect(() => {
    if (!focusedField) return;
    // Wait for the keyboard to finish opening: until the view has shrunk,
    // scrollTo() clamps at the old maximum offset and stops short.
    const show = Keyboard.addListener('keyboardDidShow', () => scrollFieldIntoView(focusedField));
    const hide = Keyboard.addListener('keyboardDidHide', () => setFocusedField(null));
    return () => {
      show.remove();
      hide.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusedField]);

  useEffect(() => {
    if (!entry) return;
    setDescription(projectDescription(entry));
    setNotes(projectNotes(entry));
    // Seed local edit state once per project, not on every entry refresh —
    // otherwise saving one field would clobber in-progress edits to the other.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry?.id]);

  async function handleSaveDescription() {
    if (!entry) return;
    try {
      await update(entry.id, { payload: { ...entry.payload, description } });
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleSaveNotes() {
    if (!entry) return;
    try {
      await update(entry.id, { payload: { ...entry.payload, notes } });
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleChangeStartDate(date: string | null) {
    if (!entry) return;
    setPageError(null);
    try {
      await update(entry.id, { payload: { ...entry.payload, startDate: date } });
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleChangeEndDate(date: string | null) {
    if (!entry) return;
    setPageError(null);
    try {
      await update(entry.id, { payload: { ...entry.payload, endDate: date } });
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  function handleStartPickerChange(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === 'android') setStartPickerOpen(false);
    if (event.type === 'set' && selected) handleChangeStartDate(formatDateOnly(selected));
  }

  function handleEndPickerChange(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === 'android') setEndPickerOpen(false);
    if (event.type === 'set' && selected) handleChangeEndDate(formatDateOnly(selected));
  }

  async function handleChangeStatus(status: ProjectStatus) {
    if (!entry) return;
    setPageError(null);
    try {
      // Moving off 'done' un-archives — archiving only ever happens via the
      // end-of-month sweep (see dailyReset.ts), never immediately on status
      // change, but reversing it here is what lets a re-opened project find
      // its way back out of the Archived section without a separate control.
      const nextPayload = status === 'done' ? entry.payload : { ...entry.payload, archived: false };
      await update(entry.id, { status, payload: nextPayload });
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function runTaskAction(action: () => Promise<unknown>) {
    setPageError(null);
    try {
      await action();
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function saveTask(task: Entry | null, payload: Record<string, unknown>) {
    const next = payloadForColumn(payload, projectId, true);
    if (task) await update(task.id, { payload: next });
    else await create({ payload: next });
  }

  // Refetches after adding a task also raise `loading`; only the first is worth a spinner.
  const showSpinner = modulesLoading || (loading && !entry);

  return (
    <SafeAreaScreen>
      <View className="flex-row items-center justify-between border-b border-border px-4 py-3">
        <Text className="flex-1 text-lg font-semibold text-ink" numberOfLines={1}>
          {entry ? projectTitle(entry) : ''}
        </Text>
        <Pressable onPress={() => router.back()} hitSlop={8} className="p-1">
          <Ionicons name="close" size={24} color={colors.inkMuted} />
        </Pressable>
      </View>

      {showSpinner ? (
        <View className="flex-1 items-center justify-center bg-background">
          <Spinner />
        </View>
      ) : modulesError || error || !entry ? (
        <View className="flex-1 gap-4 bg-background p-4">
          <ErrorBanner message={modulesError ?? error ?? 'Project not found.'} />
        </View>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {/*
            Android's window already resizes itself for the keyboard, so only iOS
            needs padding here — adding it on both shrinks the view twice over.
          */}
          <ScrollView
            ref={scrollRef}
            className="flex-1 bg-background"
            contentContainerClassName="gap-6 p-4 pb-24"
            keyboardShouldPersistTaps="handled">
            <ErrorBanner message={pageError} />

            <View className="gap-2">
              <View className="flex-row items-center gap-2">
                <Text className="text-sm font-medium text-ink-muted">Status</Text>
                {isProjectArchived(entry) && (
                  <View className="rounded bg-surface-raised px-1.5 py-0.5">
                    <Text className="text-xs text-ink-faint">Archived</Text>
                  </View>
                )}
              </View>
              <View className="flex-row flex-wrap gap-2">
                {PROJECT_STATUSES.map((status) => {
                  const selected = projectStatus(entry) === status;
                  return (
                    <Pressable
                      key={status}
                      onPress={() => handleChangeStatus(status)}
                      className={`rounded-md border px-3 py-2 ${
                        selected ? `${accentClasses.border} ${accentClasses.bgSubtle}` : 'border-border bg-surface'
                      }`}>
                      <Text className={`text-sm ${selected ? accentClasses.text : 'text-ink-muted'}`}>
                        {PROJECT_STATUS_LABELS[status]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View className="flex-row gap-4">
              <View className="flex-1 gap-2">
                <Text className="text-sm font-medium text-ink-muted">Start date</Text>
                <View className="flex-row gap-2">
                  <Pressable
                    onPress={() => setStartPickerOpen(true)}
                    className="flex-1 rounded-md border border-border bg-surface px-3 py-2">
                    <Text className="text-sm text-ink">
                      {projectStartDate(entry) ? formatDateDisplay(projectStartDate(entry)!) : 'Not set'}
                    </Text>
                  </Pressable>
                  {projectStartDate(entry) && (
                    <Button variant="secondary" onPress={() => handleChangeStartDate(null)}>
                      Clear
                    </Button>
                  )}
                </View>
              </View>

              <View className="flex-1 gap-2">
                <Text className="text-sm font-medium text-ink-muted">End date</Text>
                <View className="flex-row gap-2">
                  <Pressable
                    onPress={() => setEndPickerOpen(true)}
                    className="flex-1 rounded-md border border-border bg-surface px-3 py-2">
                    <Text className="text-sm text-ink">
                      {projectEndDate(entry) ? formatDateDisplay(projectEndDate(entry)!) : 'Not set'}
                    </Text>
                  </Pressable>
                  {projectEndDate(entry) && (
                    <Button variant="secondary" onPress={() => handleChangeEndDate(null)}>
                      Clear
                    </Button>
                  )}
                </View>
              </View>
            </View>

            <View onLayout={rememberOffset('description')}>
              <TextField
                label="Description"
                value={description}
                onChangeText={setDescription}
                onFocus={() => handleFieldFocus('description')}
                onBlur={handleSaveDescription}
                placeholder="Short description…"
              />
            </View>

            <View onLayout={rememberOffset('notes')}>
              <TextField
                label="Notes"
                value={notes}
                onChangeText={setNotes}
                onFocus={() => handleFieldFocus('notes')}
                onBlur={handleSaveNotes}
                placeholder="Notes…"
                multiline
                numberOfLines={6}
                className="min-h-32"
                textAlignVertical="top"
              />
            </View>

            <View>
              <ColumnHeader name="To-dos" tasks={tasks} />
              <ColumnTasks
                tasks={tasks}
                onAdd={() => setTaskModal({ type: 'add', columnId: projectId, dueDate: null })}
                onToggle={(task) => runTaskAction(() => update(task.id, togglePatch(task)))}
                onOpen={(task) => setTaskModal({ type: 'detail', task })}
                onMenu={(task) => setTaskModal({ type: 'task-menu', task })}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      {startPickerOpen && entry && (
        <Modal title="Start date" onClose={() => setStartPickerOpen(false)}>
          <View className="gap-4">
            <DateTimePicker
              value={projectStartDate(entry) ? parseDateOnly(projectStartDate(entry)!) : new Date()}
              mode="date"
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              onChange={handleStartPickerChange}
            />
            <View className="flex-row justify-end">
              <Button accent={accentKey} onPress={() => setStartPickerOpen(false)}>
                Done
              </Button>
            </View>
          </View>
        </Modal>
      )}

      {endPickerOpen && entry && (
        <Modal title="End date" onClose={() => setEndPickerOpen(false)}>
          <View className="gap-4">
            <DateTimePicker
              value={projectEndDate(entry) ? parseDateOnly(projectEndDate(entry)!) : new Date()}
              mode="date"
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              onChange={handleEndPickerChange}
            />
            <View className="flex-row justify-end">
              <Button accent={accentKey} onPress={() => setEndPickerOpen(false)}>
                Done
              </Button>
            </View>
          </View>
        </Modal>
      )}

      {taskModal && entry && (
        <TaskModals
          modal={taskModal}
          columns={[{ id: projectId, name: projectTitle(entry), isProject: true }]}
          onSave={saveTask}
          onRemove={(task) => remove(task.id)}
          run={runTaskAction}
          onChange={setTaskModal}
        />
      )}
    </SafeAreaScreen>
  );
}
