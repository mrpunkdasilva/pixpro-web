import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { ImageDetailComponent } from '@features/images/pages/image-detail';
import { ImageUploadComponent } from '@features/images/pages/image-upload';
import { ImagesListComponent } from '@features/images/pages/images-list';
import type { ImageAsset, ImagePage, ImageProcessJob } from '@features/images/data';
import { ImageApiError, ImageValidationError, ImagesService } from '@features/images/data';
import { ProjectsService } from '@features/projects/data';
import { ToastService } from '@features/shared/notifications';

const image = (overrides: Partial<ImageAsset> = {}): ImageAsset => ({
  id: 'img-1',
  name: 'Foto.jpg',
  projectId: 'p-1',
  projectName: 'Projeto Editorial',
  effect: 'enhance',
  originalUrl: 'data:image/png;base64,original',
  processedUrl: 'data:image/png;base64,processed',
  detections: [],
  status: 'completed',
  size: 2 * 1024 * 1024,
  width: 800,
  height: 600,
  uploadedAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
  ...overrides,
});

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

const startNavigationOptions = { state: { processingJustStarted: true } };

const pageResult = (
  items: ImageAsset[] = [image(), image({ id: 'img-2', name: 'Outra.jpg', status: 'processing' })],
): ImagePage => ({
  items,
  total: 12,
  page: 1,
  pageSize: 9,
  filters: {},
  sort: { by: 'createdAt', order: 'desc' },
});

const imagesStub = {
  list: jest.fn(),
  search: jest.fn(),
  get: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
  reprocess: jest.fn(),
  startProcessing: jest.fn(),
  artifact: jest.fn(),
  listAiModels: jest.fn(),
};

const projectsStub = {
  list: jest.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 100 }),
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

