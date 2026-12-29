import type { Entry } from '@/api/types';

export type ProjectStatus = 'planning' | 'ready-to-start' | 'in-progress' | 'done';

export const PROJECT_STATUSES: readonly ProjectStatus[] = ['planning', 'ready-to-start', 'in-progress', 'done'];

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: 'Planning',
  'ready-to-start': 'Ready to Start',
  'in-progress': 'In Progress',
  done: 'Done',
};

function isProjectStatus(value: unknown): value is ProjectStatus {
  return typeof value === 'string' && (PROJECT_STATUSES as readonly string[]).includes(value);
}

export function isProjectEntry(entry: Entry): boolean {
  return entry.payload.kind === 'project';
}

export function isProjectTaskEntry(entry: Entry): boolean {
  return entry.payload.kind === 'task';
}

export function projectTitle(entry: Entry): string {
  return typeof entry.payload.title === 'string' ? entry.payload.title : `Project #${entry.id}`;
}

export function projectDescription(entry: Entry): string {
  return typeof entry.payload.description === 'string' ? entry.payload.description : '';
}

export function projectNotes(entry: Entry): string {
  return typeof entry.payload.notes === 'string' ? entry.payload.notes : '';
}

export function projectStartDate(entry: Entry): string | null {
  return typeof entry.payload.startDate === 'string' ? entry.payload.startDate : null;
}

export function projectEndDate(entry: Entry): string | null {
  return typeof entry.payload.endDate === 'string' ? entry.payload.endDate : null;
}

/** Falls back to 'planning' for anything unrecognized, including pre-status-feature entries
 * (which default to the generic entries.status of 'active') and the legacy example seed row. */
export function projectStatus(entry: Entry): ProjectStatus {
  return isProjectStatus(entry.status) ? entry.status : 'planning';
}

/** A project is archived once its 'done' status has survived past the calendar month it was set
 * in (see dailyReset.ts's archiveCompletedProjects) — separate from status itself so changing the
 * status away from 'done' can un-archive it (see ProjectDetailView) without losing information. */
export function isProjectArchived(entry: Entry): boolean {
  return entry.payload.archived === true;
}

/** Roughly how long a project's to-do will take. */
export type Effort = 'easy' | 'medium' | 'hard';

/** Null for one that hasn't been labelled, and for the board's own tasks, which don't have it. */
export function taskEffort(entry: Entry): Effort | null {
  const value = entry.payload.effort;
  if (!isProjectTaskEntry(entry)) return null;
  return value === 'easy' || value === 'medium' || value === 'hard' ? value : null;
}

export function tasksForProject(entries: Entry[], projectId: number): Entry[] {
  return entries.filter((entry) => isProjectTaskEntry(entry) && entry.payload.projectId === projectId);
}

/** The projects the to-do board shows: every one that hasn't been archived. */
export function liveProjects(entries: Entry[]): Entry[] {
  return entries.filter((entry) => isProjectEntry(entry) && !isProjectArchived(entry));
}

/** Their to-dos. An archived project keeps its leftovers, but only on its own page. */
export function liveProjectTasks(entries: Entry[]): Entry[] {
  return liveProjects(entries).flatMap((project) => tasksForProject(entries, project.id));
}

/** The entry a task's column stands for — its project or its board section — or null when it's in neither. */
export function taskColumnId(entry: Entry): number | null {
  const id = isProjectTaskEntry(entry) ? entry.payload.projectId : entry.payload.sectionId;
  return typeof id === 'number' ? id : null;
}

/** Points a task's payload at a column, dropping whatever tied it to the one it came from. */
export function payloadForColumn(
  payload: Record<string, unknown>,
  columnId: number | null,
  isProject: boolean,
): Record<string, unknown> {
  const { kind, projectId, sectionId, ...rest } = payload;
  if (isProject) return { ...rest, kind: 'task', projectId: columnId };
  return columnId == null ? rest : { ...rest, sectionId: columnId };
}
