import type { Entry } from '@/api/types';
import { useEntries } from '@/hooks/useEntries';
import { todayIso } from '@/lib/date';
import {
  compareBoardTasks,
  dueDateProximity,
  generalName,
  isPrefsEntry,
  isTodoEntry,
  sectionName,
  sortedSections,
  taskCounts,
  taskDueDate,
  taskTitle,
  togglePatch,
} from '@/lib/tasks';
import { useModulesContext } from '@/modules/ModulesContext';
import { colors } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { afterModalCloses, BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { DueDatePicker } from '../ui/DueDatePicker';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Modal } from '../ui/Modal';
import { Spinner } from '../ui/Spinner';
import { TextField } from '../ui/TextField';
import { AgendaList } from './AgendaList';
import { QuickAddSheet, type ColumnOption } from './QuickAddSheet';
import { SheetRow } from './SheetRow';
import { TaskDetail } from './TaskDetail';
import { TaskRow } from './TaskRow';

const MODULE_NAME = 'To-Dos';
const ALL_ENTRIES_LIMIT = 10_000;
const COLUMN_GAP = 12;
const EDGE_PADDING = 16;

type ViewMode = 'board' | 'today' | 'upcoming';

const VIEW_LABELS: Record<ViewMode, string> = { board: 'Board', today: 'Today', upcoming: 'Upcoming' };

interface Column {
  /** null for the first column, which holds everything in no section. */
  section: Entry | null;
  name: string;
  tasks: Entry[];
}

/** One modal at a time — see afterModalCloses for why they never swap directly. */
type OpenModal =
  | { type: 'add'; columnId: number | null; dueDate: string | null }
  | { type: 'detail'; task: Entry }
  | { type: 'task-menu'; task: Entry }
  | { type: 'column-menu'; column: Column }
  | { type: 'reschedule'; tasks: Entry[] }
  | { type: 'delete-task'; task: Entry }
  | { type: 'delete-column'; column: Column }
  | { type: 'name-column'; column: Column | null };

