import type { EffectiveAiConfig, EffectType } from '@features/projects/data';

import type { PageQuery } from '@features/shared/data';

export type JobStatus = 'queued' | 'processing' | 'completed' | 'partial' | 'failed' | 'cancelled';
export type JobStage = 'queued' | 'preprocessing' | 'inference' | 'postprocessing' | 'completed' | 'failed';

export interface ModelParameterSchema {
  key: string;
  type: 'number' | 'boolean' | 'select';
  default: string | number | boolean;
  min?: number;
  max?: number;
  step?: number;
  enum?: Array<string | number | boolean>;
  description: string;
  unit?: string;
}

export type JobParameters = Record<string, string | number | boolean>;

export interface ProcessingJob {
  id: string;
  imageId: string;
  imageName: string;
  projectId: string | null;
  projectName: string | null;
  effect: EffectType;
  modelId: string | null;
  status: JobStatus;
  stage: JobStage;
  progress: number;
  parameters: JobParameters;
  effectiveAiConfig: EffectiveAiConfig | null;
  retries: number;
  errorMessage: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface JobQuery extends PageQuery {
  search?: string;
  status?: JobStatus | 'all';
  effect?: EffectType | 'all';
}