describe('ImagesListComponent', () => {
  let fixture: ComponentFixture<ImagesListComponent>;
  let component: ImagesListComponent;
  let routeStub: { snapshot: { queryParamMap: ReturnType<typeof convertToParamMap> } };

  const setup = async (queryParams: Record<string, string> = {}): Promise<void> => {
    jest.clearAllMocks();
    routeStub = { snapshot: { queryParamMap: convertToParamMap(queryParams) } };
    const result = pageResult();
    imagesStub.list.mockResolvedValue(result);
    imagesStub.search.mockResolvedValue(result);
    imagesStub.remove.mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [ImagesListComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: routeStub },
        provideTranslateService({ fallbackLang: 'pt-BR' }),
        { provide: ImagesService, useValue: imagesStub },
        { provide: ProjectsService, useValue: projectsStub },
        { provide: ToastService, useValue: toastStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ImagesListComponent);
    component = fixture.componentInstance;
    await render(fixture);
  };

  beforeEach(async () => {
    jest.useFakeTimers();
    await setup();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders images and pagination', () => {
    expect(imagesStub.list).toHaveBeenCalledWith({
      status: 'all',
      projectId: 'all',
      effect: 'all',
      aiStage: 'all',
      dateFrom: '',
      dateTo: '',
      sortBy: 'createdAt',
      order: 'desc',
      page: 1,
      pageSize: 9,
    });
    expect(imagesStub.search).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Foto.jpg');
    expect(fixture.nativeElement.querySelector('ds-pagination')).toBeTruthy();
  });

  it('handles load errors and retries', async () => {
    imagesStub.list.mockRejectedValueOnce(new Error('boom'));
    await component.load();
    fixture.detectChanges();

    expect(component.error()).toBe(true);
    expect(component.items()).toEqual([]);
    expect(fixture.nativeElement.querySelector('ds-alert')).toBeTruthy();

    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.retry();
    expect(loadSpy).toHaveBeenCalled();
  });

  it('debounces search, persists the term and clears it', async () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    component.searchControl.setValue('foto');
    await jest.advanceTimersByTimeAsync(300);
    expect(imagesStub.search).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: 'foto', sortBy: 'createdAt', order: 'desc', page: 1, pageSize: 9 }),
    );
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({ q: 'foto', sortBy: null, order: null, page: null }),
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );

    component.clearSearch();
    expect(component.searchControl.value).toBe('');
    expect(imagesStub.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({ queryParams: expect.objectContaining({ q: null }) }),
    );
  });

  it('sends filter and sort changes to the API and resets them', () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    component.statusControl.setValue('failed');
    expect(imagesStub.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'failed', page: 1 }));

    component.projectControl.setValue('p-2');
    component.effectControl.setValue('object-detection');
    component.aiStageControl.setValue('PENDING');
    component.dateFromControl.setValue('2026-01-01');
    component.dateToControl.setValue('2026-01-31');
    component.sortByControl.setValue('size');
    component.orderControl.setValue('asc');

    expect(imagesStub.list).toHaveBeenLastCalledWith({
      status: 'failed',
      projectId: 'p-2',
      effect: 'object-detection',
      aiStage: 'PENDING',
      dateFrom: '2026-01-01',
      dateTo: '2026-01-31',
      sortBy: 'size',
      order: 'asc',
      page: 1,
      pageSize: 9,
    });
    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({
          status: 'failed',
          projectId: 'p-2',
          effect: 'object-detection',
          aiStage: 'PENDING',

          dateFrom: '2026-01-01',
          dateTo: '2026-01-31',
          sortBy: 'size',
          order: 'asc',
        }),
      }),
    );

    component.clearFilters();

    expect(component.statusControl.value).toBe('all');
    expect(component.projectControl.value).toBe('all');
    expect(component.effectControl.value).toBe('all');
    expect(component.aiStageControl.value).toBe('all');
    expect(component.dateFromControl.value).toBe('');
    expect(component.dateToControl.value).toBe('');
    expect(component.sortByControl.value).toBe('createdAt');
    expect(component.orderControl.value).toBe('desc');
    expect(component.hasFilters()).toBe(false);
  });

  it('restores every filter, sort field and page from the URL', async () => {
    TestBed.resetTestingModule();
    await setup({
      q: 'restaurado',
      status: 'completed',
      projectId: 'p-9',
      effect: 'enhance',
      aiStage: 'DONE',
      dateFrom: '2026-01-01',
      dateTo: '2026-01-31',
      sortBy: 'name',
      order: 'asc',
      page: '3',
    });

    expect(component.searchControl.value).toBe('restaurado');
    expect(component.statusControl.value).toBe('completed');
    expect(component.projectControl.value).toBe('p-9');
    expect(component.effectControl.value).toBe('enhance');
    expect(component.aiStageControl.value).toBe('DONE');
    expect(component.dateFromControl.value).toBe('2026-01-01');
    expect(component.dateToControl.value).toBe('2026-01-31');
    expect(component.sortByControl.value).toBe('name');
    expect(component.orderControl.value).toBe('asc');
    expect(imagesStub.search).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'restaurado', sortBy: 'name', order: 'asc', page: 3 }),
    );
    expect(imagesStub.list).not.toHaveBeenCalled();
  });

  it('rejects invalid URL values without calling the API', async () => {
    TestBed.resetTestingModule();
    await setup({ sortBy: 'invalid', order: 'sideways', dateFrom: '2026-02-01', dateTo: '2026-01-01' });

    expect(component.error()).toBe(true);
    expect(component.validationErrors().map((issue) => issue.field)).toEqual(['sortBy', 'order', 'dateTo']);
    expect(fixture.nativeElement.textContent).toContain('sortBy deve ser um destes valores');
    expect(imagesStub.list).not.toHaveBeenCalled();
    expect(imagesStub.search).not.toHaveBeenCalled();
  });

  it('shows validation errors returned by the API', async () => {
    imagesStub.list.mockRejectedValueOnce(
      new ImageValidationError([{ field: 'projectId', reason: 'projectId deve ser um ObjectId válido' }]),
    );

    await component.load();
    fixture.detectChanges();

    expect(component.error()).toBe(true);
    expect(component.validationMessage()).toBe('projectId: projectId deve ser um ObjectId válido');
    expect(fixture.nativeElement.textContent).toContain('projectId deve ser um ObjectId válido');
  });

  it('shows the empty-query message for search validation errors', async () => {
    component.searchControl.setValue('gato');
    await jest.advanceTimersByTimeAsync(300);
    imagesStub.list.mockRejectedValueOnce(new Error('image_search_query_empty'));

    component.searchControl.setValue('   ');
    await jest.advanceTimersByTimeAsync(300);
    fixture.detectChanges();

    expect(imagesStub.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
    expect(component.error()).toBe(true);
    expect(component.searchError()).toBe('emptyQuery');
    expect(fixture.nativeElement.textContent).toContain('app.images.list.error.emptyQuery');
  });

  it('ignores stale search responses', async () => {
    let resolveFirst!: (value: ImagePage) => void;
    let resolveSecond!: (value: ImagePage) => void;
    const first = new Promise<ImagePage>((resolve) => {
      resolveFirst = resolve;
    });
    const second = new Promise<ImagePage>((resolve) => {
      resolveSecond = resolve;
    });
    imagesStub.search.mockReturnValueOnce(first).mockReturnValueOnce(second);

    component.searchControl.setValue('a');
    await jest.advanceTimersByTimeAsync(300);
    await Promise.resolve();
    component.searchControl.setValue('b');
    await jest.advanceTimersByTimeAsync(300);
    await Promise.resolve();

    expect(imagesStub.search).toHaveBeenCalledTimes(2);
    resolveSecond(pageResult([image({ id: 'second' })]));
    resolveFirst(pageResult([image({ id: 'first' })]));
    await Promise.resolve();
    await Promise.resolve();

    expect(component.items()[0].id).toBe('second');
    expect(component.loading()).toBe(false);
  });

  it('navigates to upload and changes pages', () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    component.openUpload();
    expect(navigate).toHaveBeenCalledWith('/images/upload');

    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.changePage(2);
    expect(loadSpy).toHaveBeenCalledWith(2);
  });

  it('deletes images and adjusts the page', async () => {
    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.page.set(2);
    component.items.set([image()]);

    component.askDelete(image());
    component.cancelDelete();
    expect(component.deleteTarget()).toBeNull();
    expect(imagesStub.remove).not.toHaveBeenCalled();

    component.askDelete(image());
    await component.confirmDelete();

    expect(imagesStub.remove).toHaveBeenCalledWith('img-1');
    expect(toastStub.success).toHaveBeenCalledWith('app.images.toast.deleted');
    expect(component.deleteTarget()).toBeNull();
    expect(loadSpy).toHaveBeenCalledWith(1);
  });

  it('shows translated delete errors and ignores delete guards', async () => {
    component.deleting.set(true);
    component.askDelete(image());
    component.cancelDelete();
    expect(component.deleteTarget()).not.toBeNull();

    component.deleting.set(false);
    component.deleteTarget.set(null);
    await component.confirmDelete();
    expect(imagesStub.remove).not.toHaveBeenCalled();

    imagesStub.remove.mockRejectedValueOnce(new Error('image_not_found'));
    component.askDelete(image());
    await component.confirmDelete();
    expect(toastStub.danger).toHaveBeenCalledWith('app.images.toast.imageNotFound');

    imagesStub.remove.mockRejectedValueOnce(new Error('image_delete_forbidden'));
    component.askDelete(image());
    await component.confirmDelete();
    expect(toastStub.danger).toHaveBeenCalledWith('app.images.toast.deleteForbidden');

    imagesStub.remove.mockRejectedValueOnce(new Error('boom'));
    component.askDelete(image());
    await component.confirmDelete();
    expect(toastStub.danger).toHaveBeenCalledWith('app.images.toast.deleteError');
  });

  it('maps image statuses to badge variants and translation keys', () => {
    expect(component.statusVariant('completed')).toBe('success');
    expect(component.statusVariant('failed')).toBe('danger');
    expect(component.statusVariant('processing')).toBe('info');
    expect(component.statusVariant('pending')).toBe('warning');
    expect(component.statusKey('failed')).toBe('app.images.status.failed');
  });
});