export function TaskBoardView() {
  const { findByName, loading: modulesLoading, error: modulesError } = useModulesContext();
  const module = findByName(MODULE_NAME);
  const { width } = useWindowDimensions();
  const { entries, loading, error, create, update, remove } = useEntries({
    moduleId: module?.id,
    limit: ALL_ENTRIES_LIMIT,
  });

  const [view, setView] = useState<ViewMode>('board');
  const [modal, setModal] = useState<OpenModal | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  // Refetches after adding something also raise `loading`; only the first is worth a spinner.
  if (modulesLoading || (loading && entries.length === 0)) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <Spinner />
      </View>
    );
  }

  if (modulesError || !module) {
    return (
      <View className="flex-1 bg-background p-4">
        <ErrorBanner message={modulesError ?? `"${MODULE_NAME}" module isn't set up yet.`} />
      </View>
    );
  }

  const sections = sortedSections(entries);
  const sectionIds = new Set<unknown>(sections.map((section) => section.id));
  const tasks = entries.filter(isTodoEntry);
  const prefs = entries.find(isPrefsEntry) ?? null;

  const columns: Column[] = [
    {
      section: null,
      name: generalName(prefs),
      // Anything pointing at a column that's gone lands here rather than vanishing.
      tasks: tasks.filter((task) => !sectionIds.has(task.payload.sectionId)).sort(compareBoardTasks),
    },
    ...sections.map((section) => ({
      section,
      name: sectionName(section),
      tasks: tasks.filter((task) => task.payload.sectionId === section.id).sort(compareBoardTasks),
    })),
  ];
  const columnOptions: ColumnOption[] = columns.map((column) => ({
    id: column.section?.id ?? null,
    name: column.name,
  }));
  const dueNow = tasks.filter((task) => {
    const dueDate = taskDueDate(task);
    if (task.status === 'done' || !dueDate) return false;
    const proximity = dueDateProximity(dueDate);
    return proximity === 'today' || proximity === 'overdue';
  }).length;

  const columnWidth = Math.min(300, width - EDGE_PADDING * 2 - 32);

  const close = () => setModal(null);

  function swapTo(next: OpenModal) {
    close();
    afterModalCloses(() => setModal(next));
  }

  async function run(action: () => Promise<unknown>) {
    setPageError(null);
    try {
      await action();
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  const toggle = (task: Entry) => run(() => update(task.id, togglePatch(task)));

  function moveTask(task: Entry, columnId: number | null) {
    close();
    return run(() => update(task.id, { payload: { ...task.payload, sectionId: columnId } }));
  }

  function reschedule(targets: Entry[], dueDate: string | null) {
    return run(async () => {
      for (const task of targets) {
        await update(task.id, {
          payload: { ...task.payload, dueDate, ...(dueDate ? {} : { dueTime: null, repeat: null }) },
        });
      }
    });
  }

  function moveColumn(column: Column, direction: -1 | 1) {
    close();
    const index = sections.findIndex((section) => section.id === column.section?.id);
    const target = index + direction;
    if (index === -1 || target < 0 || target >= sections.length) return;
    const reordered = [...sections];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    return run(async () => {
      for (const [sortOrder, section] of reordered.entries()) {
        await update(section.id, { payload: { ...section.payload, sortOrder } });
      }
    });
  }

  async function nameColumn(column: Column | null, name: string) {
    if (!column) await create({ payload: { kind: 'section', name } });
    else if (column.section) await update(column.section.id, { payload: { ...column.section.payload, name } });
    else if (prefs) await update(prefs.id, { payload: { ...prefs.payload, generalName: name } });
    else await create({ payload: { kind: 'prefs', generalName: name } });
    close();
  }

  function deleteColumn(column: Column) {
    close();
    return run(async () => {
      for (const task of column.tasks) await remove(task.id);
      if (column.section) await remove(column.section.id);
    });
  }

  const taskHandlers = {
    onToggle: toggle,
    onOpen: (task: Entry) => setModal({ type: 'detail', task }),
    onMenu: (task: Entry) => setModal({ type: 'task-menu', task }),
  };

  return (
    <View className="flex-1 bg-background">
      <View className="gap-3 px-4 pb-3 pt-4">
        <Text className="text-2xl font-bold text-ink">To-do</Text>
        <View className="flex-row gap-5">
          {(Object.keys(VIEW_LABELS) as ViewMode[]).map((mode) => {
            const active = mode === view;
            return (
              <Pressable
                key={mode}
                onPress={() => setView(mode)}
                hitSlop={8}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                className={`flex-row items-center gap-1.5 border-b-2 pb-1.5 ${active ? 'border-module-tasks' : 'border-transparent'}`}>
                <Text className={`text-[15px] font-medium ${active ? 'text-ink' : 'text-ink-muted'}`}>
                  {VIEW_LABELS[mode]}
                </Text>
                {mode === 'today' && dueNow > 0 && <Text className="text-xs text-ink-muted">{dueNow}</Text>}
              </Pressable>
            );
          })}
        </View>
        <ErrorBanner message={error} />
        <ErrorBanner message={pageError} />
      </View>

      {view === 'board' ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={columnWidth + COLUMN_GAP}
          snapToAlignment="start"
          contentContainerStyle={{ paddingHorizontal: EDGE_PADDING, gap: COLUMN_GAP, paddingBottom: 112 }}>
          {columns.map((column) => (
            <BoardColumn
              key={column.section?.id ?? 'general'}
              column={column}
              width={columnWidth}
              onAdd={() => setModal({ type: 'add', columnId: column.section?.id ?? null, dueDate: null })}
              onColumnMenu={() => setModal({ type: 'column-menu', column })}
              {...taskHandlers}
            />
          ))}
          <Pressable
            onPress={() => setModal({ type: 'name-column', column: null })}
            accessibilityRole="button"
            style={{ width: columnWidth }}
            className="flex-row items-center gap-2 self-start rounded-xl border border-dashed border-border px-4 py-3 active:bg-surface">
            <Ionicons name="add" size={20} color={colors.inkMuted} />
            <Text className="text-[15px] text-ink-muted">Add section</Text>
          </Pressable>
        </ScrollView>
      ) : (
        <AgendaList
          key={view}
          mode={view}
          tasks={tasks}
          columnName={(task) =>
            columns.find((column) => column.section?.id === task.payload.sectionId)?.name ?? columns[0].name
          }
          onReschedule={(targets) => setModal({ type: 'reschedule', tasks: targets })}
          {...taskHandlers}
        />
      )}

      <Pressable
        onPress={() => setModal({ type: 'add', columnId: null, dueDate: view === 'today' ? todayIso() : null })}
        accessibilityRole="button"
        accessibilityLabel="Add task"
        className="absolute bottom-28 right-5 h-14 w-14 items-center justify-center rounded-full bg-module-tasks active:opacity-80">
        <Ionicons name="add" size={30} color={colors.onAccent} />
      </Pressable>

      {modal?.type === 'add' && (
        <QuickAddSheet
          columns={columnOptions}
          initialColumnId={modal.columnId}
          initialDueDate={modal.dueDate}
          onAdd={async (payload) => {
            await create({ payload });
          }}
          onClose={close}
        />
      )}
      {modal?.type === 'detail' && (
        <TaskDetail
          entry={modal.task}
          columns={columnOptions}
          onSave={async (payload) => {
            await update(modal.task.id, { payload });
            close();
          }}
          onDelete={async () => {
            await remove(modal.task.id);
            close();
          }}
        />
      )}
      {modal?.type === 'task-menu' && (
        <BottomSheet onClose={close}>
          <Text className="px-2 pb-2 text-sm font-semibold text-ink-muted" numberOfLines={1}>
            {taskTitle(modal.task)}
          </Text>
          <ScrollView className="shrink">
            <Text className="px-2 pt-2 text-xs text-ink-faint">Move to section</Text>
            {columnOptions.map((option) => {
              const current = sectionIds.has(modal.task.payload.sectionId) ? modal.task.payload.sectionId : null;
              return (
                <SheetRow
                  key={option.id ?? 'general'}
                  icon="arrow-forward"
                  label={option.name}
                  checked={option.id === current}
                  onPress={() => moveTask(modal.task, option.id)}
                />
              );
            })}
          </ScrollView>
          <View className="mt-2 border-t border-border-subtle pt-2">
            <SheetRow
              icon="calendar-outline"
              label="Reschedule"
              onPress={() => swapTo({ type: 'reschedule', tasks: [modal.task] })}
            />
            <SheetRow
              icon="trash-outline"
              label="Delete task"
              danger
              onPress={() => swapTo({ type: 'delete-task', task: modal.task })}
            />
          </View>
        </BottomSheet>
      )}
      {modal?.type === 'column-menu' && (
        <BottomSheet onClose={close}>
          <Text className="px-2 pb-2 text-sm font-semibold text-ink-muted">{modal.column.name}</Text>
          <SheetRow
            icon="pencil-outline"
            label="Rename"
            onPress={() => swapTo({ type: 'name-column', column: modal.column })}
          />
          {modal.column.section && (
            <>
              <SheetRow icon="arrow-back" label="Move left" onPress={() => moveColumn(modal.column, -1)} />
              <SheetRow icon="arrow-forward" label="Move right" onPress={() => moveColumn(modal.column, 1)} />
              <SheetRow
                icon="trash-outline"
                label="Delete section"
                danger
                onPress={() => swapTo({ type: 'delete-column', column: modal.column })}
              />
            </>
          )}
        </BottomSheet>
      )}
      {modal?.type === 'reschedule' && (
        <DueDatePicker
          value={modal.tasks.length === 1 ? taskDueDate(modal.tasks[0]) : null}
          onSelect={(dueDate) => reschedule(modal.tasks, dueDate)}
          onClose={close}
        />
      )}
      {modal?.type === 'name-column' && (
        <ColumnNameDialog
          initialName={modal.column?.name ?? ''}
          title={modal.column ? 'Rename section' : 'New section'}
          onSubmit={(name) => nameColumn(modal.column, name)}
          onClose={close}
        />
      )}
      {modal?.type === 'delete-task' && (
        <ConfirmDialog
          title="Delete task"
          message={`Delete "${taskTitle(modal.task)}"?`}
          confirmLabel="Delete"
          onConfirm={() => {
            close();
            run(() => remove(modal.task.id));
          }}
          onCancel={close}
        />
      )}
      {modal?.type === 'delete-column' && (
        <ConfirmDialog
          title="Delete section"
          message={`Delete "${modal.column.name}" and its ${modal.column.tasks.length} task(s)?`}
          confirmLabel="Delete"
          onConfirm={() => deleteColumn(modal.column)}
          onCancel={close}
        />
      )}
    </View>
  );
}

