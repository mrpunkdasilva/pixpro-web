import { TestBed } from '@angular/core/testing';

import {
  BatchDetailService,
  ProcessingService,
  mapProcessingApiFieldErrors,
  validateModelParameters,
} from '@features/processing/data';

const settle = async <T>(promise: Promise<T>, ms = 1000): Promise<T> => {
  await jest.advanceTimersByTimeAsync(ms);
  return promise;
};

const settleReject = async (promise: Promise<unknown>, ms = 1000): Promise<Error> => {
  const outcome = promise.then(
    () => {
      throw new Error('expected_rejection');
    },
    (error: Error) => error,
  );
  await jest.advanceTimersByTimeAsync(ms);
  return outcome;
};

describe('ProcessingService', () => {
  let service: ProcessingService;
  let batchStub: { get: jest.Mock };

  beforeEach(() => {
    jest.useFakeTimers();
    batchStub = { get: jest.fn().mockRejectedValue(new Error('unavailable')) };
    TestBed.configureTestingModule({
      providers: [{ provide: BatchDetailService, useValue: batchStub }],
    });
    service = TestBed.inject(ProcessingService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('lists jobs with pagination', async () => {
    const first = await settle(service.list());
    expect(first.total).toBe(12);
    expect(first.items).toHaveLength(10);

    const second = await settle(service.list({ page: 2 }));
    expect(second.items).toHaveLength(2);
  });

  it('filters jobs by search, status and effect', async () => {
    const byName = await settle(service.list({ search: 'casamento', pageSize: 100 }));
    expect(byName.total).toBe(2);

    const byId = await settle(service.list({ search: 'job-8', pageSize: 100 }));
    expect(byId.total).toBe(1);

    const byStatus = await settle(service.list({ status: 'failed', pageSize: 100 }));
    expect(byStatus.total).toBe(2);
    expect(byStatus.items.every((job) => job.status === 'failed')).toBe(true);

    const byEffect = await settle(service.list({ effect: 'upscale', pageSize: 100 }));
    expect(byEffect.items.every((job) => job.effect === 'upscale')).toBe(true);
  });

  it('gets a job from the API when available', async () => {
    const apiJob = {
      id: 'job-api',
      imageId: 'img-api',
      imageName: 'api.png',
      projectId: 'p-1',
      projectName: 'Projeto',
      effect: 'enhance' as const,
      status: 'completed' as const,
      stage: 'completed' as const,
      progress: 100,
      modelId: 'mdl-project',
      parameters: { quality: 90 },
      effectiveAiConfig: {
        modelId: 'mdl-project',
        name: 'Project model',
        provider: 'PixPro',
        operation: null,
        parameters: { quality: 90 },
        sources: { modelId: 'project' as const, parameters: { quality: 'project' as const } },
        resolvedAt: '2026-01-01T10:00:00.000Z',
      },
      retries: 0,
      errorMessage: null,
      createdAt: '2026-01-01T10:00:00.000Z',
      startedAt: '2026-01-01T10:00:00.000Z',
      finishedAt: '2026-01-01T10:05:00.000Z',
    };
    batchStub.get.mockResolvedValue(apiJob);

    await expect(settle(service.get('job-api'))).resolves.toEqual(apiJob);
    expect(batchStub.get).toHaveBeenCalledWith('job-api');
  });

  it('falls back to memory only for local demo jobs and propagates API errors otherwise', async () => {
    const job = await settle(service.get('job-1'));
    expect(job.imageName).toContain('outono-editorial');

    const missing = await settleReject(service.get('missing'), 400);
    expect(missing.message).toBe('unavailable');

    const apiFailure = await settleReject(service.get('api-123'), 400);
    expect(apiFailure.message).toBe('unavailable');

    const staleLocal = await settleReject(service.get('job-api'), 400);
    expect(staleLocal.message).toBe('unavailable');
  });

  it('cancels queued or processing jobs only', async () => {
    const cancelled = await settle(service.cancel('job-4'));
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.finishedAt).toBeTruthy();

    const notCancellable = await settleReject(service.cancel('job-1'), 400);
    expect(notCancellable.message).toBe('job_not_cancellable');

    const missing = await settleReject(service.cancel('missing'), 400);
    expect(missing.message).toBe('job_not_found');
  });

  it('retries failed or cancelled jobs only', async () => {
    const retried = await settle(service.retry('job-8'));
    expect(retried.status).toBe('queued');
    expect(retried.stage).toBe('queued');
    expect(retried.progress).toBe(0);
    expect(retried.retries).toBe(4);
    expect(retried.errorMessage).toBeNull();

    const notRetryable = await settleReject(service.retry('job-1'), 400);
    expect(notRetryable.message).toBe('job_not_retryable');

    const missing = await settleReject(service.retry('missing'), 400);
    expect(missing.message).toBe('job_not_found');
  });

  it('removes a job and propagates the API error for unknown ids', async () => {
    await settle(service.remove('job-4'));
    const error = await settleReject(service.get('job-4'), 400);
    expect(error.message).toBe('unavailable');

    const missing = await settleReject(service.remove('job-4'), 400);
    expect(missing.message).toBe('job_not_found');
  });

  it('advances a job through every stage', async () => {
    const preprocessing = await settle(service.advance('job-4'), 400);
    expect(preprocessing.status).toBe('processing');
    expect(preprocessing.stage).toBe('preprocessing');
    expect(preprocessing.progress).toBe(25);
    expect(preprocessing.startedAt).toBeTruthy();

    const inference = await settle(service.advance('job-4'), 400);
    expect(inference.stage).toBe('inference');

    const postprocessing = await settle(service.advance('job-4'), 400);
    expect(postprocessing.stage).toBe('postprocessing');

    const completed = await settle(service.advance('job-4'), 400);
    expect(completed.status).toBe('completed');
    expect(completed.stage).toBe('completed');
    expect(completed.progress).toBe(100);
    expect(completed.finishedAt).toBeTruthy();

    const unchanged = await settle(service.advance('job-4'), 400);
    expect(unchanged.status).toBe('completed');
  });

  it('does not advance finished or failed jobs', async () => {
    const failed = await settle(service.advance('job-8'), 400);
    expect(failed.status).toBe('failed');

    const completed = await settle(service.advance('job-1'), 400);
    expect(completed.status).toBe('completed');
  });

  it('returns translation keys for labels', () => {
    expect(service.statusLabelKey('queued')).toBe('app.processing.status.queued');
    expect(service.statusLabelKey('partial')).toBe('app.processing.status.partial');
    expect(service.stageLabelKey('inference')).toBe('app.processing.stage.inference');
    expect(service.effectLabelKey('upscale')).toBe('app.projects.detail.effects.upscale');
  });

  it('validates model parameter bounds without changing values', () => {
    const model = {
      id: 'mdl-test',
      name: 'Test',
      provider: 'PixPro',
      description: 'Test model',
      operation: 'detect-objects' as const,
      parameters: {
        confidence: {
          type: 'number' as const,
          default: 0.5,
          min: 0,
          max: 1,
          step: 0.1,
          description: 'Confidence',
        },
      },
    };
    expect(validateModelParameters(model, { confidence: 0 })).toEqual({});
    expect(validateModelParameters(model, { confidence: 1 })).toEqual({});
    expect(validateModelParameters(model, { confidence: -0.1 })).toEqual({
      confidence: 'app.processing.parameters.errors.min',
    });
    expect(validateModelParameters(model, { confidence: 1.1 })).toEqual({
      confidence: 'app.processing.parameters.errors.max',
    });
  });

  it('maps API parameter and model errors back to form controls', () => {
    expect(
      mapProcessingApiFieldErrors({
        errors: [
          { field: 'parameters.confidence', reason: 'Must be at most 1.' },
          { field: 'model', reason: 'Unknown model.' },
        ],
      }),
    ).toEqual({
      'parameters.confidence': 'Must be at most 1.',
      modelId: 'Unknown model.',
    });
  });
});