describe('ImageUploadComponent', () => {
  let fixture: ComponentFixture<ImageUploadComponent>;
  let component: ImageUploadComponent;

  beforeAll(() => {
    Object.defineProperty(URL, 'createObjectURL', { value: jest.fn(() => 'blob:preview'), writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: jest.fn(), writable: true });
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    imagesStub.create.mockResolvedValue([]);
    imagesStub.listAiModels.mockResolvedValue([]);
    projectsStub.list.mockResolvedValue({
      items: [{ id: 'p-1', name: 'Projeto real' }],
      total: 1,
      page: 1,
      pageSize: 100,
    });

    await TestBed.configureTestingModule({
      imports: [ImageUploadComponent],
      providers: [
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
        { provide: ImagesService, useValue: imagesStub },
        { provide: ProjectsService, useValue: projectsStub },
        { provide: ToastService, useValue: toastStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ImageUploadComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const file = (name: string, type = 'image/png', size = 10): File => {
    const value = new File([new Uint8Array(size)], name, { type });
    Object.defineProperty(value, 'size', { value: size });
    return value;
  };

  it('adds accepted files from the file input', () => {
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [file('a.png'), file('b.jpg', 'image/jpeg')] });

    component.onFileInput({ target: input } as unknown as Event);

    expect(component.selection()).toHaveLength(2);
    expect(input.value).toBe('');
  });

  it('shows loading, empty and retryable error states for the model catalogue', async () => {
    component.effectControl.setValue('object-detection');
    imagesStub.listAiModels.mockReturnValueOnce(new Promise(() => undefined));
    void component.loadModels();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('app.images.upload.modelsLoading');

    imagesStub.listAiModels.mockRejectedValueOnce(new Error('offline'));
    await component.loadModels();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      'app.images.upload.modelsError',
    );

    await component.loadModels();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('app.images.upload.modelsEmpty');
  });

  it('sends the opaque ID chosen in the native model selector', async () => {
    const model = {
      id: 'mdl_84f2',
      name: 'Fast',
      provider: 'PixPro',
      description: 'Low latency',
      operation: 'detect-objects',
    };
    component.effectControl.setValue('object-detection');
    imagesStub.listAiModels.mockResolvedValueOnce([model]);
    await component.loadModels();
    fixture.detectChanges();

    const select: HTMLSelectElement = fixture.nativeElement.querySelector('#upload-ai-model');
    expect(select.labels?.[0].textContent).toContain('app.images.upload.modelLabel');
    expect(select.options[1].textContent).toContain('Fast (PixPro) — Low latency');
    select.value = model.id;
    select.dispatchEvent(new Event('change'));
    component.addFiles([file('photo.png')]);
    component.projectControl.setValue('p-1');
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await component.upload();

    expect(imagesStub.create).toHaveBeenCalledWith(
      expect.any(Array),
      { projectId: 'p-1', effect: 'object-detection', modelId: 'mdl_84f2' },
      expect.any(Function),
    );
    expect(navigate).toHaveBeenCalledWith('/images');
  });

  it('handles drag events', () => {
    const preventDefault = jest.fn();
    component.onDragOver({ preventDefault } as unknown as DragEvent);
    expect(component.dragActive()).toBe(true);
    component.onDragLeave({ preventDefault } as unknown as DragEvent);
    expect(component.dragActive()).toBe(false);

    component.onDrop({
      preventDefault,
      dataTransfer: { files: [file('drop.png')] },
    } as unknown as DragEvent);
    expect(component.selection()).toHaveLength(1);
    expect(preventDefault).toHaveBeenCalled();
  });

  it('rejects unsupported files, oversized files and excess files', () => {
    component.addFiles([file('note.txt', 'text/plain')]);
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.errors.type', {
      name: 'note.txt',
    });

    component.addFiles([file('large.png', 'image/png', 60 * 1024 * 1024)]);
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.errors.size', {
      name: 'large.png',
    });

    component.addFiles(Array.from({ length: 21 }, (_, index) => file(`${index}.png`)));
    expect(component.selection()).toHaveLength(20);
    expect(toastStub.warning).toHaveBeenCalledWith('app.projects.detail.errors.limit');

    component.addFiles([file('extra.png')]);
    expect(toastStub.warning).toHaveBeenCalledWith('app.projects.detail.errors.limit');
  });

  it('ignores files while uploading', () => {
    component.uploading.set(true);
    component.addFiles([file('a.png')]);
    expect(component.selection()).toHaveLength(0);
    expect(toastStub.warning).not.toHaveBeenCalled();
  });

  it('removes and clears selected files', () => {
    component.addFiles([file('a.png'), file('b.png')]);
    component.removeFile(9);
    expect(component.selection()).toHaveLength(2);

    component.removeFile(0);
    expect(URL.revokeObjectURL).toHaveBeenCalled();
    expect(component.selection()).toHaveLength(1);

    component.clearSelection();
    expect(component.selection()).toHaveLength(0);

    component.addFiles([file('c.png')]);
    component.uploading.set(true);
    component.removeFile(0);
    component.clearSelection();
    expect(component.selection()).toHaveLength(1);
  });

  it('requires a project and files before uploading', async () => {
    await component.upload();
    expect(component.projectControl.touched).toBe(true);
    expect(imagesStub.create).not.toHaveBeenCalled();

    component.addFiles([file('a.png')]);
    await component.upload();
    expect(imagesStub.create).not.toHaveBeenCalled();
  });

  it('uploads files with progress and navigates back', async () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    imagesStub.create.mockImplementationOnce(async (_files, _input, onProgress) => {
      onProgress?.({
        fileIndex: 0,
        fileName: 'a.png',
        fileProgress: 100,
        overallProgress: 100,
        completedFiles: 1,
        totalFiles: 1,
      });
      return [image()];
    });
    component.addFiles([file('a.png')]);
    component.projectControl.setValue('p-1');

    await component.upload();

    expect(imagesStub.create).toHaveBeenCalledWith(
      expect.any(Array),
      { projectId: 'p-1', effect: 'enhance' },
      expect.any(Function),
    );
    expect(toastStub.success).toHaveBeenCalledWith('app.images.toast.uploaded');
    expect(navigate).toHaveBeenCalledWith('/images');
    expect(component.selection()).toHaveLength(0);
  });

  it('reports upload failures and tracks files', async () => {
    imagesStub.create.mockRejectedValueOnce(new Error('boom'));
    component.addFiles([file('a.png')]);
    component.projectControl.setValue('p-1');

    await component.upload();

    expect(toastStub.danger).toHaveBeenCalledWith('app.images.toast.uploadError');
    expect(component.uploading()).toBe(false);
    expect(component.trackFile(0, { file: file('a.png'), previewUrl: 'blob:x' })).toBe('blob:x');
  });
});

