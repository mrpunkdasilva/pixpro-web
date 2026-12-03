import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../src/environments/environment';

import type { ImageProcessJob } from '../../../../src/app/features/images/data/image.models';
import {
  ImageApiError,
  ImageValidationError,
  ImagesService,
} from '../../../../src/app/features/images/data/images.service';

const URL = `${environment.apiUrl}/images`;
const PROJECTS_URL = `${environment.apiUrl}/projects`;

const processJob = (overrides: Partial<ImageProcessJob> = {}): ImageProcessJob => ({
  id: 'job-new',
  jobId: 'job-new',
  imageId: 'img-1',
  effect: 'enhance',
  modelId: 'mdl-detect',
  status: 'queued',
  stage: 'preparation',
  parameters: { confidence: 0.5 },
  effectiveAiConfig: null,
  correlationId: 'corr-1',
  duplicate: false,
  createdAt: '2026-01-01T10:00:00.000Z',
  ...overrides,
});

interface ImagesApiResponseBody {
  items: Record<string, unknown>[];
  page: number;
  limit: number;
  total: number;
  filters: Record<string, string>;
  sort: { by: string; order: string };
}

describe('ImagesService', () => {
  let service: ImagesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ImagesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const response = (): ImagesApiResponseBody => ({
    items: [
      {
        _id: 'img-1',
        originalName: 'Foto.jpg',
        projectId: 'p-1',
        effect: 'enhance',
        mimeType: 'image/jpeg',
        sizeBytes: 2048,
        width: 800,
        height: 600,
        url: 'https://cdn.test/foto.jpg',
        previewUrl: 'https://cdn.test/foto-preview.jpg',
        processedUrl: 'https://cdn.test/foto-processed.jpg',
        aiStatus: 'DONE',

        aiStages: { enhance: 'DONE' },
        detections: [{ label: 'cat', confidence: 0.9, box: [0, 0, 10, 10] }],
        status: 'DONE',
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-02T10:00:00.000Z',
      },
    ],
    page: 2,
    limit: 9,
    total: 10,
    filters: { status: 'DONE' },
    sort: { by: 'createdAt', order: 'desc' },
  });

  it('lists images and maps the API envelope', async () => {
    const promise = service.list({ page: 2, pageSize: 9, status: 'completed' });
    const request = http.expectOne((candidate) => candidate.url === URL);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('limit')).toBe('9');
    expect(request.request.params.get('status')).toBe('DONE');
    request.flush(response());

    await expect(promise).resolves.toEqual({
      items: [
        expect.objectContaining({
          id: 'img-1',
          name: 'Foto.jpg',
          projectId: 'p-1',
          status: 'completed',
          aiStatus: 'DONE',

          detections: [{ label: 'cat', confidence: 0.9, box: [0, 0, 10, 10] }],
          size: 2048,
          width: 800,
          height: 600,
        }),
      ],
      page: 2,
      pageSize: 9,
      total: 10,
      filters: { status: 'DONE' },
      sort: { by: 'createdAt', order: 'desc' },
    });
  });

  it('sends every filter and server-side sort field to the list endpoint', async () => {
    const promise = service.list({
      status: 'pending',
      projectId: 'p-7',
      effect: 'object-detection',
      aiStage: 'PENDING',
      dateFrom: '2026-01-01',
      dateTo: '2026-01-31',
      sortBy: 'size',
      order: 'asc',
      page: 3,
      pageSize: 20,
    });
    const request = http.expectOne((candidate) => candidate.url === URL);
    const params = request.request.params;

    expect(params.get('status')).toBe('UPLOADED');
    expect(params.get('projectId')).toBe('p-7');
    expect(params.get('effect')).toBe('object-detection');
    expect(params.get('aiStatus')).toBe('PENDING');
    expect(params.get('uploadedFrom')).toBe('2026-01-01');
    expect(params.get('uploadedTo')).toBe('2026-01-31');
    expect(params.get('sortBy')).toBe('size');
    expect(params.get('order')).toBe('asc');
    expect(params.get('page')).toBe('3');
    expect(params.get('limit')).toBe('20');

    request.flush(response());
    await promise;
  });

  it('uses the default sort when the response omits it', async () => {
    const promise = service.list();
    const request = http.expectOne((candidate) => candidate.url === URL);
    request.flush({ items: [], page: 1, limit: 10, total: 0 });

    await expect(promise).resolves.toEqual({
      items: [],
      total: 0,
      page: 1,
      pageSize: 10,
      filters: {},
      sort: { by: 'createdAt', order: 'desc' },
    });
  });

  it('searches with the term and all active filters', async () => {
    const promise = service.search({ q: '  gato  ', status: 'completed', aiStage: 'DONE', sortBy: 'name' });
    const request = http.expectOne((candidate) => candidate.url === `${URL}/search`);
    expect(request.request.params.get('q')).toBe('gato');
    expect(request.request.params.get('status')).toBe('DONE');
    expect(request.request.params.get('aiStatus')).toBe('DONE');
    expect(request.request.params.get('sortBy')).toBe('name');
    request.flush(response());

    await expect(promise).resolves.toEqual(expect.objectContaining({ total: 10 }));
  });

  it('turns validation errors into field errors', async () => {
    const promise = service.list({ sortBy: 'invalid' as never });
    http
      .expectOne((candidate) => candidate.url === URL)
      .flush(
        {
          message: 'Validation failed',
          errors: [{ field: 'sortBy', reason: 'sortBy deve ser um destes valores: name, createdAt, size' }],
        },
        { status: 400, statusText: 'Bad Request' },
      );

    await expect(promise).rejects.toMatchObject({
      name: 'Error',
      message: 'image_validation_failed',
      fieldErrors: [{ field: 'sortBy', reason: 'sortBy deve ser um destes valores: name, createdAt, size' }],
    });
    await expect(promise).rejects.toBeInstanceOf(ImageValidationError);
  });

  it('does not turn non-validation responses with errors into ImageValidationError', async () => {
    const serverError = service.list();
    http
      .expectOne((candidate) => candidate.url === URL)
      .flush(
        { message: 'Validation failed', errors: [{ field: 'sortBy', reason: 'Invalid sort' }] },
        { status: 500, statusText: 'Server Error' },
      );

    await expect(serverError).rejects.not.toBeInstanceOf(ImageValidationError);
    await expect(serverError).rejects.toBeInstanceOf(HttpErrorResponse);

    const unknownFormat = service.list();
    http
      .expectOne((candidate) => candidate.url === URL)
      .flush(
        { message: 'Unexpected failure', errors: [{ field: 'sortBy', reason: 'Invalid sort' }] },
        { status: 400, statusText: 'Bad Request' },
      );

    await expect(unknownFormat).rejects.not.toBeInstanceOf(ImageValidationError);
    await expect(unknownFormat).rejects.toBeInstanceOf(ImageApiError);
  });

  it('limits validation errors and truncates long reasons', async () => {
    const errors = Array.from({ length: 25 }, (_, index) => ({
      field: `field-${index}`,
      reason: 'x'.repeat(250),
    }));
    const promise = service.list();
    http
      .expectOne((candidate) => candidate.url === URL)
      .flush({ message: 'Validation failed', errors }, { status: 422, statusText: 'Unprocessable Entity' });

    await expect(promise).rejects.toMatchObject({
      fieldErrors: Array.from({ length: 20 }, (_, index) => ({ field: `field-${index}`, reason: 'x'.repeat(200) })),
    });
  });

  it('maps an empty search to its error code', async () => {
    const promise = service.search({ q: '   ' });
    http
      .expectOne((candidate) => candidate.url === `${URL}/search`)
      .flush({ message: 'Validation failed' }, { status: 400, statusText: 'Bad Request' });

    await expect(promise).rejects.toThrow('image_search_query_empty');
  });

  it('maps known HTTP status codes', async () => {
    const missing = service.get('missing');
    http.expectOne(`${URL}/missing`).flush(null, { status: 404, statusText: 'Not Found' });
    await expect(missing).rejects.toThrow('image_not_found');

    const forbidden = service.remove('img-1');
    http.expectOne(`${URL}/img-1`).flush(null, { status: 403, statusText: 'Forbidden' });
    await expect(forbidden).rejects.toThrow('image_delete_forbidden');

    const unsupported = service.get('bad');
    http.expectOne(`${URL}/bad`).flush({ ...response().items[0], status: 'UNKNOWN' });
    await expect(unsupported).rejects.toThrow('unsupported_image_status: UNKNOWN');
  });

  it('uploads images, attaches effects and uses opaque AI model IDs', async () => {
    const file = new File(['content'], 'foto.png', { type: 'image/png' });
    const onProgress = jest.fn();
    const promise = service.create(
      [file],
      { projectId: 'p-1', effect: 'object-detection', modelId: 'model-opaque' },
      onProgress,
    );

    const upload = http.expectOne(`${PROJECTS_URL}/p-1/batches`);
    expect(upload.request.method).toBe('POST');
    expect(upload.request.body.get('files')).toBeTruthy();
    expect(upload.request.body.get('effects')).toBe('object-detection');
    expect(upload.request.body.get('modelId')).toBe('model-opaque');
    upload.flush({ batchId: 'batch-1' });
    await Promise.resolve();
    await Promise.resolve();
    expect(onProgress).toHaveBeenCalled();

    const list = http.expectOne((candidate) => candidate.url === URL && candidate.params.get('projectId') === 'p-1');
    list.flush(response());
    await expect(promise).resolves.toHaveLength(1);
  });

  it('updates, reprocesses and fetches artifacts', async () => {
    const update = service.update('img-1', { name: '  Novo nome  ', projectId: 'p-2', effect: 'enhance' });
    const patch = http.expectOne(`${URL}/img-1`);
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({ originalName: 'Novo nome', projectId: 'p-2', effect: 'enhance' });
    patch.flush(response().items[0]);
    await expect(update).resolves.toEqual(expect.objectContaining({ id: 'img-1' }));

    const reprocess = service.reprocess('img-1', 'object-detection');
    const post = http.expectOne(`${URL}/img-1/reprocess`);
    expect(post.request.body).toEqual({ effect: 'object-detection' });
    post.flush(response().items[0]);
    await expect(reprocess).resolves.toEqual(expect.objectContaining({ id: 'img-1' }));

    const blob = new Blob(['data'], { type: 'image/jpeg' });
    const artifact = firstValueFrom(service.artifact('img-1', 'preview'));
    http.expectOne(`${URL}/img-1/artifacts/preview`).flush(blob);
    await expect(artifact).resolves.toBeInstanceOf(Blob);

    const single = service.get('img-1');
    http.expectOne(`${URL}/img-1`).flush(response().items[0]);
    await expect(single).resolves.toEqual(expect.objectContaining({ id: 'img-1' }));
  });

  it('starts processing through the API with the encoded URL, exact body and 202 response', async () => {
    const body = { effect: 'enhance', modelId: 'mdl-detect', parameters: { confidence: 0.5 } };
    const promise = service.startProcessing('img/1', body);
    const request = http.expectOne(`${URL}/img%2F1/process`);

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
    request.flush(processJob(), { status: 202, statusText: 'Accepted' });

    await expect(promise).resolves.toEqual(processJob());
  });

  it('returns the existing job when the API reports a duplicate start', async () => {
    const promise = service.startProcessing('img-1', { modelId: 'mdl-detect' });
    const duplicate = processJob({ id: 'job-existing', jobId: 'job-existing', duplicate: true });
    http.expectOne(`${URL}/img-1/process`).flush(duplicate, { status: 202, statusText: 'Accepted' });

    await expect(promise).resolves.toEqual(duplicate);
  });

  it('normalizes 404 when starting processing', async () => {
    const promise = service.startProcessing('missing', { effect: 'enhance' });
    http.expectOne(`${URL}/missing/process`).flush(null, { status: 404, statusText: 'Not Found' });

    await expect(promise).rejects.toThrow('image_not_found');
  });

  it('preserves field errors from a 422 start response', async () => {
    const errors = [{ field: 'parameters.confidence', reason: 'Must be at most 1.' }];
    const promise = service.startProcessing('img-1', { parameters: { confidence: 2 } });
    http.expectOne(`${URL}/img-1/process`).flush({ errors }, { status: 422, statusText: 'Unprocessable Entity' });

    await expect(promise).rejects.toBeInstanceOf(HttpErrorResponse);
    await expect(promise).rejects.toMatchObject({ status: 422, error: { errors } });
  });

  it('preserves status, code, requestId and field errors on a 400 start response', async () => {
    const fieldErrors = [{ field: 'parameters.confidence', reason: 'Must be at most 1.' }];
    const promise = service.startProcessing('img-1', { parameters: { confidence: 2 } });
    http
      .expectOne(`${URL}/img-1/process`)
      .flush(
        { code: 'invalid_parameters', requestId: 'req-400', errors: fieldErrors },
        { status: 400, statusText: 'Bad Request' },
      );

    await expect(promise).rejects.toBeInstanceOf(ImageApiError);
    await expect(promise).rejects.toMatchObject({
      message: 'image_bad_request',
      status: 400,
      code: 'invalid_parameters',
      requestId: 'req-400',
      fieldErrors,
    });
  });

  it('preserves metadata on validation errors from the list endpoint', async () => {
    const promise = service.list();
    http
      .expectOne((candidate) => candidate.url === URL)
      .flush(
        {
          message: 'Validation failed',
          errors: [{ field: 'sortBy', reason: 'Invalid sort' }],
          requestId: 'req-validation',
        },
        { status: 400, statusText: 'Bad Request' },
      );

    await expect(promise).rejects.toBeInstanceOf(ImageValidationError);
    await expect(promise).rejects.toMatchObject({ status: 400, requestId: 'req-validation' });
  });

  it('preserves status, code and requestId on a 401 start response', async () => {
    const promise = service.startProcessing('img-1', { modelId: 'mdl-detect' });
    http
      .expectOne(`${URL}/img-1/process`)
      .flush({ code: 'session_expired', requestId: 'req-401' }, { status: 401, statusText: 'Unauthorized' });

    await expect(promise).rejects.toBeInstanceOf(ImageApiError);
    await expect(promise).rejects.toMatchObject({
      message: 'image_unauthorized',
      status: 401,
      code: 'session_expired',
      requestId: 'req-401',
    });
  });

  it('preserves status, code and requestId on a defensive 409 response', async () => {
    const promise = service.startProcessing('img-1', { modelId: 'mdl-detect' });
    http
      .expectOne(`${URL}/img-1/process`)
      .flush({ code: 'duplicate_job', requestId: 'req-409' }, { status: 409, statusText: 'Conflict' });

    await expect(promise).rejects.toBeInstanceOf(ImageApiError);
    await expect(promise).rejects.toMatchObject({
      message: 'image_conflict',
      status: 409,
      code: 'duplicate_job',
      requestId: 'req-409',
    });
  });

  it('reads requestId from the response header when the body omits it', async () => {
    const promise = service.get('img-1');
    http.expectOne(`${URL}/img-1`).flush(
      { message: 'Unauthorized' },
      {
        status: 401,
        statusText: 'Unauthorized',
        headers: new HttpHeaders({ 'x-request-id': 'req-header' }),
      },
    );

    await expect(promise).rejects.toMatchObject({ status: 401, requestId: 'req-header' });
  });

  it('discards unsafe and oversized request IDs', async () => {
    const unsafeBody = service.get('img-1');
    http
      .expectOne(`${URL}/img-1`)
      .flush({ requestId: '<script>alert("x")</script>' }, { status: 400, statusText: 'Bad Request' });
    await expect(unsafeBody).rejects.toMatchObject({ requestId: undefined });

    const oversized = service.get('img-1');
    http.expectOne(`${URL}/img-1`).flush({ requestId: 'a'.repeat(65) }, { status: 401, statusText: 'Unauthorized' });
    await expect(oversized).rejects.toMatchObject({ requestId: undefined });

    const unsafeHeader = service.get('img-1');
    http.expectOne(`${URL}/img-1`).flush(
      { message: 'Unauthorized' },
      {
        status: 401,
        statusText: 'Unauthorized',
        headers: new HttpHeaders({ 'x-request-id': 'bad id with spaces' }),
      },
    );
    await expect(unsafeHeader).rejects.toMatchObject({ requestId: undefined });
  });

  it('preserves the original error for other failures', async () => {
    const error = new HttpErrorResponse({ status: 500, statusText: 'Server Error' });
    const promise = service.list();
    http
      .expectOne((candidate) => candidate.url === URL)
      .flush(null, {
        status: 500,
        statusText: 'Server Error',
      });

    await expect(promise).rejects.toBeInstanceOf(HttpErrorResponse);
    expect(error.status).toBe(500);
  });
});
