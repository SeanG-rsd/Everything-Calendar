import type { Entry } from '@/api/types';
import { useEntries } from '@/hooks/useEntries';
import {
  compareTasks,
  generalName,
  isGeneralCollapsed,
  isPrefsEntry,
  isSectionCollapsed,
  isTaskOverdue,
  taskCountLabel,
  taskDueDate,
  taskPriority,
  taskTitle,
} from '@/lib/tasks';
import { useModulesContext } from '@/modules/ModulesContext';
import { colors } from '@/theme/colors';
import { BOTTOM_NAV_CLEARANCE } from '@/theme/layout';
import { getModuleAccentKey } from '@/theme/moduleAccent';
import { moduleClassNames } from '@/theme/moduleClassNames';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, SectionList, Text, View } from 'react-native';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { DueDateChip } from '../ui/DueDateChip';
import { DueDatePicker } from '../ui/DueDatePicker';
import { EditableText } from '../ui/EditableText';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Modal } from '../ui/Modal';
import { PriorityChip } from '../ui/PriorityChip';
import { Spinner } from '../ui/Spinner';
import { TextField } from '../ui/TextField';
import { TaskEditForm, type TaskEditValues } from './TaskEditForm';

interface SectionedChecklistViewProps {
  moduleName: string;
}

interface Group {
  key: string;
  title: string;
  sectionEntry: Entry | null;
  collapsed: boolean;
  /** Every task in the group, collapsed or not — what the header counts. */
  tasks: Entry[];
  /** The rows SectionList actually renders: empty while collapsed. */
  data: Entry[];
}

function isSectionEntry(entry: Entry): boolean {
  return entry.payload.kind === 'section';
}

function getSectionName(entry: Entry): string {
  return typeof entry.payload.name === 'string' ? entry.payload.name : 'Section';
}

const ALL_ENTRIES_LIMIT = 1000;

