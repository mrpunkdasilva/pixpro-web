import { Injectable, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';

import { ImageApiError } from '@features/images/data';
import type { AiModel } from '@features/images/data';
import type { EffectType } from '@features/projects/data';
import { daysAgo, includesText, normalizeSearch, paginate, wait } from '@features/shared/data';
import type { Paginated } from '@features/shared/data';

import { BatchDetailService } from './batch.service';
import type { JobQuery, JobStage, JobStatus, ProcessingJob } from './job.models';

export type ProcessingFieldErrors = Record<string, string>;

export function validateModelParameters(
  model: AiModel | null | undefined,
  parameters: Record<string, unknown>,
): ProcessingFieldErrors {
  const errors: ProcessingFieldErrors = {};
  if (!model) {
    return errors;
  }
  for (const [key, schema] of Object.entries(model.parameters)) {
    const value = parameters[key];
    if (value === undefined) continue;
    if (schema.type === 'number') {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        errors[key] = 'app.processing.parameters.errors.number';
      } else if (schema.min !== undefined && value < schema.min) {
        errors[key] = 'app.processing.parameters.errors.min';
      } else if (schema.max !== undefined && value > schema.max) {
        errors[key] = 'app.processing.parameters.errors.max';
      }
    } else if (schema.type === 'boolean' && typeof value !== 'boolean') {
      errors[key] = 'app.processing.parameters.errors.boolean';
    } else if (schema.type === 'select' && !schema.enum?.some((option) => option === value)) {
      errors[key] = 'app.processing.parameters.errors.select';
    }
  }
  return errors;
}

export function mapProcessingApiFieldErrors(error: unknown): ProcessingFieldErrors {
  const payload =
    error instanceof ImageApiError
      ? { errors: error.fieldErrors ?? [] }
      : error instanceof HttpErrorResponse
        ? error.error
        : typeof error === 'object' && error !== null && 'error' in error
          ? (error as { error: unknown }).error
          : error;
  if (typeof payload !== 'object' || payload === null || !('errors' in payload)) {
    return {};
  }
  const errors = (payload as { errors: unknown }).errors;
  if (!Array.isArray(errors)) {
    return {};
  }
  return Object.fromEntries(
    errors.flatMap((entry: unknown) => {
      if (typeof entry !== 'object' || entry === null || !('field' in entry)) {
        return [];
      }
      const { field, reason } = entry as { field: unknown; reason?: unknown };
      if (typeof field !== 'string') return [];
      const key = field === 'model' || field === 'modelId' ? 'modelId' : field;
      return [[key, typeof reason === 'string' ? reason : '']];
    }),
  );
}

@Injectable({ providedIn: 'root' })
export class ProcessingService {
  private readonly batchDetails = inject(BatchDetailService);
  private readonly jobsState = signal<ProcessingJob[]>(buildSeedJobs());

  async list(query: JobQuery = {}): Promise<Paginated<ProcessingJob>> {
    await wait();
    const search = normalizeSearch(query.search);
    const status = query.status ?? 'all';
    const effect = query.effect ?? 'all';

    const filtered = this.jobsState()
      .filter(
        (job) =>
          includesText(job.imageName, search) || includesText(job.projectName, search) || includesText(job.id, search),
      )
      .filter((job) => status === 'all' || job.status === status)
      .filter((job) => effect === 'all' || job.effect === effect)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return paginate(filtered, query);
  }

  async get(id: string): Promise<ProcessingJob> {
    try {
      return await this.batchDetails.get(id);
    } catch (error) {
      const local = this.jobsState().find((job) => job.id === id);
      const isLocalCandidate = id.startsWith('job-') || local !== undefined;
      if (!isLocalCandidate || !local) {
        throw error;
      }
      await wait();
      return local;
    }
  }

  async cancel(id: string): Promise<ProcessingJob> {
    await wait();
    return this.patch(id, (job) => {
      if (job.status !== 'queued' && job.status !== 'processing') {
        throw new Error('job_not_cancellable');
      }
      return {
        ...job,
        status: 'cancelled',
        stage: job.stage === 'queued' ? 'queued' : job.stage,
        finishedAt: new Date().toISOString(),
      };
    });
  }

