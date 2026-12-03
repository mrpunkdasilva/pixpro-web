import type { EffectiveAiConfig, EffectType } from '@features/projects/data';
import { parseEffectiveAiConfig } from '@features/projects/data';

import type { JobParameters, JobStage, JobStatus, ProcessingJob } from './job.models';

export interface BatchDetailApiResponse {
  id?: string;
  _id?: string;
  projectId?: string;
  projectName?: string;
  imageName?: string;
  sourceImageId?: string;
  effects?: string[] | string;
  effect?: string;
  modelId?: string;
  status: string;
  total?: number;
  processed?: number;
  failed?: number;
  retries?: number;
  errorMessage?: string | null;
  createdAt?: string;
  startedAt?: string;
  finishedAt?: string;
  effectiveAiConfig?: unknown;
  parameters?: unknown;
}

export function toBatchJob(response: BatchDetailApiResponse): ProcessingJob {
  const id = response.id ?? response._id;
  if (!id) {
    throw new Error('batch_id_missing');
  }
  const status = toJobStatus(response.status);
  const createdAt = response.createdAt ?? new Date().toISOString();
  const effectiveAiConfig = toEffectiveAiConfig(response.effectiveAiConfig);
  const parameters = toJobParameters(response.parameters ?? effectiveAiConfig?.parameters);
  const modelId = effectiveAiConfig?.modelId ?? response.modelId ?? null;

  return {
    id,
    imageId: response.sourceImageId ?? '',
    imageName: response.imageName ?? response.sourceImageId ?? id,
    projectId: response.projectId ?? null,
    projectName: response.projectName ?? null,
    effect: toEffectType(firstEffect(response.effects ?? response.effect)),
    modelId,
    status,
    stage: toJobStage(status),
    progress: toProgress(response.total, response.processed, status),
    parameters,
    effectiveAiConfig,
    retries: response.retries ?? 0,
    errorMessage: response.errorMessage ?? null,
    createdAt,
    startedAt: response.startedAt ?? (status === 'queued' ? null : createdAt),
    finishedAt:
      response.finishedAt ??
      (status === 'completed' || status === 'failed' || status === 'cancelled' ? createdAt : null),
  };
}

export function toEffectType(value: string | undefined): EffectType {
  switch (value) {
    case 'detect-objects':
    case 'object-detection':
      return 'object-detection';
    case 'remove-background':
      return 'remove-background';
    case 'upscale':
      return 'upscale';
    default:
      return 'enhance';
  }
}

export function toJobStatus(value: string | undefined): JobStatus {
  switch (value?.toUpperCase()) {
    case 'PROCESSING':
      return 'processing';
    case 'COMPLETED':
      return 'completed';
    case 'PARTIAL':
      return 'partial';
    case 'FAILED':
      return 'failed';
    case 'CANCELLED':
      return 'cancelled';
    default:
      return 'queued';
  }
}

function toJobStage(status: JobStatus): JobStage {
  switch (status) {
    case 'queued':
      return 'queued';
    case 'completed':
      return 'completed';
    case 'failed':
      return 'failed';
    case 'cancelled':
      return 'inference';
    default:
      return 'inference';
  }
}

function toProgress(total: number | undefined, processed: number | undefined, status: JobStatus): number {
  if (!total || total <= 0) {
    return status === 'completed' ? 100 : 0;
  }
  return Math.min(100, Math.round(((processed ?? 0) / total) * 100));
}

function toJobParameters(value: unknown): JobParameters {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, number | boolean] =>
        typeof entry[1] === 'boolean' || (typeof entry[1] === 'number' && Number.isFinite(entry[1])),
    ),
  );
}

function toEffectiveAiConfig(value: unknown): EffectiveAiConfig | null {
  if (!value) {
    return null;
  }
  return parseEffectiveAiConfig(value);
}

function firstEffect(value: string[] | string | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
