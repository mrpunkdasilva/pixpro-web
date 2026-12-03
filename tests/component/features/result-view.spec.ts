import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { ResultComponent } from '@features/results/result';
import { ResultApiError, ResultsService } from '@features/results/data';
import type { CompletedResult, ProcessingResult } from '@features/results/data';

const original = {
  key: 'original/foto.jpg',
  url: 'https://cdn.test/foto.jpg',
  downloadUrl: '/api/images/img-1/artifacts/original',
  mimeType: 'image/jpeg',
  width: 1200,
  height: 800,
  sizeBytes: 12345,
};

const completed: CompletedResult = {
  status: 'completed',
  imageId: 'img-1',
  jobId: 'job-1',
  stage: 'completed',
  progress: 100,
  effect: 'enhance',
  modelId: 'model-1',
  parameters: { strength: 0.7, preserveSkin: true },
  effectiveAiConfig: { modelId: 'model-1', name: 'Enhance Pro' },
  attempt: 1,
  stageTimings: [
    {
      stage: 'inference',
      startedAt: '2026-11-30T12:00:00.000Z',
      completedAt: '2026-11-30T12:00:02.000Z',
      durationMs: 2000,
    },
  ],
  original,
  result: {
    key: 'processed/foto.webp',
    url: 'https://cdn.test/foto.webp',
    downloadUrl: '/api/images/img-1/artifacts/processed',
    mimeType: 'image/webp',
    width: null,
    height: null,
    sizeBytes: null,
  },
  resultKeys: {
    processedKey: 'processed/foto.webp',
    processedUrl: 'https://cdn.test/foto.webp',
    detections: [],
  },
  detections: [],
  width: 1200,
  height: 800,
  startedAt: '2026-11-30T12:00:00.000Z',
  completedAt: '2026-11-30T12:00:02.000Z',
};

const processing: ProcessingResult = {
  status: 'processing',
  imageId: 'img-1',
  jobId: 'job-1',
  jobStatus: 'processing',
  stage: 'inference',
  progress: 45,
  effect: 'enhance',
  modelId: 'model-1',
  parameters: { strength: 0.7 },
  effectiveAiConfig: { modelId: 'model-1' },
  attempt: 1,
  stageTimings: [],
  original,
  startedAt: '2026-11-30T12:00:00.000Z',
  completedAt: null,
};

describe('ResultComponent', () => {
  let fixture: ComponentFixture<ResultComponent>;
  let component: ResultComponent;
  const service = { get: jest.fn() };

  const render = async (): Promise<void> => {
    fixture = TestBed.createComponent(ResultComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    service.get.mockResolvedValue({ state: 'ready', result: completed });
    await TestBed.configureTestingModule({
      imports: [ResultComponent],
      providers: [
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'img-1' }) } } },
        { provide: ResultsService, useValue: service },
      ],
    }).compileComponents();
  });

  it('renders original and result side by side with metadata and timings', async () => {
    await render();

    expect(service.get).toHaveBeenCalledWith('img-1');
    expect(fixture.nativeElement.querySelectorAll('img')).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toContain('Enhance Pro');
    expect(fixture.nativeElement.textContent).toContain('2,000 ms');
    expect(component.stageTimings()).toHaveLength(1);
  });

  it('changes zoom with pointer/keyboard input and clamps its range', async () => {
    await render();
    const range = fixture.nativeElement.querySelector('#result-zoom') as HTMLInputElement;

    range.value = '150';
    range.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(component.zoom()).toBe(150);
    expect((fixture.nativeElement.querySelector('img') as HTMLImageElement).style.transform).toBe('scale(1.5)');

    range.value = '500';
    range.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(component.zoom()).toBe(200);
    expect(component.canZoomIn()).toBe(false);

    component.zoomBy(-200);
    expect(component.zoom()).toBe(50);
    expect(component.canZoomOut()).toBe(false);
  });

  it('shows the processing state while the job runs and keeps the original download', async () => {
    service.get.mockResolvedValue({ state: 'processing', result: processing });
    await render();

    expect(fixture.nativeElement.textContent).toContain('app.results.processing.title');
    expect(fixture.nativeElement.textContent).toContain('app.results.downloadOriginal');
    expect(fixture.nativeElement.querySelectorAll('img')).toHaveLength(1);
  });

  it('shows the empty state for 404', async () => {
    service.get.mockRejectedValue(new ResultApiError('result_not_found', 404));
    await render();

    expect(fixture.nativeElement.textContent).toContain('app.results.notFound.title');
  });

  it('shows a retryable error for unexpected failures', async () => {
    service.get.mockRejectedValue(new ResultApiError('result_load_error', 500));
    await render();

    expect(fixture.nativeElement.textContent).toContain('app.results.loadError.title');
    expect(fixture.nativeElement.querySelector('ds-button')).toBeTruthy();
  });
});