  async retry(id: string): Promise<ProcessingJob> {
    await wait();
    return this.patch(id, (job) => {
      if (job.status !== 'failed' && job.status !== 'cancelled') {
        throw new Error('job_not_retryable');
      }
      return {
        ...job,
        status: 'queued',
        stage: 'queued',
        progress: 0,
        retries: job.retries + 1,
        errorMessage: null,
        startedAt: null,
        finishedAt: null,
      };
    });
  }

  async remove(id: string): Promise<void> {
    await wait();
    const exists = this.jobsState().some((job) => job.id === id);
    if (!exists) {
      throw new Error('job_not_found');
    }
    this.jobsState.update((jobs) => jobs.filter((job) => job.id !== id));
  }

  async advance(id: string): Promise<ProcessingJob> {
    await wait(250);
    return this.patch(id, (job) => {
      if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
        return job;
      }
      const next = nextStep(job.stage);
      const progress = Math.min(100, job.progress + 25);
      const finished = next === 'completed' || next === 'failed';
      return {
        ...job,
        status: next === 'completed' ? 'completed' : next === 'failed' ? 'failed' : 'processing',
        stage: next,
        progress: next === 'completed' ? 100 : progress,
        startedAt: job.startedAt ?? new Date().toISOString(),
        finishedAt: finished ? new Date().toISOString() : job.finishedAt,
        errorMessage: next === 'failed' ? 'model_timeout' : job.errorMessage,
      };
    });
  }

  statusLabelKey(status: JobStatus): string {
    return `app.processing.status.${status}`;
  }

  stageLabelKey(stage: JobStage): string {
    return `app.processing.stage.${stage}`;
  }

  effectLabelKey(effect: EffectType): string {
    return `app.projects.detail.effects.${effect}`;
  }

  private find(id: string): ProcessingJob {
    const job = this.jobsState().find((item) => item.id === id);
    if (!job) {
      throw new Error('job_not_found');
    }
    return job;
  }

  private patch(id: string, updater: (job: ProcessingJob) => ProcessingJob): ProcessingJob {
    let updated: ProcessingJob | null = null;
    this.jobsState.update((jobs) =>
      jobs.map((job) => {
        if (job.id !== id) {
          return job;
        }
        updated = updater(job);
        return updated;
      }),
    );
    if (!updated) {
      throw new Error('job_not_found');
    }
    return updated;
  }
}

function nextStep(stage: JobStage): JobStage {
  switch (stage) {
    case 'queued':
      return 'preprocessing';
    case 'preprocessing':
      return 'inference';
    case 'inference':
      return 'postprocessing';
    default:
      return 'completed';
  }
}

