import type { ProjectDocument } from '@/domain/project';
import { ProjectDocumentSchema } from '@/domain/project';

export const HISTORY_LIMIT = 100;

export interface ProjectHistoryEntry {
  label: string;
  project: ProjectDocument;
}

export interface ProjectHistory {
  past: ProjectHistoryEntry[];
  future: ProjectHistoryEntry[];
}

export interface ProjectTransaction {
  label: string;
  before: ProjectDocument;
}

/** Revalidate and detach a serializable project snapshot from caller-owned data. */
export const createProjectSnapshot = (project: ProjectDocument): ProjectDocument =>
  ProjectDocumentSchema.parse(project);

export const projectsEqual = (first: ProjectDocument, second: ProjectDocument) =>
  JSON.stringify(first) === JSON.stringify(second);

export const appendPastEntry = (
  past: readonly ProjectHistoryEntry[],
  entry: ProjectHistoryEntry,
): ProjectHistoryEntry[] => [...past, entry].slice(-HISTORY_LIMIT);