export function SectionedChecklistView({ moduleName }: SectionedChecklistViewProps) {
  const { findByName, loading: modulesLoading, error: modulesError } = useModulesContext();
  const module = findByName(moduleName);
  const accentKey = getModuleAccentKey(moduleName);
  const accentClasses = moduleClassNames[accentKey];

  const { entries, loading, error, create, update, remove } = useEntries({
    moduleId: module?.id,
    limit: ALL_ENTRIES_LIMIT,
  });

  const [pageError, setPageError] = useState<string | null>(null);

  const [sectionFormOpen, setSectionFormOpen] = useState(false);
  const [newSectionName, setNewSectionName] = useState('');
  const [sectionFormError, setSectionFormError] = useState<string | null>(null);

  const [draftTitles, setDraftTitles] = useState<Record<string, string>>({});
  const [renamingGroups, setRenamingGroups] = useState<ReadonlySet<string>>(() => new Set());

  const [deleteSectionTarget, setDeleteSectionTarget] = useState<Entry | null>(null);
  const [deleteTaskTarget, setDeleteTaskTarget] = useState<Entry | null>(null);
  const [editingTask, setEditingTask] = useState<Entry | null>(null);
  const [editTaskError, setEditTaskError] = useState<string | null>(null);
  const [dueDateTarget, setDueDateTarget] = useState<Entry | null>(null);

  if (modulesLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <Spinner />
      </View>
    );
  }

  if (modulesError || !module) {
    return (
      <View className="flex-1 gap-4 bg-background p-4">
        <ErrorBanner message={modulesError ?? `"${moduleName}" module isn't set up yet.`} />
      </View>
    );
  }

  const sectionEntries = entries.filter(isSectionEntry);
  const taskEntries = entries.filter((entry) => !isSectionEntry(entry) && !isPrefsEntry(entry));
  const prefs = entries.find(isPrefsEntry) ?? null;

  function toGroup(
    key: string,
    title: string,
    sectionEntry: Entry | null,
    tasks: Entry[],
    collapsed: boolean,
  ): Group {
    const sorted = [...tasks].sort(compareTasks);
    return { key, title, sectionEntry, collapsed, tasks: sorted, data: collapsed ? [] : sorted };
  }

  const groups: Group[] = [
    ...sectionEntries.map((sec) =>
      toGroup(
        `section-${sec.id}`,
        getSectionName(sec),
        sec,
        taskEntries.filter((task) => task.payload.sectionId === sec.id),
        isSectionCollapsed(sec),
      ),
    ),
    toGroup(
      'general',
      generalName(prefs),
      null,
      taskEntries.filter((task) => task.payload.sectionId == null),
      isGeneralCollapsed(prefs),
    ),
  ];

  async function handleCreateSection() {
    const name = newSectionName.trim();
    if (!name) return;
    setSectionFormError(null);
    try {
      await create({ payload: { kind: 'section', name } });
      setNewSectionName('');
      setSectionFormOpen(false);
    } catch (err) {
      setSectionFormError((err as Error).message ?? 'Something went wrong.');
    }
  }

  /** Renames come straight from the row — see components/ui/EditableText.tsx. */
  async function handleRename(entry: Entry, field: 'title' | 'name', value: string) {
    setPageError(null);
    try {
      await update(entry.id, { payload: { ...entry.payload, [field]: value } });
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  /**
   * A set rather than one key: opening a second header's rename focuses its
   * input, which blurs — and so commits — the first one on its own. Swapping a
   * single key would unmount the first input mid-edit and drop its draft.
   */
  function setRenaming(groupKey: string, renaming: boolean) {
    setRenamingGroups((prev) => {
      const next = new Set(prev);
      if (renaming) next.add(groupKey);
      else next.delete(groupKey);
      return next;
    });
  }

  /** The General group's name and collapsed state, on an entry made when first needed. */
  async function savePrefs(patch: Record<string, unknown>) {
    setPageError(null);
    try {
      if (prefs) {
        await update(prefs.id, { payload: { ...prefs.payload, ...patch } });
      } else {
        await create({ payload: { kind: 'prefs', ...patch } });
      }
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleAddTask(group: Group) {
    const title = (draftTitles[group.key] ?? '').trim();
    if (!title) return;
    setPageError(null);
    try {
      await create({
        payload: {
          title,
          ...(group.sectionEntry ? { sectionId: group.sectionEntry.id } : {}),
        },
      });
      setDraftTitles((prev) => ({ ...prev, [group.key]: '' }));
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleToggleCollapsed(group: Group) {
    if (!group.sectionEntry) {
      await savePrefs({ generalCollapsed: !group.collapsed });
      return;
    }
    const section = group.sectionEntry;
    setPageError(null);
    try {
      await update(section.id, { payload: { ...section.payload, collapsed: !group.collapsed } });
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleToggle(entry: Entry) {
    setPageError(null);
    try {
      await update(entry.id, { status: entry.status === 'done' ? 'active' : 'done' });
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleUpdateTask(values: TaskEditValues) {
    if (!editingTask) return;
    setEditTaskError(null);
    try {
      await update(editingTask.id, {
        payload: { ...editingTask.payload, priority: values.priority, dueDate: values.dueDate },
      });
      setEditingTask(null);
    } catch (err) {
      setEditTaskError((err as Error).message ?? 'Something went wrong.');
    }
  }

  /** Straight from the row's date chip — there's no form around it to press Save on. */
  async function handleSetDueDate(task: Entry, dueDate: string | null) {
    setPageError(null);
    try {
      await update(task.id, { payload: { ...task.payload, dueDate } });
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleDeleteTask() {
    if (!deleteTaskTarget) return;
    try {
      await remove(deleteTaskTarget.id);
      setDeleteTaskTarget(null);
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleDeleteSection() {
    if (!deleteSectionTarget) return;
    const childTasks = taskEntries.filter(
      (task) => task.payload.sectionId === deleteSectionTarget.id,
    );
    try {
      for (const task of childTasks) {
        await remove(task.id);
      }
      await remove(deleteSectionTarget.id);
      setDeleteSectionTarget(null);
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  return (
    <View className="flex-1 bg-background p-4">
      <View className="mb-4 flex-row items-center justify-between">
        <Text className={`text-xl font-semibold ${accentClasses.text}`}>{moduleName}</Text>
        <Button accent={accentKey} onPress={() => setSectionFormOpen(true)}>
          New section
        </Button>
      </View>
      <ErrorBanner message={error} />
      <ErrorBanner message={pageError} />
      {loading ? (
        <Spinner />
      ) : (
        <SectionList
          sections={groups}
          keyExtractor={(item) => String(item.id)}
          contentContainerClassName={`gap-2 ${BOTTOM_NAV_CLEARANCE}`}
          stickySectionHeadersEnabled={false}
          /* Without this, the first tap anywhere while a name is being edited is
             spent dismissing the keyboard instead of hitting what was tapped. */
          keyboardShouldPersistTaps="handled"
          renderSectionHeader={({ section: group }) => {
            const section = group.sectionEntry;
            return (
              <View className="mb-2 mt-3 gap-2 bg-background">
                {/* The chevron, the name and the count all collapse the section.
                    Renaming lives on the pencil at the end of the line instead, since
                    a tap on the name was too easy to make by accident. */}
                <View className="flex-row items-center gap-2">
                  <Pressable
                    onPress={() => handleToggleCollapsed(group)}
                    hitSlop={8}
                    className="py-1">
                    <Ionicons
                      name={group.collapsed ? 'chevron-forward-outline' : 'chevron-down-outline'}
                      size={14}
                      color={colors.inkFaint}
                    />
                  </Pressable>
                  <View className="flex-1">
                    <EditableText
                      value={group.title}
                      onSubmit={(name) =>
                        section
                          ? handleRename(section, 'name', name)
                          : savePrefs({ generalName: name })
                      }
                      editing={renamingGroups.has(group.key)}
                      onEditingChange={(renaming) => setRenaming(group.key, renaming)}
                      onPressLabel={() => handleToggleCollapsed(group)}
                      className="text-sm font-semibold text-ink-muted"
                      numberOfLines={1}
                    />
                  </View>
                  {group.tasks.length > 0 && (
                    <Pressable
                      onPress={() => handleToggleCollapsed(group)}
                      hitSlop={8}
                      className="rounded-full bg-surface-raised px-2 py-0.5">
                      <Text className="text-xs font-medium text-ink-muted">
                        {taskCountLabel(group.tasks)}
                      </Text>
                    </Pressable>
                  )}
                  {section && (
                    <Pressable onPress={() => setDeleteSectionTarget(section)} hitSlop={8}>
                      <Text className="text-xs text-danger">Delete section</Text>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={() => setRenaming(group.key, true)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Rename ${group.title}`}
                    className="py-1">
                    <Ionicons name="pencil-outline" size={14} color={colors.inkFaint} />
                  </Pressable>
                </View>
                {!group.collapsed && (
                  <>
                    <View className="flex-row items-end gap-2">
                      <View className="flex-1">
                        <TextField
                          label=""
                          placeholder="Add a task…"
                          value={draftTitles[group.key] ?? ''}
                          onChangeText={(text) =>
                            setDraftTitles((prev) => ({ ...prev, [group.key]: text }))
                          }
                          onSubmitEditing={() => handleAddTask(group)}
                          returnKeyType="done"
                        />
                      </View>
                      <Button
                        variant="secondary"
                        onPress={() => handleAddTask(group)}
                        disabled={!(draftTitles[group.key] ?? '').trim()}>
                        Add
                      </Button>
                    </View>
                    {group.tasks.length === 0 && (
                      <Text className="text-xs text-ink-faint">No tasks yet.</Text>
                    )}
                  </>
                )}
              </View>
            );
          }}
          renderItem={({ item }) => {
            const priority = taskPriority(item);
            const dueDate = taskDueDate(item);
            const overdue = isTaskOverdue(item);
            return (
              <View className="mb-2 flex-row items-center justify-between rounded-md border border-border bg-surface p-3">
                <View className="flex-1 flex-row items-center gap-3">
                  <Pressable
                    onPress={() => handleToggle(item)}
                    hitSlop={8}
                    className={`h-5 w-5 items-center justify-center rounded border ${
                      item.status === 'done'
                        ? `${accentClasses.borderStrong} ${accentClasses.bgStrong}`
                        : 'border-border bg-surface'
                    }`}>
                    {item.status === 'done' && <Text className="text-xs text-on-accent">✓</Text>}
                  </Pressable>
                  {/* The chips are each their own target, so they sit beside the
                      title's press area rather than nested inside it. */}
                  <View className="flex-1 gap-1">
                    <EditableText
                      value={taskTitle(item)}
                      onSubmit={(title) => handleRename(item, 'title', title)}
                      className={`text-sm ${
                        item.status === 'done' ? 'text-ink-faint line-through' : 'text-ink'
                      }`}
                    />
                    <View className="flex-row items-center gap-2">
                      <PriorityChip priority={priority} onPress={() => setEditingTask(item)} />
                      <DueDateChip
                        dueDate={dueDate}
                        overdue={overdue}
                        onPress={() => setDueDateTarget(item)}
                      />
                    </View>
                  </View>
                </View>
                <Pressable onPress={() => setDeleteTaskTarget(item)} hitSlop={8}>
                  <Text className="text-xs text-danger">Delete</Text>
                </Pressable>
              </View>
            );
          }}
        />
      )}
      {sectionFormOpen && (
        <Modal title="New section" onClose={() => setSectionFormOpen(false)}>
          <View className="gap-4">
            <ErrorBanner message={sectionFormError} />
            <TextField
              label="Section name"
              value={newSectionName}
              onChangeText={setNewSectionName}
              placeholder="e.g. Math"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleCreateSection}
            />
            <View className="flex-row justify-end gap-2">
              <Button variant="secondary" onPress={() => setSectionFormOpen(false)}>
                Cancel
              </Button>
              <Button
                accent={accentKey}
                onPress={handleCreateSection}
                disabled={!newSectionName.trim()}>
                Create
              </Button>
            </View>
          </View>
        </Modal>
      )}
      {editingTask && (
        <Modal title={taskTitle(editingTask)} onClose={() => setEditingTask(null)}>
          <TaskEditForm
            entry={editingTask}
            onSubmit={handleUpdateTask}
            onCancel={() => setEditingTask(null)}
            submitError={editTaskError}
            accent={accentKey}
          />
        </Modal>
      )}
      {dueDateTarget && (
        <DueDatePicker
          value={taskDueDate(dueDateTarget)}
          onSelect={(next) => handleSetDueDate(dueDateTarget, next)}
          onClose={() => setDueDateTarget(null)}
          accent={accentKey}
        />
      )}
      {deleteTaskTarget && (
        <ConfirmDialog
          title="Delete task"
          message={`Delete "${taskTitle(deleteTaskTarget)}"?`}
          confirmLabel="Delete"
          onConfirm={handleDeleteTask}
          onCancel={() => setDeleteTaskTarget(null)}
        />
      )}
      {deleteSectionTarget && (
        <ConfirmDialog
          title="Delete section"
          message={`Delete "${getSectionName(deleteSectionTarget)}" and its ${
            taskEntries.filter((task) => task.payload.sectionId === deleteSectionTarget.id).length
          } task(s)?`}
          confirmLabel="Delete"
          onConfirm={handleDeleteSection}
          onCancel={() => setDeleteSectionTarget(null)}
        />
      )}
    </View>
  );
}
