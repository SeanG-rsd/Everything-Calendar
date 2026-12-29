import type { Entry } from '@/api/types';
import { useEntries } from '@/hooks/useEntries';
import { todayIso } from '@/lib/date';
import {
  liveProjects,
  liveProjectTasks,
  payloadForColumn,
  projectTitle,
  taskColumnId,
  tasksForProject,
} from '@/lib/projects';
import {
  compareBoardTasks,
  dueDateProximity,
  generalName,
  isPrefsEntry,
  isTodoEntry,
  sectionName,
  sortedSections,
  taskDueDate,
  togglePatch,
} from '@/lib/tasks';
import { useModulesContext } from '@/modules/ModulesContext';
import { colors } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { Href } from 'expo-router';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { afterModalCloses, BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Modal } from '../ui/Modal';
import { Spinner } from '../ui/Spinner';
import { TextField } from '../ui/TextField';
import { AgendaList } from './AgendaList';
import type { ColumnOption } from './QuickAddSheet';
import { SheetRow } from './SheetRow';
import { ColumnHeader, ColumnTasks } from './TaskColumn';
import { TaskModals, type TaskModal } from './TaskModals';

const MODULE_NAME = 'To-Dos';
const PROJECTS_MODULE_NAME = 'Projects';
const ALL_ENTRIES_LIMIT = 10_000;
const COLUMN_GAP = 12;
const EDGE_PADDING = 16;

type ViewMode = 'board' | 'today' | 'upcoming';

const VIEW_LABELS: Record<ViewMode, string> = { board: 'Board', today: 'Today', upcoming: 'Upcoming' };

interface Column {
  /** Its section's or project's entry; null for the first column, which holds everything in neither. */
  id: number | null;
  section: Entry | null;
  project: Entry | null;
  name: string;
  tasks: Entry[];
}

type OpenModal =
  | TaskModal
  | { type: 'column-menu'; column: Column }
  | { type: 'delete-column'; column: Column }
  | { type: 'name-column'; column: Column | null };

export function TaskBoardView() {
  const router = useRouter();
  const { findByName, loading: modulesLoading, error: modulesError } = useModulesContext();
  const module = findByName(MODULE_NAME);
  const { width } = useWindowDimensions();
  const todoEntries = useEntries({ moduleId: module?.id, limit: ALL_ENTRIES_LIMIT });
  const { entries, loading, error, create, update, remove } = todoEntries;
  const projectEntries = useEntries({
    moduleId: findByName(PROJECTS_MODULE_NAME)?.id,
    limit: ALL_ENTRIES_LIMIT,
  });

  // A project's own page edits these through its own copy, so catch up on the way back from it.
  const { refetch: refetchProjects } = projectEntries;
  useFocusEffect(
    useCallback(() => {
      refetchProjects();
    }, [refetchProjects]),
  );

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

  const todosModuleId = module.id;
  const sections = sortedSections(entries);
  const sectionIds = new Set<unknown>(sections.map((section) => section.id));
  const todos = entries.filter(isTodoEntry);
  const projects = liveProjects(projectEntries.entries);
  const projectIds = new Set<unknown>(projects.map((project) => project.id));
  const tasks = [...todos, ...liveProjectTasks(projectEntries.entries)];
  const prefs = entries.find(isPrefsEntry) ?? null;

  const columns: Column[] = [
    {
      id: null,
      section: null,
      project: null,
      name: generalName(prefs),
      // Anything pointing at a column that's gone lands here rather than vanishing.
      tasks: todos.filter((task) => !sectionIds.has(task.payload.sectionId)).sort(compareBoardTasks),
    },
    ...sections.map((section) => ({
      id: section.id,
      section,
      project: null,
      name: sectionName(section),
      tasks: todos.filter((task) => task.payload.sectionId === section.id).sort(compareBoardTasks),
    })),
    ...projects.map((project) => ({
      id: project.id,
      section: null,
      project,
      name: projectTitle(project),
      tasks: tasksForProject(projectEntries.entries, project.id).sort(compareBoardTasks),
    })),
  ];
  // Tasks can go into any project, but one without any doesn't take up a column.
  const visibleColumns = columns.filter((column) => !column.project || column.tasks.length > 0);
  const columnOptions: ColumnOption[] = columns.map(({ id, name, project }) => ({ id, name, isProject: project != null }));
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

  /** Project to-dos are kept with their project, not with the board's own. */
  const listOf = (task: Entry) => (task.module_id === todosModuleId ? todoEntries : projectEntries);

  const toggle = (task: Entry) => run(() => listOf(task).update(task.id, togglePatch(task)));

  async function saveTask(task: Entry | null, payload: Record<string, unknown>, columnId: number | null) {
    const isProject = projectIds.has(columnId);
    const target = isProject ? projectEntries : todoEntries;
    const next = payloadForColumn(payload, columnId, isProject);
    if (task && listOf(task) === target) {
      await target.update(task.id, { payload: next });
      return;
    }
    await target.create({ status: task?.status, payload: next });
    // Crossing between the two lists: only let go of the old one once the new one is safely in.
    if (task) await listOf(task).remove(task.id);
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
        <ErrorBanner message={error ?? projectEntries.error} />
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
          {visibleColumns.map((column) => (
            <BoardColumn
              key={column.id ?? 'general'}
              column={column}
              width={columnWidth}
              onAdd={() => setModal({ type: 'add', columnId: column.id, dueDate: null })}
              onHeaderPress={() =>
                column.project
                  ? router.push(`/project/${column.project.id}` as Href)
                  : setModal({ type: 'column-menu', column })
              }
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
            columns.find((column) => column.id === taskColumnId(task))?.name ?? columns[0].name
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

      {modal && !('column' in modal) && (
        <TaskModals
          modal={modal}
          columns={columnOptions}
          onSave={saveTask}
          onRemove={(task) => listOf(task).remove(task.id)}
          run={run}
          onChange={setModal}
        />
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
      {modal?.type === 'name-column' && (
        <ColumnNameDialog
          initialName={modal.column?.name ?? ''}
          title={modal.column ? 'Rename section' : 'New section'}
          onSubmit={(name) => nameColumn(modal.column, name)}
          onClose={close}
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
  /** Opens the project for a project's column, and the column's menu for the rest. */
  onHeaderPress: () => void;
  onToggle: (task: Entry) => void;
  onOpen: (task: Entry) => void;
  onMenu: (task: Entry) => void;
}

function BoardColumn({ column, width, onHeaderPress, ...taskProps }: BoardColumnProps) {
  return (
    <View style={{ width, maxHeight: '100%' }} className="self-start">
      <ColumnHeader name={column.name} tasks={column.tasks}>
        <Pressable
          onPress={onHeaderPress}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={column.project ? `Open ${column.name}` : `${column.name} options`}>
          <Ionicons
            name={column.project ? 'chevron-forward' : 'ellipsis-horizontal'}
            size={18}
            color={colors.inkMuted}
          />
        </Pressable>
      </ColumnHeader>
      <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} className="shrink">
        <ColumnTasks tasks={column.tasks} {...taskProps} />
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
