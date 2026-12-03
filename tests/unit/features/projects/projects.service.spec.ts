import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ProjectsService } from '@features/projects/data';
import { environment } from '@env/environment';

const PROJECTS_API_URL = `${environment.apiUrl}/projects`;
const IMAGES_API_URL = `${environment.apiUrl}/images`;

interface ApiImage {
  _id: string;
  originalName: string;
  url: string;
  processedUrl?: string | null;
  detections?: Array<{
    label: string;
    confidence: number;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
  }>;
  status: string;
  sizeBytes?: number;
  createdAt: string;
  folderId?: string | null;
  position?: number;
}

interface ApiFolder {
  id: string;
  projectId: string;
  name: string;
  createdAt: string;
  updatedAt?: string;
}

interface ApiProject {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  status: string;
  imageCount?: number;
  coverUrl?: string | null;
  coverImageId?: string | null;
  createdAt: string;
  updatedAt: string;
}

const apiProject = (id = 'p-1', overrides: Partial<ApiProject> = {}): ApiProject => ({
  id,
  name: `Projeto ${id}`,
  description: `Descrição ${id}`,
  ownerId: 'u-1',
  status: 'ACTIVE',
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
  ...overrides,
});

const settle = async <T>(promise: Promise<T>, ms = 1000): Promise<T> => {
  await jest.advanceTimersByTimeAsync(ms);
  return promise;
};

const file = (name: string, type = 'image/png', content = 'pixels'): File => new File([content], name, { type });

const apiFolder = (id: string, overrides: Partial<ApiFolder> = {}): ApiFolder => ({
  id,
  projectId: 'p-1',
  name: `Pasta ${id}`,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
  ...overrides,
});

const apiImage = (id: string, overrides: Partial<ApiImage> = {}): ApiImage => ({
  _id: id,
  originalName: `${id}.png`,
  url: `https://cdn.test/${id}.png`,
  processedUrl: `https://cdn.test/${id}-processed.png`,
  status: 'DONE',
  sizeBytes: 1024,
  createdAt: '2026-01-01T10:00:00.000Z',
  ...overrides,
});