interface BoardColumnProps {
  column: Column;
  width: number;
  onAdd: () => void;
  onColumnMenu: () => void;
  onToggle: (task: Entry) => void;
  onOpen: (task: Entry) => void;
  onMenu: (task: Entry) => void;
}

function BoardColumn({ column, width, onAdd, onColumnMenu, onToggle, onOpen, onMenu }: BoardColumnProps) {
  return (
    <View style={{ width, maxHeight: '100%' }} className="self-start">
      <View className="flex-row items-center gap-2 border-b border-border px-1 pb-2">
        <Text className="shrink text-[15px] font-semibold text-ink" numberOfLines={1}>
          {column.name}
        </Text>
        <Text className="flex-1 text-sm text-ink-faint">{taskCounts(column.tasks).open}</Text>
        <Pressable
          onPress={onColumnMenu}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`${column.name} options`}>
          <Ionicons name="ellipsis-horizontal" size={18} color={colors.inkMuted} />
        </Pressable>
      </View>
      <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} className="shrink">
        {column.tasks.map((task) => (
          <TaskRow
            key={task.id}
            entry={task}
            onToggle={() => onToggle(task)}
            onPress={() => onOpen(task)}
            onLongPress={() => onMenu(task)}
          />
        ))}
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          className="flex-row items-center gap-3 px-1 py-3 active:opacity-70">
          <Ionicons name="add" size={22} color={colors.inkMuted} />
          <Text className="text-[15px] text-ink-muted">Add task</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

interface ColumnNameDialogProps {
  title: string;
  initialName: string;
  onSubmit: (name: string) => Promise<void>;
  onClose: () => void;
}

function ColumnNameDialog({ title, initialName, onSubmit, onClose }: ColumnNameDialogProps) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!name.trim()) return;
    try {
      await onSubmit(name.trim());
    } catch (err) {
      setError((err as Error).message ?? 'Something went wrong.');
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <View className="gap-4">
        <ErrorBanner message={error} />
        <TextField
          label="Section name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Errands"
          autoFocus
          returnKeyType="done"
          onSubmitEditing={submit}
        />
        <View className="flex-row justify-end gap-2">
          <Button variant="secondary" onPress={onClose}>
            Cancel
          </Button>
          <Button accent="tasks" onPress={submit} disabled={!name.trim()}>
            Save
          </Button>
        </View>
      </View>
    </Modal>
  );
}
