import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { NotificationsStore } from '@core/notifications/notifications.store';
import type { RealtimeNotificationEvent } from '@features/notifications/data';
import { JobDetailComponent } from '@features/processing/pages/job-detail';
import { JobsListComponent } from '@features/processing/pages/jobs-list';
import type { ProcessingJob } from '@features/processing/data';
import { ProcessingService } from '@features/processing/data';
import { ImagesService } from '@features/images/data';
import { ToastService } from '@features/shared/notifications';

const job = (overrides: Partial<ProcessingJob> = {}): ProcessingJob => ({
  id: 'job-1',
  imageId: 'img-1',
  imageName: 'Foto.jpg',
  projectId: 'p-1',
  projectName: 'Projeto Editorial',
  effect: 'enhance',
  status: 'processing',
  stage: 'inference',
  progress: 62,
  modelId: 'pixpro-enhance-v2',
  parameters: {},
  effectiveAiConfig: null,
  retries: 0,
  errorMessage: null,
  createdAt: '2026-01-01T10:00:00.000Z',
  startedAt: '2026-01-01T10:01:00.000Z',
  finishedAt: null,
  ...overrides,
});

const processingStub = {
  list: jest.fn(),
  get: jest.fn(),
  create: jest.fn(),
  cancel: jest.fn(),
  retry: jest.fn(),
  remove: jest.fn(),
  advance: jest.fn(),
};

const imagesStub = {
  listAiModels: jest.fn().mockResolvedValue([
    {
      id: 'mdl-project',
      name: 'Project detector',
      provider: 'PixPro',
      description: 'Detector',
      operation: 'detect-objects',
      parameters: {
        confidence: {
          type: 'number',
          default: 0.5,
          min: 0,
          max: 1,
          description: 'Confidence threshold',
        },
      },
    },
  ]),
};

const toastStub = {
  success: jest.fn(),
  info: jest.fn(),
  warning: jest.fn(),
  danger: jest.fn(),
  show: jest.fn(),
  dismiss: jest.fn(),
  messages: jest.fn(() => []),
};

const render = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  fixture.detectChanges();
  await Promise.resolve();
  await Promise.resolve();
  fixture.detectChanges();
};

