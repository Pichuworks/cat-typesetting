import type { ProjectDocument } from '@/domain/project';

export interface ProjectPackageWorkerResource {
  kind: 'asset' | 'profile' | 'preview';
  key: string;
  blob: Blob;
}

export interface ProjectPackageWorkerJob {
  project: ProjectDocument;
  resources: ProjectPackageWorkerResource[];
  opfsOutputName: string;
  applicationVersion: string;
  createdAt: string;
  cancellationBuffer?: SharedArrayBuffer;
}

export interface ProjectPackageWorkerResult {
  kind: 'opfs-file' | 'unsupported';
  opfsName?: string;
  byteLength?: number;
}

export interface ProjectPackageWorkerApi {
  write(job: ProjectPackageWorkerJob): Promise<ProjectPackageWorkerResult>;
}

export interface ProjectPackageExportResult {
  blob: Blob;
  byteLength: number;
  storage: 'memory' | 'opfs';
  dispose?: () => Promise<void>;
}