describe('ImageDetailComponent', () => {
  let fixture: ComponentFixture<ImageDetailComponent>;
  let component: ImageDetailComponent;

  beforeEach(async () => {
    jest.clearAllMocks();
    imagesStub.get.mockResolvedValue(image({ aiStages: { objectDetection: 'completed' } }));
    imagesStub.update.mockResolvedValue(image({ name: 'Editada.jpg' }));
    imagesStub.remove.mockResolvedValue(undefined);
    imagesStub.reprocess.mockResolvedValue(image({ effect: 'upscale' }));
    imagesStub.startProcessing.mockResolvedValue(processJob());
    imagesStub.listAiModels.mockResolvedValue([
      {
        id: 'mdl-detect',
        name: 'Detector',
        provider: 'PixPro',
        description: 'Object detector',
        operation: 'detect-objects',
        parameters: {
          confidence: {
            type: 'number',
            default: 0.5,
            min: 0,
            max: 1,
            step: 0.1,
            description: 'Minimum confidence',
          },
        },
      },
      {
        id: 'mdl-detect-alt',
        name: 'Detector Plus',
        provider: 'PixPro',
        description: 'Alternate detector',
        operation: 'detect-objects',
        parameters: {
          threshold: {
            type: 'number',
            default: 0.7,
            min: 0.2,
            max: 0.9,
            description: 'Threshold',
          },
        },
      },
    ]);
    projectsStub.list.mockResolvedValue({
      items: [
        { id: 'p-1', name: 'Projeto da API' },
        { id: 'p-2', name: 'Outro projeto' },
      ],
      total: 2,
      page: 1,
      pageSize: 100,
    });

    await TestBed.configureTestingModule({
      imports: [ImageDetailComponent],
      providers: [
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => 'img-1' } } },
        },
        { provide: ImagesService, useValue: imagesStub },
        { provide: ProjectsService, useValue: projectsStub },
        { provide: ToastService, useValue: toastStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ImageDetailComponent);
    component = fixture.componentInstance;
    await render(fixture);
  });

  it('loads the image and switches preview tabs', async () => {
    await component.load();
    fixture.detectChanges();
    expect(component.image()?.id).toBe('img-1');
    expect(projectsStub.list).toHaveBeenCalledWith({ pageSize: 100 });
    expect(component.projectName()).toBe('Projeto da API');
    expect(fixture.nativeElement.textContent).toContain('Projeto da API');
    expect(fixture.nativeElement.textContent).toContain('app.images.detail.objectDetection');
    expect(component.form.getRawValue()).toEqual({
      name: 'Foto.jpg',
      projectId: 'p-1',
      effect: 'enhance',
    });

    component.setTab('original');
    expect(component.previewUrl()).toBe('data:image/png;base64,original');
    component.setTab('detections');
    expect(component.previewUrl()).toBe('data:image/png;base64,processed');
    component.setTab('processed');
    expect(component.previewUrl()).toBe('data:image/png;base64,processed');

    component.image.set(image({ processedUrl: null }));
    component.setTab('processed');
    expect(component.previewUrl()).toBe('data:image/png;base64,original');
    component.image.set(null);
    expect(component.previewUrl()).toBe('');
  });

  it('handles load failures and retries', async () => {
    imagesStub.get.mockRejectedValueOnce(new Error('image_not_found'));
    await component.load();
    fixture.detectChanges();

    expect(component.error()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('app.images.detail.notFoundTitle');

    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.retry();
    expect(loadSpy).toHaveBeenCalled();
  });

  it('shows translated access errors and keeps image details available if projects cannot load', async () => {
    imagesStub.get.mockRejectedValueOnce(new Error('image_forbidden'));
    await component.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('app.images.detail.forbiddenTitle');

    projectsStub.list.mockRejectedValueOnce(new Error('offline'));
    await component.load();
    expect(component.image()?.id).toBe('img-1');
    expect(component.projectsUnavailable()).toBe(true);
    expect(component.error()).toBe(false);
  });

  it('opens and closes the edit dialog', () => {
    component.image.set(null);
    component.openEdit();
    expect(component.editOpen()).toBe(false);

    component.image.set(image());
    component.openEdit();
    expect(component.editOpen()).toBe(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('option[value="p-2"]').textContent).toContain('Outro projeto');
    component.saving.set(true);
    component.closeEdit();
    expect(component.editOpen()).toBe(true);
    component.saving.set(false);
    component.closeEdit();
    expect(component.editOpen()).toBe(false);
  });

  it('validates the edit form', () => {
    expect(component.fieldError()).toBe('');
    component.form.controls.name.markAsTouched();
    component.form.controls.name.setValue('');
    expect(component.fieldError()).toBe('app.images.form.nameRequired');
    component.form.controls.name.setValue('x'.repeat(121));
    expect(component.fieldError()).toBe('app.images.form.nameMax');
  });

  it('saves edits and reports failures', async () => {
    component.form.controls.name.setValue('');
    await component.save();
    expect(imagesStub.update).not.toHaveBeenCalled();
    expect(component.form.controls.name.touched).toBe(true);

    component.form.controls.name.setValue('Editada.jpg');
    await component.save();
    expect(imagesStub.update).toHaveBeenCalledWith('img-1', {
      name: 'Editada.jpg',
      projectId: 'p-1',
      effect: 'enhance',
    });
    expect(toastStub.success).toHaveBeenCalledWith('app.images.toast.updated');

    component.image.set(null);
    await component.save();
    expect(component.form.controls.name.touched).toBe(true);

    component.image.set(image());
    component.openEdit();
    imagesStub.update.mockRejectedValueOnce(new Error('boom'));
    await component.save();
    expect(toastStub.danger).toHaveBeenCalledWith('app.images.toast.saveError');
  });

  it('starts processing through the API and navigates to the returned job', async () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const original = component.image();

    await component.reprocess();

    expect(imagesStub.startProcessing).toHaveBeenCalledWith('img-1', {
      effect: 'enhance',
      modelId: 'mdl-detect',
      parameters: { confidence: 0.5 },
    });
    expect(toastStub.success).toHaveBeenCalledWith('app.images.toast.processingStarted');
    expect(toastStub.info).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/processing/job-new', startNavigationOptions);
    expect(component.image()).toBe(original);
    expect(component.form.getRawValue().effect).toBe('enhance');
    expect(component.reprocessing()).toBe(false);
  });

  it('disables the start action and blocks calls while the request is in flight', async () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    let resolve!: (job: ImageProcessJob) => void;
    imagesStub.startProcessing.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );

    const pending = component.reprocess();
    fixture.detectChanges();
    expect(component.reprocessing()).toBe(true);
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('ds-button button');
    const button = Array.from(buttons).find((candidate) => candidate.textContent?.includes('reprocess'));
    expect(button?.disabled).toBe(true);

    const calls = imagesStub.startProcessing.mock.calls.length;
    await component.reprocess();
    expect(imagesStub.startProcessing).toHaveBeenCalledTimes(calls);
    expect(navigate).not.toHaveBeenCalled();

    resolve(processJob());
    await pending;
    expect(component.reprocessing()).toBe(false);
    expect(navigate).toHaveBeenCalledWith('/processing/job-new', startNavigationOptions);
  });

  it('reuses the existing job and shows an info toast for a duplicate start', async () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    imagesStub.startProcessing.mockResolvedValueOnce(
      processJob({ id: 'job-existing', jobId: 'job-existing', duplicate: true }),
    );

    await component.reprocess();

    expect(toastStub.info).toHaveBeenCalledWith('app.images.toast.alreadyQueued');
    expect(toastStub.success).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/processing/job-existing', startNavigationOptions);
  });

  it('blocks starts without an image, a model or while saving', async () => {
    component.saving.set(true);
    await component.reprocess();
    expect(imagesStub.startProcessing).not.toHaveBeenCalled();

    component.saving.set(false);
    component.image.set(null);
    await component.reprocess();
    expect(imagesStub.startProcessing).not.toHaveBeenCalled();

    component.image.set(image());
    component.modelControl.setValue('');
    await component.reprocess();
    expect(imagesStub.startProcessing).not.toHaveBeenCalled();
  });

  it('reports start failures, maps 404 and keeps form values', async () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const values = component.form.getRawValue();

    imagesStub.startProcessing.mockRejectedValueOnce(new Error('boom'));
    await component.reprocess();
    expect(toastStub.danger).toHaveBeenCalledWith('app.images.toast.startError');
    expect(navigate).not.toHaveBeenCalled();
    expect(component.form.getRawValue()).toEqual(values);
    expect(component.reprocessing()).toBe(false);

    imagesStub.startProcessing.mockRejectedValueOnce(new Error('image_not_found'));
    await component.reprocess();
    expect(toastStub.danger).toHaveBeenCalledWith('app.images.toast.imageNotFound');
  });

  it('maps 400 and 401 start errors to specific messages with the requestId', async () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    imagesStub.startProcessing.mockRejectedValueOnce(
      new ImageApiError('image_bad_request', {
        status: 400,
        code: 'invalid_parameters',
        requestId: 'req-400',
        fieldErrors: [{ field: 'parameters.confidence', reason: 'Must be at most 1.' }],
      }),
    );
    await component.reprocess();

    expect(component.parameterError('confidence')).toBe('Must be at most 1.');
    expect(toastStub.danger).toHaveBeenCalledWith('app.images.toast.startValidationErrorWithRequestId', {
      requestId: 'req-400',
    });
    expect(navigate).not.toHaveBeenCalled();

    imagesStub.startProcessing.mockRejectedValueOnce(
      new ImageApiError('image_unauthorized', { status: 401, code: 'session_expired', requestId: 'req-401' }),
    );
    await component.reprocess();

    expect(toastStub.danger).toHaveBeenCalledWith('app.images.toast.sessionExpiredWithRequestId', {
      requestId: 'req-401',
    });
    expect(toastStub.danger).not.toHaveBeenCalledWith('app.images.toast.startError', expect.anything());
  });

  it('treats a defensive 409 start error as an informative conflict', async () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    imagesStub.startProcessing.mockRejectedValueOnce(
      new ImageApiError('image_conflict', { status: 409, code: 'duplicate_job', requestId: 'req-409' }),
    );

    await component.reprocess();

    expect(toastStub.info).toHaveBeenCalledWith('app.images.toast.startConflictWithRequestId', {
      requestId: 'req-409',
    });
    expect(toastStub.danger).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();

    imagesStub.startProcessing.mockRejectedValueOnce(new ImageApiError('image_conflict', { status: 409 }));
    await component.reprocess();
    expect(toastStub.info).toHaveBeenCalledWith('app.images.toast.startConflict');
  });

  it('keeps the 404 message and includes the requestId when present', async () => {
    imagesStub.startProcessing.mockRejectedValueOnce(
      new ImageApiError('image_not_found', { status: 404, requestId: 'req-404' }),
    );

    await component.reprocess();

    expect(toastStub.danger).toHaveBeenCalledWith('app.images.toast.imageNotFoundWithRequestId', {
      requestId: 'req-404',
    });
  });

  it('ignores unsafe request IDs in start error toasts', async () => {
    imagesStub.startProcessing.mockRejectedValueOnce(
      new ImageApiError('image_bad_request', { status: 400, requestId: '<img src=x onerror=alert(1)>' }),
    );

    await component.reprocess();

    expect(toastStub.danger).toHaveBeenCalledWith('app.images.toast.startValidationError');
    expect(toastStub.danger).not.toHaveBeenCalledWith(expect.stringContaining('WithRequestId'), expect.anything());
  });

  it('shows a session-expired state when loading the image returns 401', async () => {
    imagesStub.get.mockRejectedValueOnce(
      new ImageApiError('image_unauthorized', { status: 401, code: 'session_expired' }),
    );

    await component.load();
    fixture.detectChanges();

    expect(component.loadErrorKey()).toBe('sessionExpired');
    expect(fixture.nativeElement.textContent).toContain('app.images.detail.sessionExpiredTitle');
  });

  it('rebuilds controls when the model changes and blocks values outside its range', async () => {
    jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    expect(component.parameterControl('confidence')?.value).toBe('0.5');
    component.modelControl.setValue('mdl-detect-alt');
    expect(component.parameterControl('confidence')).toBeNull();
    expect(component.parameterControl('threshold')?.value).toBe('0.7');

    component.modelControl.setValue('mdl-detect');
    const confidence = component.parameterControl('confidence');
    expect(confidence?.value).toBe('0.5');
    confidence?.setValue('0');
    expect(component.parametersForm.valid).toBe(true);
    confidence?.setValue('1');
    expect(component.parametersForm.valid).toBe(true);
    confidence?.setValue('1.1');
    expect(component.parametersForm.invalid).toBe(true);
    const calls = imagesStub.startProcessing.mock.calls.length;
    await component.reprocess();
    expect(imagesStub.startProcessing).toHaveBeenCalledTimes(calls);

    confidence?.setValue('0.8');
    await component.reprocess();
    expect(imagesStub.startProcessing).toHaveBeenLastCalledWith('img-1', {
      effect: 'enhance',
      modelId: 'mdl-detect',
      parameters: { confidence: 0.8 },
    });
  });

  it('maps API parameter and model errors to the selected controls', async () => {
    imagesStub.startProcessing.mockRejectedValueOnce({
      error: {
        errors: [
          { field: 'parameters.confidence', reason: 'Must be at most 1.' },
          { field: 'model', reason: 'Unknown model.' },
        ],
      },
    });
    await component.reprocess();
    expect(component.parameterError('confidence')).toBe('Must be at most 1.');
    expect(component.modelError()).toBe('Unknown model.');
    expect(toastStub.danger).toHaveBeenCalledWith('app.images.toast.startError');
  });

  it('deletes the image and reports failures', async () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    component.deleteTarget.set(null);
    await component.confirmDelete();

    component.deleting.set(true);
    component.askDelete();
    component.cancelDelete();
    expect(component.deleteTarget()).not.toBeNull();

    component.deleting.set(false);
    component.cancelDelete();
    expect(component.deleteTarget()).toBeNull();
    expect(imagesStub.remove).not.toHaveBeenCalled();

    component.askDelete();
    await component.confirmDelete();
    expect(imagesStub.remove).toHaveBeenCalledWith('img-1');
    expect(navigate).toHaveBeenCalledWith('/images');
    expect(component.deleteTarget()).toBeNull();

    imagesStub.remove.mockRejectedValueOnce(new Error('image_delete_forbidden'));
    component.askDelete();
    await component.confirmDelete();
    expect(toastStub.danger).toHaveBeenCalledWith('app.images.toast.deleteForbidden');
  });

  it('downloads original and processed images', () => {
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    component.download('original');
    expect(click).toHaveBeenCalledTimes(1);

    component.download('processed');
    expect(click).toHaveBeenCalledTimes(2);

    component.image.set(image({ processedUrl: null }));
    component.download('processed');
    expect(click).toHaveBeenCalledTimes(2);

    component.image.set(null);
    component.download('original');
    expect(click).toHaveBeenCalledTimes(2);

    component.image.set(image({ name: 'sem-extensao' }));
    component.download('processed');
    expect(click).toHaveBeenCalledTimes(3);
  });

  it('previews and downloads local files through the API', async () => {
    Object.defineProperty(URL, 'createObjectURL', { value: jest.fn(() => 'blob:artifact'), writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: jest.fn(), writable: true });
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    imagesStub.artifact.mockReturnValue(of(new Blob(['image'], { type: 'image/webp' })));
    imagesStub.get.mockResolvedValue(
      image({ originalUrl: 'file:///store/original.jpg', processedUrl: 'file:///store/result.webp' }),
    );
    await component.load();
    fixture.detectChanges();
    fixture.detectChanges();
    expect(imagesStub.artifact).toHaveBeenCalledWith('img-1', 'processed');
    expect(fixture.nativeElement.querySelector('img').getAttribute('src')).toBe('blob:artifact');
    component.setTab('original');
    fixture.detectChanges();
    expect(imagesStub.artifact).toHaveBeenCalledWith('img-1', 'original');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:artifact');

    await component.download('original');
    await component.download('processed');
    expect(click.mock.contexts.at(-2)?.download).toBe('Foto.jpg');
    expect(click.mock.contexts.at(-1)?.download).toBe('Foto-processada.webp');

    imagesStub.artifact.mockReturnValueOnce(throwError(() => new Error('offline')));
    await component.download('original');
    expect(toastStub.danger).toHaveBeenCalledWith('app.images.toast.downloadError');
    click.mockRestore();
  });

  it('maps statuses and sizes', () => {
    expect(component.statusVariant('completed')).toBe('success');
    expect(component.statusVariant('failed')).toBe('danger');
    expect(component.statusVariant('processing')).toBe('info');
    expect(component.statusVariant('pending')).toBe('warning');
    expect(component.statusKey('pending')).toBe('app.images.status.pending');
    expect(component.effectKey('enhance')).toBe('app.projects.detail.effects.enhance');
    expect(component.sizeMb(1024 * 1024)).toBe(1);
  });
});
