import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import type { ProjectAiConfigError } from '@features/projects/data';
import { ProjectAiConfigService } from '@features/projects/data';
import { environment } from '@env/environment';

const AI_CONFIG_URL = `${environment.apiUrl}/projects/p-1/ai-config`;

const effective = {
  modelId: 'mdl-project',
  name: 'Project model',
  provider: 'PixPro',
  operation: 'upscale' as const,
  parameters: { scale: 3, intelligent: true },
  sources: {
    modelId: 'project' as const,
    parameters: { scale: 'project' as const, intelligent: 'catalogue' as const },
  },
  resolvedAt: '2026-01-02T10:00:00.000Z',
};

const configResponse = {
  projectId: 'p-1',
  modelId: 'mdl-project',
  overrides: { scale: 3 },
  defaults: { scale: 2, intelligent: true },
  effective,
};

describe('ProjectAiConfigService', () => {
  let service: ProjectAiConfigService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ProjectAiConfigService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
  });

  it('loads and parses the project AI configuration', async () => {
    const pending = service.get('p-1');
    const request = httpMock.expectOne(AI_CONFIG_URL);
    expect(request.request.method).toBe('GET');
    request.flush(configResponse);

    await expect(pending).resolves.toEqual(configResponse);
  });

  it('validates and sends the same input when updating', async () => {
    const input = { modelId: 'mdl-project', parameters: { scale: 3 } };

    const validation = service.validate('p-1', input);
    const validationRequest = httpMock.expectOne(`${AI_CONFIG_URL}/validate`);
    expect(validationRequest.request.method).toBe('POST');
    expect(validationRequest.request.body).toEqual(input);
    validationRequest.flush({ valid: true, effective });
    await expect(validation).resolves.toEqual({ valid: true, effective });

    const update = service.update('p-1', input);
    const updateRequest = httpMock.expectOne(AI_CONFIG_URL);
    expect(updateRequest.request.method).toBe('PATCH');
    expect(updateRequest.request.body).toEqual(input);
    updateRequest.flush(configResponse);
    await expect(update).resolves.toEqual(configResponse);
  });

  it('maps field errors from a 400 response', async () => {
    const pending = service.validate('p-1', { parameters: { scale: 9 } });
    httpMock.expectOne(`${AI_CONFIG_URL}/validate`).flush(
      {
        message: 'Invalid configuration',
        errors: [
          { field: 'parameters.scale', reason: 'Scale must be between 1 and 4.' },
          { field: 'modelId', reason: 'Unknown model.' },
        ],
      },
      { status: 400, statusText: 'Bad Request' },
    );

    await expect(pending).rejects.toMatchObject({
      key: 'app.projects.detail.aiConfig.errors.invalid',
      fieldErrors: [
        { field: 'parameters.scale', reason: 'Scale must be between 1 and 4.' },
        { field: 'modelId', reason: 'Unknown model.' },
      ],
    } satisfies Partial<ProjectAiConfigError>);
  });

  it.each<[number, ProjectAiConfigError['key']]>([
    [403, 'app.projects.detail.aiConfig.errors.forbidden'],
    [404, 'app.projects.detail.aiConfig.errors.notFound'],
    [503, 'app.projects.detail.aiConfig.errors.unavailable'],
  ])('maps HTTP %s to %s', async (status, key) => {
    const pending = service.update('p-1', {});
    httpMock.expectOne(AI_CONFIG_URL).flush({}, { status, statusText: 'error' });

    await expect(pending).rejects.toMatchObject({
      key,
      name: 'ProjectAiConfigError',
    } satisfies Partial<ProjectAiConfigError>);
  });
});