describe('ProjectsService', () => {
  let service: ProjectsService;
  let httpMock: HttpTestingController;

  beforeAll(() => {
    Object.defineProperty(URL, 'createObjectURL', { value: jest.fn(() => 'blob:mock'), writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: jest.fn(), writable: true });
  });

  beforeEach(() => {
    jest.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ProjectsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    TestBed.resetTestingModule();
    jest.useRealTimers();
  });

  it('lists projects from the API with pagination and search', async () => {
    const pending = service.list({ search: '  ensaio  ', page: 2, pageSize: 6 });
    const req = httpMock.expectOne((request) => request.url === PROJECTS_API_URL);

    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('6');
    expect(req.request.params.get('search')).toBe('ensaio');
    expect(req.request.params.get('sortBy')).toBe('updatedAt');
    expect(req.request.params.get('order')).toBe('desc');

    req.flush({
      items: [apiProject('p-2', { description: null })],
      totalItems: 7,
      totalPages: 2,
      currentPage: 2,
    });

    const result = await pending;
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      id: 'p-2',
      description: '',
      imageCount: 0,
      coverUrl: null,
      coverImageId: null,
    });
    expect(result.total).toBe(7);
    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(6);
  });

  it('maps optional image count and cover fields without forcing defaults', async () => {
    const pending = service.list();
    const req = httpMock.expectOne((request) => request.url === PROJECTS_API_URL);

    req.flush({
      items: [
        apiProject('with-cover', {
          imageCount: 4,
          coverUrl: 'https://cdn.test/cover.jpg',
          coverImageId: 'img-4',
        }),
        apiProject('without-cover'),
      ],
      totalItems: 2,
      totalPages: 1,
      currentPage: 1,
    });

    const result = await pending;
    expect(result.items[0]).toMatchObject({
      imageCount: 4,
      coverUrl: 'https://cdn.test/cover.jpg',
      coverImageId: 'img-4',
    });
    expect(result.items[1]).toMatchObject({
      imageCount: 0,
      coverUrl: null,
      coverImageId: null,
    });
  });

  it('clamps invalid pagination values and omits an empty search', async () => {
    const pending = service.list({ search: '   ', page: 0, pageSize: 0 });
    const req = httpMock.expectOne((request) => request.url === PROJECTS_API_URL);

    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('limit')).toBe('1');
    expect(req.request.params.has('search')).toBe(false);

    req.flush({ items: [], totalItems: 0, totalPages: 0, currentPage: 1 });

    const result = await pending;
    expect(result.page).toBe(1);
    expect(result.pageSize).toBe(1);
    expect(result.items).toHaveLength(0);
  });

  it('gets a project from the API and maps a 404 to project_not_found', async () => {
    const pending = service.get('p-1');
    const req = httpMock.expectOne(`${PROJECTS_API_URL}/p-1`);
    expect(req.request.method).toBe('GET');
    req.flush(apiProject('p-1'));

    const project = await pending;
    expect(project.name).toBe('Projeto p-1');

    const missing = service.get('missing');
    const outcome = expect(missing).rejects.toThrow('project_not_found');
    const missingReq = httpMock.expectOne(`${PROJECTS_API_URL}/missing`);
    missingReq.flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });
    await outcome;
  });

  it('creates, updates and removes projects through the API', async () => {
    const creating = service.create({ name: '  Novo  ', description: '  Descrição  ' });
    const createReq = httpMock.expectOne(PROJECTS_API_URL);
    expect(createReq.request.method).toBe('POST');
    expect(createReq.request.body).toEqual({ name: 'Novo', description: 'Descrição' });
    createReq.flush(apiProject('new', { name: 'Novo', description: 'Descrição' }));
    const created = await creating;
    expect(created.name).toBe('Novo');
    expect(created.description).toBe('Descrição');

    const updating = service.update(created.id, { name: '  Renomeado  ', description: '  Atualizado  ' });
    const updateReq = httpMock.expectOne(`${PROJECTS_API_URL}/new`);
    expect(updateReq.request.method).toBe('PATCH');
    expect(updateReq.request.body).toEqual({ name: 'Renomeado', description: 'Atualizado' });
    updateReq.flush(
      apiProject('new', {
        name: 'Renomeado',
        description: 'Atualizado',
        imageCount: 5,
        coverUrl: 'https://cdn.test/updated-cover.jpg',
        coverImageId: 'img-5',
      }),
    );
    const updated = await updating;
    expect(updated).toMatchObject({
      name: 'Renomeado',
      imageCount: 5,
      coverUrl: 'https://cdn.test/updated-cover.jpg',
      coverImageId: 'img-5',
    });

    const removing = service.remove(created.id);
    const deleteReq = httpMock.expectOne(`${PROJECTS_API_URL}/new`);
    expect(deleteReq.request.method).toBe('DELETE');
    deleteReq.flush(null, { status: 204, statusText: 'No Content' });
    await removing;
  });

  it('sends the typed confirmation when removing a project', async () => {
    const removing = service.remove('p-1', '  Ensaio Editorial — Outono  ');
    const deleteReq = httpMock.expectOne(`${PROJECTS_API_URL}/p-1`);
    expect(deleteReq.request.method).toBe('DELETE');
    expect(deleteReq.request.body).toEqual({ confirmation: 'Ensaio Editorial — Outono' });
    deleteReq.flush(null, { status: 204, statusText: 'No Content' });
    await removing;
  });

  it.each([
    [400, 'project_invalid'],
    [401, 'project_unauthorized'],
    [403, 'project_forbidden'],
  ])('maps create %s responses to %s', async (status, message) => {
    const pending = service.create({ name: 'Novo', description: '' });
    const req = httpMock.expectOne(PROJECTS_API_URL);
    expect(req.request.method).toBe('POST');
    req.flush({ message: 'error' }, { status, statusText: 'Error' });

    await expect(pending).rejects.toThrow(message);
  });

  it.each([
    [400, 'project_invalid'],
    [403, 'project_forbidden'],
  ])('maps update %s responses to %s', async (status, message) => {
    const pending = service.update('p-1', { name: 'Novo', description: '' });
    const req = httpMock.expectOne(`${PROJECTS_API_URL}/p-1`);
    expect(req.request.method).toBe('PATCH');
    req.flush({ message: 'error' }, { status, statusText: 'Error' });

    await expect(pending).rejects.toThrow(message);
  });

  it('maps 404 responses from update and remove to project_not_found', async () => {
    const updating = service.update('missing', { name: 'x', description: 'y' });
    const updateOutcome = expect(updating).rejects.toThrow('project_not_found');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/missing`)
      .flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });
    await updateOutcome;

    const removing = service.remove('missing');
    const removeOutcome = expect(removing).rejects.toThrow('project_not_found');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/missing`)
      .flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });
    await removeOutcome;
  });

  it('maps 403 from remove to project_forbidden', async () => {
    const pending = service.remove('p-1', 'Ensaio');
    const outcome = expect(pending).rejects.toThrow('project_forbidden');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/p-1`)
      .flush({ message: 'forbidden' }, { status: 403, statusText: 'Forbidden' });
    await outcome;
  });

  it('lists, creates, renames and removes folders through the API', async () => {
    const listing = service.folders('p-1');
    httpMock.expectOne(`${PROJECTS_API_URL}/p-1/folders`).flush([apiFolder('f-1', { name: 'Destaques' })]);
    expect(await listing).toEqual([expect.objectContaining({ id: 'f-1', projectId: 'p-1', name: 'Destaques' })]);

    const creating = service.createFolder('p-1', '  Destaques  ');
    const createRequest = httpMock.expectOne(`${PROJECTS_API_URL}/p-1/folders`);
    expect(createRequest.request.method).toBe('POST');
    expect(createRequest.request.body).toEqual({ name: 'Destaques' });
    createRequest.flush(apiFolder('f-1', { name: 'Destaques' }));
    expect((await creating).name).toBe('Destaques');

    const required = service.createFolder('p-1', '   ');
    await expect(required).rejects.toThrow('folder_name_required');

    const tooLong = service.createFolder('p-1', 'x'.repeat(61));
    await expect(tooLong).rejects.toThrow('folder_name_too_long');

    const duplicate = service.createFolder('p-1', 'destaques');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/p-1/folders`)
      .flush({ message: 'duplicate' }, { status: 409, statusText: 'Conflict' });
    await expect(duplicate).rejects.toThrow('folder_name_taken');

    const forbidden = service.createFolder('p-1', 'Nova');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/p-1/folders`)
      .flush({ message: 'forbidden' }, { status: 403, statusText: 'Forbidden' });
    await expect(forbidden).rejects.toThrow('folder_forbidden');

    const missingProject = service.createFolder('missing', 'Nova');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/missing/folders`)
      .flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });
    await expect(missingProject).rejects.toThrow('folder_not_found');

    const renaming = service.renameFolder('p-1', 'f-1', '  Favoritas ');
    const renameRequest = httpMock.expectOne(`${PROJECTS_API_URL}/p-1/folders/f-1`);
    expect(renameRequest.request.method).toBe('PATCH');
    expect(renameRequest.request.body).toEqual({ name: 'Favoritas' });
    renameRequest.flush(apiFolder('f-1', { name: 'Favoritas' }));
    expect((await renaming).name).toBe('Favoritas');

    const removing = service.removeFolder('p-1', 'f-1');
    const removeRequest = httpMock.expectOne(`${PROJECTS_API_URL}/p-1/folders/f-1`);
    expect(removeRequest.request.method).toBe('DELETE');
    removeRequest.flush(null, { status: 204, statusText: 'No Content' });
    await removing;

    const removeMissing = service.removeFolder('p-1', 'missing');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/p-1/folders/missing`)
      .flush({ message: 'Pasta não encontrada.' }, { status: 404, statusText: 'Not Found' });
    await expect(removeMissing).rejects.toThrow('folder_not_found');
  });

  it('moves images to the canonical image folder route and maps folderId', async () => {
    const batchesPending = service.batches('p-1');
    httpMock
      .expectOne((request) => request.url === IMAGES_API_URL && request.params.get('projectId') === 'p-1')
      .flush({
        items: [apiImage('img-1', { folderId: 'f-1' }), apiImage('img-2')],
        total: 2,
        page: 1,
        limit: 100,
      });
    const batches = await batchesPending;
    const selected = batches.flatMap((batch) => batch.images)[0];
    expect(selected.folderId).toBe('f-1');

    const toFolder = service.moveImage('p-1', selected.id, 'f-2');
    const moveRequest = httpMock.expectOne(`${IMAGES_API_URL}/img-1/folder`);
    expect(moveRequest.request.method).toBe('PATCH');
    expect(moveRequest.request.body).toEqual({ folderId: 'f-2' });
    moveRequest.flush({ imageId: 'img-1', projectId: 'p-1', folderId: 'f-2' });
    await toFolder;

    const toRoot = service.moveImage('p-1', selected.id, null);
    const rootRequest = httpMock.expectOne(`${IMAGES_API_URL}/img-1/folder`);
    expect(rootRequest.request.body).toEqual({ folderId: null });
    rootRequest.flush({ imageId: 'img-1', projectId: 'p-1', folderId: null });
    await toRoot;

    const missingImage = service.moveImage('p-1', 'missing', null);
    httpMock
      .expectOne(`${IMAGES_API_URL}/missing/folder`)
      .flush({ message: 'Imagem não encontrada.' }, { status: 404, statusText: 'Not Found' });
    await expect(missingImage).rejects.toThrow('image_not_found');

    const missingFolder = service.moveImage('p-1', 'img-1', 'missing');
    httpMock
      .expectOne(`${IMAGES_API_URL}/img-1/folder`)
      .flush({ message: 'Pasta não encontrada.' }, { status: 404, statusText: 'Not Found' });
    await expect(missingFolder).rejects.toThrow('folder_not_found');

    const forbidden = service.moveImage('p-1', 'img-1', 'f-2');
    httpMock
      .expectOne(`${IMAGES_API_URL}/img-1/folder`)
      .flush({ message: 'forbidden' }, { status: 403, statusText: 'Forbidden' });
    await expect(forbidden).rejects.toThrow('folder_forbidden');

    const unauthorized = service.moveImage('p-1', 'img-1', 'f-2');
    httpMock
      .expectOne(`${IMAGES_API_URL}/img-1/folder`)
      .flush({ message: 'unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    await expect(unauthorized).rejects.toThrow('folder_unauthorized');

    const invalid = service.moveImage('p-1', 'img-1', 'f-2');
    httpMock
      .expectOne(`${IMAGES_API_URL}/img-1/folder`)
      .flush({ message: 'invalid folder' }, { status: 400, statusText: 'Bad Request' });
    await expect(invalid).rejects.toThrow('folder_move_invalid');
  });

  it('sets a cover through the API and reports invalid images or projects', async () => {
    const pending = service.setCover('p-1', 'img-2');
    const req = httpMock.expectOne(`${PROJECTS_API_URL}/p-1/cover`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ imageId: 'img-2' });
    req.flush(apiProject('p-1', { coverImageId: 'img-2', coverUrl: 'https://cdn.test/cover.jpg' }));

    const updated = await pending;
    expect(updated.coverImageId).toBe('img-2');
    expect(updated.coverUrl).toBe('https://cdn.test/cover.jpg');

    const missingImage = service.setCover('p-1', 'missing');
    const outcome = expect(missingImage).rejects.toThrow('image_not_found');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/p-1/cover`)
      .flush({ message: 'Imagem não encontrada.' }, { status: 404, statusText: 'Not Found' });
    await outcome;

    const missingProject = service.setCover('missing', 'img-2');
    const missingProjectOutcome = expect(missingProject).rejects.toThrow('project_not_found');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/missing/cover`)
      .flush({ message: 'Projeto não encontrado.' }, { status: 404, statusText: 'Not Found' });
    await missingProjectOutcome;

    const invalidImage = service.setCover('p-1', 'img-2');
    const invalidOutcome = expect(invalidImage).rejects.toThrow('cover_image_invalid');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/p-1/cover`)
      .flush({ message: 'imagem inválida' }, { status: 400, statusText: 'Bad Request' });
    await invalidOutcome;

    const forbidden = service.setCover('p-1', 'img-2');
    const forbiddenOutcome = expect(forbidden).rejects.toThrow('project_forbidden');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/p-1/cover`)
      .flush({ message: 'forbidden' }, { status: 403, statusText: 'Forbidden' });
    await forbiddenOutcome;

    const unauthorized = service.setCover('p-1', 'img-2');
    const unauthorizedOutcome = expect(unauthorized).rejects.toThrow('project_unauthorized');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/p-1/cover`)
      .flush({ message: 'unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    await unauthorizedOutcome;
  });

  it('clears the cover through the canonical PATCH null route', async () => {
    const pending = service.clearCover('p-1');
    const req = httpMock.expectOne(`${PROJECTS_API_URL}/p-1/cover`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ imageId: null });
    req.flush(apiProject('p-1', { coverImageId: null, coverUrl: null }));

    await expect(pending).resolves.toMatchObject({
      coverImageId: null,
      coverUrl: null,
    });
  });

  it('maps clear cover failures to distinct error keys', async () => {
    const invalid = service.clearCover('p-1');
    const invalidOutcome = expect(invalid).rejects.toThrow('cover_image_invalid');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/p-1/cover`)
      .flush({ message: 'invalid image' }, { status: 400, statusText: 'Bad Request' });
    await invalidOutcome;

    const forbidden = service.clearCover('p-1');
    const forbiddenOutcome = expect(forbidden).rejects.toThrow('project_forbidden');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/p-1/cover`)
      .flush({ message: 'forbidden' }, { status: 403, statusText: 'Forbidden' });
    await forbiddenOutcome;

    const unauthorized = service.clearCover('p-1');
    const unauthorizedOutcome = expect(unauthorized).rejects.toThrow('project_unauthorized');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/p-1/cover`)
      .flush({ message: 'unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    await unauthorizedOutcome;

    const missingProject = service.clearCover('missing');
    const missingProjectOutcome = expect(missingProject).rejects.toThrow('project_not_found');
    httpMock
      .expectOne(`${PROJECTS_API_URL}/missing/cover`)
      .flush({ message: 'Projeto não encontrado.' }, { status: 404, statusText: 'Not Found' });
    await missingProjectOutcome;
  });

  it('persists the image order through the API', async () => {
    const pending = service.reorderImages('p-1', ['img-2', 'img-1']);
    const req = httpMock.expectOne(`${PROJECTS_API_URL}/p-1/images/order`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ imageIds: ['img-2', 'img-1'] });
    req.flush(null, { status: 204, statusText: 'No Content' });

    await expect(pending).resolves.toBeUndefined();
  });

  it('rolls back the optimistic order when the reorder request fails', async () => {
    const loading = service.batches('p-1');
    httpMock
      .expectOne((request) => request.url === IMAGES_API_URL && request.params.get('projectId') === 'p-1')
      .flush({
        items: [apiImage('img-1', { position: 0 }), apiImage('img-2', { position: 1 })],
        total: 2,
        page: 1,
        limit: 100,
      });
    await loading;

    const pending = service.reorderImages('p-1', ['img-2', 'img-1']);
    expect(
      (service as unknown as { projectImages: (id: string) => Array<{ id: string }> })
        .projectImages('p-1')
        .map((image) => image.id),
    ).toEqual(['img-2', 'img-1']);

    const outcome = expect(pending).rejects.toBeInstanceOf(HttpErrorResponse);
    httpMock
      .expectOne(`${PROJECTS_API_URL}/p-1/images/order`)
      .flush({ message: 'boom' }, { status: 500, statusText: 'Error' });
    await outcome;

    expect(
      (service as unknown as { projectImages: (id: string) => Array<{ id: string }> })
        .projectImages('p-1')
        .map((image) => image.id),
    ).toEqual(['img-1', 'img-2']);
  });

  it.each([
    [400, 'project_images_invalid'],
    [403, 'project_forbidden'],
    [404, 'project_not_found'],
  ])('maps reorder %s responses to %s', async (status, expected) => {
    const pending = service.reorderImages('p-1', ['img-1']);
    const outcome = expect(pending).rejects.toThrow(expected);
    httpMock
      .expectOne(`${PROJECTS_API_URL}/p-1/images/order`)
      .flush({ message: 'invalid' }, { status, statusText: 'Error' });
    await outcome;
  });

  it('loads project images from the API and maps them into a project batch', async () => {
    const pending = service.batches('p-1');
    const req = httpMock.expectOne(
      (request) => request.url === IMAGES_API_URL && request.params.get('projectId') === 'p-1',
    );
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('limit')).toBe('100');
    req.flush({
      items: [
        apiImage('img-1', {
          status: 'DONE',
          sizeBytes: 2048,
          position: 1,
          detections: [{ label: 'person', confidence: 0.91, x: 12, y: 34, width: 56, height: 78 }],
        }),
        apiImage('img-2', {
          status: 'PROCESSING',
          processedUrl: null,
          position: 0,
          detections: [{ label: 'car', confidence: 0.72, x: 5 }],
        }),
      ],
      total: 2,
      page: 1,
      limit: 100,
    });

    const batches = await pending;
    expect(batches).toHaveLength(1);
    expect(batches[0].id).toBe('project-images-p-1');
    expect(batches[0].status).toBe('completed');
    expect(batches[0].images).toHaveLength(2);
    expect(batches[0].images[0]).toMatchObject({
      id: 'img-1',
      name: 'img-1.png',
      originalUrl: 'https://cdn.test/img-1.png',
      processedUrl: 'https://cdn.test/img-1-processed.png',
      status: 'completed',
      size: 2048,
      position: 1,
    });
    expect(batches[0].images[0].detections).toEqual([
      { label: 'person', confidence: 0.91, x: 12, y: 34, width: 56, height: 78 },
    ]);
    expect(batches[0].images[1]).toMatchObject({
      id: 'img-2',
      status: 'processing',
      processedUrl: null,
      position: 0,
    });
    expect(batches[0].images[1].detections).toEqual([
      { label: 'car', confidence: 0.72, x: 0, y: 0, width: 0, height: 0 },
    ]);
  });

  it('maps API-provided detection coordinates only when all are present', async () => {
    const pending = service.batches('p-3');
    httpMock
      .expectOne((request) => request.url === IMAGES_API_URL && request.params.get('projectId') === 'p-3')
      .flush({
        items: [
          apiImage('img-1', {
            detections: [
              { label: 'person', confidence: 0.91, x: 12, y: 34, width: 56, height: 78 },
              { label: 'car', confidence: 0.72, x: 5, y: 6 },
            ],
          }),
        ],
        total: 1,
        page: 1,
        limit: 100,
      });

    const batches = await pending;
    expect(batches[0].images[0].detections).toEqual([
      { label: 'person', confidence: 0.91, x: 12, y: 34, width: 56, height: 78 },
      { label: 'car', confidence: 0.72, x: 0, y: 0, width: 0, height: 0 },
    ]);
  });

  it('loads every gallery page and omits the project filter', async () => {
    const pending = service.galleryImages();

    const first = httpMock.expectOne((request) => request.url === IMAGES_API_URL && request.params.get('page') === '1');
    expect(first.request.params.has('projectId')).toBe(false);
    first.flush({
      items: Array.from({ length: 100 }, (_, index) => apiImage(`img-${index + 1}`)),
      total: 150,
      page: 1,
      limit: 100,
    });
    await Promise.resolve();

    const second = httpMock.expectOne(
      (request) => request.url === IMAGES_API_URL && request.params.get('page') === '2',
    );
    second.flush({
      items: Array.from({ length: 50 }, (_, index) => apiImage(`img-${index + 101}`)),
      total: 150,
      page: 2,
      limit: 100,
    });

    const images = await pending;
    expect(images).toHaveLength(150);
    expect(images[0].id).toBe('img-1');
    expect(images[149].id).toBe('img-150');
  });

  it('posts selected image ids and returns the updated image count', async () => {
    const pending = service.addImages('p-1', ['img-1', 'img-2']);
    const req = httpMock.expectOne(`${PROJECTS_API_URL}/p-1/images`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ imageIds: ['img-1', 'img-2'] });
    req.flush({ projectId: 'p-1', imageCount: 7 });

    await expect(pending).resolves.toEqual({ projectId: 'p-1', imageCount: 7 });
  });

  it.each([
    [400, 'Imagens já adicionadas ao projeto: img-1.', 'project_images_duplicate'],
    [400, 'O projeto pode ter no máximo 200 imagens.', 'project_images_limit'],
    [400, 'invalid payload', 'project_images_invalid'],
    [403, 'forbidden', 'project_images_forbidden'],
    [404, 'missing', 'project_images_not_found'],
  ])('maps add-images %s responses to %s', async (status, message, expected) => {
    const pending = service.addImages('p-1', ['img-1']);
    const outcome = expect(pending).rejects.toThrow(expected);
    httpMock.expectOne(`${PROJECTS_API_URL}/p-1/images`).flush({ message }, { status, statusText: 'Error' });
    await outcome;
  });

  it('uploads files reporting progress and marks the batch as processing', async () => {
    const progress: number[] = [];
    const batch = await settle(
      service.upload('p-1', [file('a.png'), file('b.png')], 'enhance', (update) =>
        progress.push(update.overallProgress),
      ),
    );

    expect(batch.totalImages).toBe(2);
    expect(batch.status).toBe('processing');
    expect(batch.images.every((image) => image.status === 'processing')).toBe(true);
    expect(progress.at(-1)).toBe(100);
  });

  it('advances local processing without synthesizing media', async () => {
    const uploaded = await settle(service.upload('p-6', [file('a.png'), file('b.png')], 'object-detection'));
    const originalUrls = uploaded.images.map((image) => image.originalUrl);

    let remaining = await settle(service.advanceProcessing('p-6'), 300);
    while (remaining) {
      remaining = await settle(service.advanceProcessing('p-6'), 300);
    }

    const batchesPending = service.batches('p-6');
    httpMock
      .expectOne((request) => request.url === IMAGES_API_URL && request.params.get('projectId') === 'p-6')
      .flush({ items: [], total: 0, page: 1, limit: 100 });
    const batches = await settle(batchesPending);
    const images = batches[0].images;
    expect(batches[0].status).toBe('completed');
    expect(images.every((image) => image.status === 'completed')).toBe(true);
    expect(images.map((image) => image.originalUrl)).toEqual(originalUrls);
    expect(images.every((image) => image.processedUrl === null)).toBe(true);
    expect(images.every((image) => image.detections.length === 0)).toBe(true);
  });

  it('returns false when there is nothing left to process', async () => {
    expect(await settle(service.advanceProcessing('p-8'), 300)).toBe(false);
  });
});
