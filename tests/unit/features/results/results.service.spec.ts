import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { environment } from '../../../../src/environments/environment';
import { ResultApiError, ResultsService } from '../../../../src/app/features/results/data/results.service';

const URL = `${environment.apiUrl}/images/img-1/result`;

const completedBody = {
  status: 'completed',
  imageId: 'img-1',
  jobId: 'job-1',
  effect: 'enhance',
  modelId: 'model-1',
  parameters: { strength: 0.7 },
  effectiveAiConfig: { modelId: 'model-1', name: 'Enhance Pro' },
  attempt: 1,
  stageTimings: [{ stage: 'inference', durationMs: 2000 }],
  original: {
    key: 'original/foto.jpg',
    url: 'https://cdn.test/foto.jpg',
    downloadUrl: '/api/images/img-1/artifacts/original',
    mimeType: 'image/jpeg',
    width: 1200,
    height: 800,
    sizeBytes: 12345,
  },
  result: {
    key: 'processed/foto.webp',
    url: 'https://cdn.test/foto.webp',
    downloadUrl: '/api/images/img-1/artifacts/processed',
    mimeType: 'image/webp',
  },
  resultKeys: { processedKey: 'processed/foto.webp', processedUrl: 'https://cdn.test/foto.webp', detections: [] },
  detections: [],
  width: 1200,
  height: 800,
  startedAt: '2026-11-30T12:00:00.000Z',
  completedAt: '2026-11-30T12:00:02.000Z',
};

describe('ResultsService', () => {
  let service: ResultsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ResultsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('maps a completed 200 result', async () => {
    const pending = service.get('img-1');
    const request = http.expectOne(URL);
    expect(request.request.method).toBe('GET');
    request.flush(completedBody);

    const loaded = await pending;
    expect(loaded.state).toBe('ready');
    expect(loaded.result).toMatchObject({
      status: 'completed',
      imageId: 'img-1',
      modelId: 'model-1',
      parameters: { strength: 0.7 },
      original: { key: 'original/foto.jpg' },
      result: { key: 'processed/foto.webp' },
    });
    expect(loaded.result.stageTimings).toHaveLength(1);
  });

  it('maps a 202 processing result', async () => {
    const pending = service.get('img-1');
    http.expectOne(URL).flush(
      {
        status: 'processing',
        imageId: 'img-1',
        jobId: 'job-1',
        jobStatus: 'processing',
        stage: 'inference',
        progress: 45,
        original: completedBody.original,
        parameters: { strength: 0.7 },
        stageTimings: [],
      },
      { status: 202, statusText: 'Accepted' },
    );

    const loaded = await pending;
    expect(loaded.state).toBe('processing');
    expect(loaded.result).toMatchObject({ status: 'processing', stage: 'inference', progress: 45 });
  });

  it('maps 404 and unexpected failures to typed errors', async () => {
    const notFound = service.get('img-1');
    http.expectOne(URL).flush({ message: 'missing' }, { status: 404, statusText: 'Not Found' });
    await expect(notFound).rejects.toMatchObject({ code: 'result_not_found', status: 404 });

    const failed = service.get('img-1');
    http.expectOne(URL).flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    await expect(failed).rejects.toBeInstanceOf(ResultApiError);
    await expect(failed).rejects.toMatchObject({ code: 'result_load_error', status: 500 });
  });
});