describe('JobsListComponent', () => {
  let fixture: ComponentFixture<JobsListComponent>;
  let component: JobsListComponent;

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    processingStub.list.mockResolvedValue({
      items: [job(), job({ id: 'job-2', status: 'failed', stage: 'failed' })],
      total: 12,
      page: 1,
      pageSize: 8,
    });
    processingStub.cancel.mockResolvedValue(job({ status: 'cancelled' }));
    processingStub.retry.mockResolvedValue(job({ status: 'queued', stage: 'queued' }));
    processingStub.remove.mockResolvedValue(undefined);
    imagesStub.listAiModels.mockResolvedValue([
      {
        id: 'mdl-project',
        name: 'Project detector',
        provider: 'PixPro',
        description: 'Detector',
        operation: 'detect-objects',
        parameters: {
          confidence: {
            type: 'number',
            default: 0.5,
            min: 0,
            max: 1,
            description: 'Confidence threshold',
          },
        },
      },
    ]);

    await TestBed.configureTestingModule({
      imports: [JobsListComponent],
      providers: [
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
        { provide: ProcessingService, useValue: processingStub },
        { provide: ImagesService, useValue: imagesStub },
        { provide: ToastService, useValue: toastStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(JobsListComponent);
    component = fixture.componentInstance;
    await render(fixture);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('loads and renders jobs', () => {
    expect(processingStub.list).toHaveBeenCalledWith({
      search: '',
      status: 'all',
      effect: 'all',
      page: 1,
      pageSize: 8,
    });
    expect(fixture.nativeElement.textContent).toContain('Foto.jpg');
    expect(fixture.nativeElement.querySelector('ds-pagination')).toBeTruthy();
  });

  it('handles load errors, pagination and filters', async () => {
    processingStub.list.mockRejectedValueOnce(new Error('boom'));
    await component.load();
    fixture.detectChanges();
    expect(component.error()).toBe(true);
    expect(fixture.nativeElement.querySelector('ds-alert')).toBeTruthy();

    const loadSpy = jest.spyOn(component, 'load');
    component.retryLoad();
    component.changePage(2);
    expect(loadSpy).toHaveBeenCalledTimes(2);

    component.searchControl.setValue('foto');
    await jest.advanceTimersByTimeAsync(300);
    expect(processingStub.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'foto' }));

    component.statusControl.setValue('failed');
    expect(processingStub.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'failed' }));

    component.effectControl.setValue('upscale');
    component.clearFilters();
    expect(component.searchControl.value).toBe('');
    expect(component.statusControl.value).toBe('all');
    expect(component.effectControl.value).toBe('all');
    expect(component.hasFilters()).toBe(false);
  });

  it('cancels jobs and reports failures', async () => {
    expect(component.canCancel(job())).toBe(true);
    expect(component.canCancel(job({ status: 'completed' }))).toBe(false);
    expect(component.canRetry(job({ status: 'failed' }))).toBe(true);
    expect(component.canRetry(job())).toBe(false);

    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    await component.cancel(job());
    expect(processingStub.cancel).toHaveBeenCalledWith('job-1');
    expect(toastStub.success).toHaveBeenCalledWith('app.processing.toast.cancelled');
    expect(loadSpy).toHaveBeenCalled();

    processingStub.cancel.mockRejectedValueOnce(new Error('boom'));
    await component.cancel(job());
    expect(toastStub.danger).toHaveBeenCalledWith('app.processing.toast.cancelError');

    component.busyId.set('job-1');
    const calls = processingStub.cancel.mock.calls.length;
    await component.cancel(job());
    expect(processingStub.cancel).toHaveBeenCalledTimes(calls);
  });

  it('retries jobs and reports failures', async () => {
    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    const failed = job({ status: 'failed' });
    await component.retryJob(failed);
    expect(processingStub.retry).toHaveBeenCalledWith('job-1');
    expect(toastStub.success).toHaveBeenCalledWith('app.processing.toast.retried');
    expect(loadSpy).toHaveBeenCalled();

    processingStub.retry.mockRejectedValueOnce(new Error('boom'));
    await component.retryJob(failed);
    expect(toastStub.danger).toHaveBeenCalledWith('app.processing.toast.retryError');

    component.busyId.set('job-1');
    const calls = processingStub.retry.mock.calls.length;
    await component.retryJob(failed);
    expect(processingStub.retry).toHaveBeenCalledTimes(calls);
  });

  it('deletes jobs and adjusts the page', async () => {
    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.page.set(2);
    component.jobs.set([job()]);

    component.askDelete(job());
    component.cancelDelete();
    expect(component.deleteTarget()).toBeNull();

    component.askDelete(job());
    await component.confirmDelete();
    expect(processingStub.remove).toHaveBeenCalledWith('job-1');
    expect(toastStub.success).toHaveBeenCalledWith('app.processing.toast.deleted');
    expect(loadSpy).toHaveBeenCalledWith(1);

    component.deleteTarget.set(null);
    await component.confirmDelete();

    component.deleting.set(true);
    component.askDelete(job());
    component.cancelDelete();
    expect(component.deleteTarget()).not.toBeNull();

    component.deleting.set(false);
    processingStub.remove.mockRejectedValueOnce(new Error('boom'));
    await component.confirmDelete();
    expect(toastStub.danger).toHaveBeenCalledWith('app.processing.toast.deleteError');
  });

  it('maps statuses, stages and effects', () => {
    expect(component.statusVariant('completed')).toBe('success');
    expect(component.statusVariant('failed')).toBe('danger');
    expect(component.statusVariant('processing')).toBe('info');
    expect(component.statusVariant('cancelled')).toBe('neutral');
    expect(component.statusVariant('queued')).toBe('warning');
    expect(component.statusKey('queued')).toBe('app.processing.status.queued');
    expect(component.stageKey(job())).toBe('app.processing.stage.inference');
    expect(component.effectKey('enhance')).toBe('app.projects.detail.effects.enhance');
  });
});