function buildSeedJobs(): ProcessingJob[] {
  const definitions: Array<{
    id: number;
    imageId: string;
    imageName: string;
    projectId: string | null;
    projectName: string | null;
    effect: EffectType;
    status: JobStatus;
    stage: JobStage;
    progress: number;
    retries: number;
    error: string | null;
    days: number;
  }> = [
    {
      id: 1,
      imageId: 'img-11',
      imageName: 'outono-editorial-01.jpg',
      projectId: 'p-1',
      projectName: 'Ensaio Editorial — Outono',
      effect: 'enhance',
      status: 'completed',
      stage: 'completed',
      progress: 100,
      retries: 0,
      error: null,
      days: 0,
    },
    {
      id: 2,
      imageId: 'img-23',
      imageName: 'outono-lifestyle-02.jpg',
      projectId: 'p-1',
      projectName: 'Ensaio Editorial — Outono',
      effect: 'remove-background',
      status: 'processing',
      stage: 'inference',
      progress: 62,
      retries: 0,
      error: null,
      days: 0,
    },
    {
      id: 3,
      imageId: 'img-37',
      imageName: 'outono-produto-03.jpg',
      projectId: 'p-1',
      projectName: 'Ensaio Editorial — Outono',
      effect: 'object-detection',
      status: 'completed',
      stage: 'completed',
      progress: 100,
      retries: 0,
      error: null,
      days: 1,
    },
    {
      id: 4,
      imageId: 'img-41',
      imageName: 'verao-look-01.jpg',
      projectId: 'p-2',
      projectName: 'Catálogo Verão 2026',
      effect: 'upscale',
      status: 'queued',
      stage: 'queued',
      progress: 0,
      retries: 0,
      error: null,
      days: 1,
    },
    {
      id: 5,
      imageId: 'img-53',
      imageName: 'verao-look-02.jpg',
      projectId: 'p-2',
      projectName: 'Catálogo Verão 2026',
      effect: 'enhance',
      status: 'processing',
      stage: 'postprocessing',
      progress: 84,
      retries: 1,
      error: null,
      days: 2,
    },
    {
      id: 6,
      imageId: 'img-67',
      imageName: 'verao-acessorios-03.jpg',
      projectId: 'p-2',
      projectName: 'Catálogo Verão 2026',
      effect: 'object-detection',
      status: 'completed',
      stage: 'completed',
      progress: 100,
      retries: 0,
      error: null,
      days: 2,
    },
    {
      id: 7,
      imageId: 'img-71',
      imageName: 'retrato-corporativo-01.jpg',
      projectId: 'p-3',
      projectName: 'Retratos Corporativos',
      effect: 'upscale',
      status: 'completed',
      stage: 'completed',
      progress: 100,
      retries: 0,
      error: null,
      days: 3,
    },
    {
      id: 8,
      imageId: 'img-83',
      imageName: 'retrato-corporativo-02.jpg',
      projectId: 'p-3',
      projectName: 'Retratos Corporativos',
      effect: 'remove-background',
      status: 'failed',
      stage: 'failed',
      progress: 45,
      retries: 3,
      error: 'model_timeout',
      days: 3,
    },
    {
      id: 9,
      imageId: 'img-97',
      imageName: 'casamento-casal-01.jpg',
      projectId: 'p-4',
      projectName: 'Casamento — Ana & Bruno',
      effect: 'enhance',
      status: 'completed',
      stage: 'completed',
      progress: 100,
      retries: 0,
      error: null,
      days: 4,
    },
    {
      id: 10,
      imageId: 'img-101',
      imageName: 'casamento-cerimonia-02.jpg',
      projectId: 'p-4',
      projectName: 'Casamento — Ana & Bruno',
      effect: 'object-detection',
      status: 'cancelled',
      stage: 'inference',
      progress: 38,
      retries: 0,
      error: null,
      days: 5,
    },
    {
      id: 11,
      imageId: 'img-113',
      imageName: 'imovel-sala-01.jpg',
      projectId: 'p-5',
      projectName: 'Imóveis — Centro',
      effect: 'enhance',
      status: 'completed',
      stage: 'completed',
      progress: 100,
      retries: 0,
      error: null,
      days: 6,
    },
    {
      id: 12,
      imageId: 'img-127',
      imageName: 'imovel-fachada-02.jpg',
      projectId: 'p-5',
      projectName: 'Imóveis — Centro',
      effect: 'upscale',
      status: 'failed',
      stage: 'failed',
      progress: 12,
      retries: 3,
      error: 'provider_unavailable',
      days: 7,
    },
  ];

  return definitions.map((definition) => {
    const createdAt = daysAgo(definition.days);
    const started = definition.status === 'queued' ? null : daysAgo(definition.days);
    const finished =
      definition.status === 'completed' || definition.status === 'failed' || definition.status === 'cancelled'
        ? daysAgo(Math.max(0, definition.days - 1))
        : null;
    return {
      id: `job-${definition.id}`,
      imageId: definition.imageId,
      imageName: definition.imageName,
      projectId: definition.projectId,
      projectName: definition.projectName,
      effect: definition.effect,
      status: definition.status,
      stage: definition.stage,
      progress: definition.progress,
      modelId: modelFor(definition.effect),
      parameters: {},
      effectiveAiConfig: null,
      retries: definition.retries,
      errorMessage: definition.error,
      createdAt,
      startedAt: started,
      finishedAt: finished,
    };
  });
}

function modelFor(effect: EffectType): string {
  switch (effect) {
    case 'remove-background':
      return 'pixpro-bg-v3';
    case 'upscale':
      return 'pixpro-upscale-v2';
    case 'object-detection':
      return 'pixpro-detect-v4';
    default:
      return 'pixpro-enhance-v2';
  }
}
