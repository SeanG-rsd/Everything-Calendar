import type { Entry } from '@/api/types';
import { taskColumnId } from '@/lib/projects';
import { taskDueDate, taskTitle } from '@/lib/tasks';
import { ScrollView, Text, View } from 'react-native';
import { afterModalCloses, BottomSheet } from '../ui/BottomSheet';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { DueDatePicker } from '../ui/DueDatePicker';
import { QuickAddSheet, type ColumnOption } from './QuickAddSheet';
import { SheetRow } from './SheetRow';
import { TaskDetail } from './TaskDetail';

/** One modal at a time — see afterModalCloses for why they never swap directly. */
export type TaskModal =
  | { type: 'add'; columnId: number | null; dueDate: string | null }
  | { type: 'detail'; task: Entry }
  | { type: 'task-menu'; task: Entry }
  | { type: 'reschedule'; tasks: Entry[] }
  | { type: 'delete-task'; task: Entry };

interface TaskModalsProps {
  modal: TaskModal;
  /** Where a task can go. With only one there's nothing to choose, so the choice isn't shown. */
  columns: ColumnOption[];
  /** Writes a task into a column; a null task is a new one. */
  onSave: (task: Entry | null, payload: Record<string, unknown>, columnId: number | null) => Promise<void>;
  onRemove: (task: Entry) => Promise<void>;
  /** Runs what has no form left open to show its error in, and reports it on the page. */
  run: (action: () => Promise<unknown>) => Promise<void>;
  onChange: (next: TaskModal | null) => void;
}

/** Everything that opens from a task list, shared by the board and a project's own to-dos. */
export function TaskModals({ modal, columns, onSave, onRemove, run, onChange }: TaskModalsProps) {
  const close = () => onChange(null);

  function swapTo(next: TaskModal) {
    close();
    afterModalCloses(() => onChange(next));
  }

  function moveTask(task: Entry, columnId: number | null) {
    close();
    return run(() => onSave(task, task.payload, columnId));
  }

  function reschedule(tasks: Entry[], dueDate: string | null) {
    return run(async () => {
      for (const task of tasks) {
        await onSave(
          task,
          { ...task.payload, dueDate, ...(dueDate ? {} : { dueTime: null, repeat: null }) },
          taskColumnId(task),
        );
      }
    });
  }

  switch (modal.type) {
    case 'add':
      return (
        <QuickAddSheet
          columns={columns}
          initialColumnId={modal.columnId}
          initialDueDate={modal.dueDate}
          onAdd={(payload, columnId) => onSave(null, payload, columnId)}
          onClose={close}
        />
      );

    case 'detail':
      return (
        <TaskDetail
          entry={modal.task}
          columns={columns}
          onSave={async (payload, columnId) => {
            await onSave(modal.task, payload, columnId);
            close();
          }}
          onDelete={async () => {
            await onRemove(modal.task);
            close();
          }}
        />
      );

    case 'task-menu': {
      const current = columns.find((column) => column.id === taskColumnId(modal.task))?.id ?? null;
      return (
        <BottomSheet onClose={close}>
          <Text className="px-2 pb-2 text-sm font-semibold text-ink-muted" numberOfLines={1}>
            {taskTitle(modal.task)}
          </Text>
          {columns.length > 1 && (
            <ScrollView className="shrink">
              <Text className="px-2 pt-2 text-xs text-ink-faint">Move to section</Text>
              {columns.map((option) => (
                <SheetRow
                  key={option.id ?? 'general'}
                  icon="arrow-forward"
                  label={option.name}
                  checked={option.id === current}
                  onPress={() => moveTask(modal.task, option.id)}
                />
              ))}
            </ScrollView>
          )}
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
      );
    }

    case 'reschedule':
      return (
        <DueDatePicker
          value={modal.tasks.length === 1 ? taskDueDate(modal.tasks[0]) : null}
          onSelect={(dueDate) => reschedule(modal.tasks, dueDate)}
          onClose={close}
        />
      );

    case 'delete-task':
      return (
        <ConfirmDialog
          title="Delete task"
          message={`Delete "${taskTitle(modal.task)}"?`}
          confirmLabel="Delete"
          onConfirm={() => {
            close();
            run(() => onRemove(modal.task));
          }}
          onCancel={close}
        />
      );
  }
}