describe('JobDetailComponent', () => {
  let fixture: ComponentFixture<JobDetailComponent>;
  let component: JobDetailComponent;

  beforeEach(async () => {
    jest.clearAllMocks();
    processingStub.get.mockResolvedValue(job());
    processingStub.cancel.mockResolvedValue(job({ status: 'cancelled' }));
    processingStub.retry.mockResolvedValue(job({ status: 'queued', stage: 'queued' }));
    processingStub.advance.mockResolvedValue(job({ progress: 87 }));
    processingStub.remove.mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [JobDetailComponent],
      providers: [
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
        { provide: ImagesService, useValue: imagesStub },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => 'job-1' } } },
        },
        { provide: ProcessingService, useValue: processingStub },
        { provide: ToastService, useValue: toastStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(JobDetailComponent);
    component = fixture.componentInstance;
    await render(fixture);
  });

  it('loads the job and handles failures', async () => {
    expect(component.job()?.id).toBe('job-1');
    expect(component.canCancel()).toBe(true);
    expect(component.canRetry()).toBe(false);

    processingStub.get.mockRejectedValueOnce(new Error('boom'));
    await component.load();
    fixture.detectChanges();
    expect(component.error()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('app.processing.detail.notFoundTitle');

    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.retryLoad();
    expect(loadSpy).toHaveBeenCalled();
  });

  it('reloads the open job when a completion event arrives', async () => {
    const store = TestBed.inject(NotificationsStore);
    const before = processingStub.get.mock.calls.length;
    processingStub.get.mockResolvedValueOnce(
      job({ status: 'completed', stage: 'completed', finishedAt: '2026-11-30T12:05:00.000Z' }),
    );

    const event: RealtimeNotificationEvent = {
      eventId: 'evt-job-detail',
      type: 'processing.completed',
      version: 1,
      occurredAt: '2026-11-30T12:05:00.000Z',
      payload: { jobId: 'job-1', imageId: 'img-1', name: 'Foto.jpg' },
    };
    store.ingest(event);
    TestBed.flushEffects();
    await render(fixture);

    expect(processingStub.get.mock.calls.length).toBeGreaterThan(before);
    expect(component.job()?.status).toBe('completed');
  });

  it('cancels and retries the job', async () => {
    await component.cancel();
    expect(processingStub.cancel).toHaveBeenCalledWith('job-1');
    expect(toastStub.success).toHaveBeenCalledWith('app.processing.toast.cancelled');

    await component.retryJob();
    expect(processingStub.retry).toHaveBeenCalledWith('job-1');
    expect(toastStub.success).toHaveBeenCalledWith('app.processing.toast.retried');

    processingStub.cancel.mockRejectedValueOnce(new Error('boom'));
    await component.cancel();
    expect(toastStub.danger).toHaveBeenCalledWith('app.processing.toast.cancelError');

    processingStub.retry.mockRejectedValueOnce(new Error('boom'));
    await component.retryJob();
    expect(toastStub.danger).toHaveBeenCalledWith('app.processing.toast.retryError');

    component.busy.set(true);
    const calls = processingStub.cancel.mock.calls.length;
    await component.cancel();
    expect(processingStub.cancel).toHaveBeenCalledTimes(calls);

    component.busy.set(false);
    component.job.set(null);
    await component.cancel();
    await component.retryJob();
    expect(processingStub.cancel).toHaveBeenCalledTimes(calls);
  });

  it('advances the job and reports failures', async () => {
    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    await component.advance();
    expect(processingStub.advance).toHaveBeenCalledWith('job-1');
    expect(loadSpy).toHaveBeenCalled();

    processingStub.advance.mockRejectedValueOnce(new Error('boom'));
    await component.advance();
    expect(toastStub.danger).toHaveBeenCalledWith('app.processing.toast.advanceError');

    component.busy.set(true);
    const calls = processingStub.advance.mock.calls.length;
    await component.advance();
    expect(processingStub.advance).toHaveBeenCalledTimes(calls);

    component.busy.set(false);
    component.job.set(null);
    await component.advance();
    expect(processingStub.advance).toHaveBeenCalledTimes(calls);
  });

  it('deletes the job and reports failures', async () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    component.deleteTarget.set(null);
    await component.confirmDelete();

    component.askDelete();
    component.cancelDelete();
    expect(component.deleteTarget()).toBeNull();

    component.askDelete();
    await component.confirmDelete();
    expect(processingStub.remove).toHaveBeenCalledWith('job-1');
    expect(navigate).toHaveBeenCalledWith('/processing');

    component.deleting.set(true);
    component.askDelete();
    component.cancelDelete();
    expect(component.deleteTarget()).not.toBeNull();

    component.deleting.set(false);
    processingStub.remove.mockRejectedValueOnce(new Error('boom'));
    await component.confirmDelete();
    expect(toastStub.danger).toHaveBeenCalledWith('app.processing.toast.deleteError');
  });

  it('computes stage states for every scenario', () => {
    component.job.set(null);
    expect(component.stageState('queued')).toBe('pending');

    component.job.set(job({ stage: 'inference', status: 'processing' }));
    expect(component.stageState('queued')).toBe('done');
    expect(component.stageState('inference')).toBe('active');
    expect(component.stageState('completed')).toBe('pending');

    component.job.set(job({ stage: 'completed', status: 'completed' }));
    expect(component.stageState('completed')).toBe('done');
    expect(component.stageState('inference')).toBe('done');

    component.job.set(job({ stage: 'failed', status: 'failed' }));
    expect(component.stageState('queued')).toBe('done');
    expect(component.stageState('preprocessing')).toBe('done');
    expect(component.stageState('inference')).toBe('done');
    expect(component.stageState('postprocessing')).toBe('pending');
  });

  it('exposes retry state and label helpers', () => {
    component.job.set(job({ status: 'failed' }));
    expect(component.canRetry()).toBe(true);
    expect(component.canCancel()).toBe(false);

    expect(component.statusVariant('completed')).toBe('success');
    expect(component.statusVariant('failed')).toBe('danger');
    expect(component.statusVariant('processing')).toBe('info');
    expect(component.statusVariant('cancelled')).toBe('neutral');
    expect(component.statusVariant('queued')).toBe('warning');
    expect(component.statusKey('cancelled')).toBe('app.processing.status.cancelled');
    expect(component.stageKey('postprocessing')).toBe('app.processing.stage.postprocessing');
    expect(component.effectKey('upscale')).toBe('app.projects.detail.effects.upscale');
  });

  it('shows the effective AI configuration inherited from the project', () => {
    const effective = {
      modelId: 'mdl-project',
      name: 'Project upscaler',
      provider: 'PixPro',
      operation: 'upscale' as const,
      parameters: { confidence: 0.8 },
      sources: { modelId: 'project' as const, parameters: { confidence: 'project' as const } },
      resolvedAt: '2026-01-02T10:00:00.000Z',
    };
    component.job.set(job({ effectiveAiConfig: effective }));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('app.processing.detail.aiConfig.title');
    expect(text).toContain('Project upscaler');
    expect(text).toContain('Confidence');
    expect(text).toContain('0 – 1');
    expect(text).toContain('0.8');
    expect(text).toContain('app.processing.detail.aiConfig.sources.project');
    expect(component.effectiveModel(component.job()!)).toBe('Project upscaler');
    expect(component.parameterSource(effective, 'confidence')).toBe('project');
  });

  it('falls back to the requested model when there is no effective configuration', () => {
    component.job.set(job({ modelId: 'mdl-request', parameters: { confidence: 0.8 } }));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('app.processing.detail.aiConfig.empty');
    expect(text).toContain('mdl-request');
    expect(component.effectiveModel(component.job()!)).toBe('mdl-request');
  });
});

