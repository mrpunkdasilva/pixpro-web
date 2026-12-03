import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { BatchDetailService } from '@features/processing/data';
import { environment } from '@env/environment';

const BATCHES_API_URL = `${environment.apiUrl}/batches`;

const effective = {
  modelId: 'mdl-project',
  name: 'Project detector',
  provider: 'PixPro',
  operation: 'detect-objects' as const,
  parameters: { quality: 88, strength: 4 },
  sources: { modelId: 'project' as const, parameters: { quality: 'project' as const, strength: 'catalogue' as const } },
  resolvedAt: '2026-01-02T10:00:00.000Z',
};

describe('BatchDetailService', () => {
  let service: BatchDetailService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BatchDetailService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('maps a batch with effective AI configuration into a job', async () => {
    const pending = service.get('job-1');
    const request = httpMock.expectOne(`${BATCHES_API_URL}/job-1`);
    expect(request.request.method).toBe('GET');
    request.flush({
      _id: 'job-1',
      projectId: 'p-1',
      projectName: 'Ensaio',
      sourceImageId: 'img-1',
      effects: ['detect-objects'],
      status: 'PARTIAL',
      total: 4,
      processed: 3,
      failed: 1,
      createdAt: '2026-01-01T10:00:00.000Z',
      effectiveAiConfig: effective,
    });

    const job = await pending;
    expect(job.id).toBe('job-1');
    expect(job.imageId).toBe('img-1');
    expect(job.effect).toBe('object-detection');
    expect(job.status).toBe('partial');
    expect(job.progress).toBe(75);
    expect(job.modelId).toBe('mdl-project');
    expect(job.parameters).toEqual({ quality: 88, strength: 4 });
    expect(job.effectiveAiConfig).toEqual(effective);
  });

  it('uses the requested model and null effective config when the API omits it', async () => {
    const pending = service.get('job-2');
    httpMock.expectOne(`${BATCHES_API_URL}/job-2`).flush({
      id: 'job-2',
      effects: 'upscale',
      status: 'QUEUED',
      modelId: 'mdl-request',
      total: 2,
    });

    const job = await pending;
    expect(job.status).toBe('queued');
    expect(job.progress).toBe(0);
    expect(job.modelId).toBe('mdl-request');
    expect(job.effectiveAiConfig).toBeNull();
  });

  it.each([
    [404, 'job_not_found'],
    [403, 'job_forbidden'],
    [503, 'job_unavailable'],
  ])('maps HTTP %s to %s', async (status, message) => {
    const pending = service.get('job-x');
    httpMock.expectOne(`${BATCHES_API_URL}/job-x`).flush({}, { status, statusText: 'error' });
    await expect(pending).rejects.toThrow(message);
  });
});