describe('JobDetailComponent 404 navigation state', () => {
  let fixture: ComponentFixture<JobDetailComponent>;
  let component: JobDetailComponent;

  const renderWithState = async (navigationState: Record<string, unknown> | null): Promise<void> => {
    window.history.replaceState(navigationState, '');
    await TestBed.configureTestingModule({
      imports: [JobDetailComponent],
      providers: [
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
        { provide: ImagesService, useValue: imagesStub },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => 'job-1' } } },
        },
        { provide: ProcessingService, useValue: processingStub },
        { provide: ToastService, useValue: toastStub },
      ],
    }).compileComponents();

    const initialLoad = jest.spyOn(JobDetailComponent.prototype, 'load').mockResolvedValue(undefined);
    fixture = TestBed.createComponent(JobDetailComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    initialLoad.mockRestore();
  };

  beforeEach(() => {
    jest.clearAllMocks();
    processingStub.get.mockReset();
    imagesStub.listAiModels.mockResolvedValue([]);
  });

  it('shows a definitive notFound state for a 404 without the processing signal', async () => {
    await renderWithState(null);
    processingStub.get.mockRejectedValue(new Error('job_not_found'));
    await component.load();
    fixture.detectChanges();

    expect(processingStub.get).toHaveBeenCalledTimes(1);
    expect(component.preparing()).toBe(false);
    expect(component.error()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('app.processing.detail.notFoundTitle');
    expect(fixture.nativeElement.textContent).not.toContain('app.processing.detail.preparingTitle');
  });

  it('shows a preparing state with manual retry for a transient 404', async () => {
    await renderWithState({ processingJustStarted: true });
    processingStub.get
      .mockRejectedValueOnce(new Error('job_not_found'))
      .mockRejectedValueOnce(new Error('job_not_found'))
      .mockResolvedValueOnce(job())
      .mockRejectedValueOnce(new Error('job_not_found'));
    await component.load();
    fixture.detectChanges();

    expect(component.preparing()).toBe(true);
    expect(component.error()).toBe(false);
    expect(component.loading()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('app.processing.detail.preparingTitle');

    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('ds-button button');
    const retry = Array.from(buttons).find((candidate) => candidate.textContent?.includes('preparingRetry'));
    expect(retry).toBeTruthy();

    retry?.click();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();

    expect(component.preparing()).toBe(true);
    expect(component.job()).toBeNull();

    retry?.click();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();

    expect(component.preparing()).toBe(false);
    expect(component.job()?.id).toBe('job-1');
    expect(processingStub.get).toHaveBeenCalledTimes(3);

    await component.load();
    expect(component.error()).toBe(true);
    expect(component.preparing()).toBe(false);
    expect(processingStub.get).toHaveBeenCalledTimes(4);
  });
});
