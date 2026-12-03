import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { CdkDrag, CdkDropList, type CdkDragDrop } from '@angular/cdk/drag-drop';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';

import { SessionService } from '@core/auth';
import { ImagesService } from '@features/images/data';
import { ProjectDetailComponent } from '@features/projects/pages/project-detail';
import {
  MAX_FILES_PER_BATCH,
  MAX_FILE_SIZE_BYTES,
  ProjectsService,
  ProjectAiConfigService,
} from '@features/projects/data';
import type { Batch, Project, ProjectImage, UploadProgress } from '@features/projects/data';
import { ToastService } from '@features/shared/notifications';

const project: Project = {
  id: 'p-1',
  name: 'Ensaio Editorial',
  description: 'Fotos de produto',
  ownerId: 'u-1',
  imageCount: 3,
  coverUrl: null,
  coverImageId: null,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
};

const image = (id: string, overrides: Partial<ProjectImage> = {}): ProjectImage => ({
  id,
  name: `${id}.jpg`,
  originalUrl: `data:image/svg+xml,${id}-original`,
  processedUrl: `data:image/svg+xml,${id}-processed`,
  detections: [],
  status: 'completed',
  size: 1024,
  uploadedAt: '2026-01-01T10:00:00.000Z',
  folderId: null,
  position: 0,
  ...overrides,
});

const batch = (id: string, overrides: Partial<Batch> = {}): Batch => ({
  id,
  projectId: 'p-1',
  effect: 'enhance',
  status: 'completed',
  totalImages: 2,
  processedImages: 2,
  createdAt: '2026-01-01T10:00:00.000Z',
  images: [image(`${id}-1`), image(`${id}-2`)],
  ...overrides,
});

const serviceStub = {
  get: jest.fn(),
  batches: jest.fn(),
  folders: jest.fn(),
  createFolder: jest.fn(),
  renameFolder: jest.fn(),
  removeFolder: jest.fn(),
  moveImage: jest.fn(),
  setCover: jest.fn(),
  clearCover: jest.fn(),
  reorderImages: jest.fn(),
  galleryImages: jest.fn(),
  addImages: jest.fn(),
  upload: jest.fn(),
  advanceProcessing: jest.fn(),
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
const imageUploadStub = {
  create: jest.fn().mockResolvedValue([]),
  listAiModels: jest.fn().mockResolvedValue([
    {
      id: 'mdl-upscale',
      name: 'Real-ESRGAN x2plus',
      provider: 'PixPro',
      description: 'Upscale model',
      operation: 'upscale',
      parameters: {},
    },
    {
      id: 'mdl-bg',
      name: 'U²-Net Lite',
      provider: 'PixPro',
      description: 'Background model',
      operation: 'remove-background',
      parameters: {},
    },
  ]),
};

const aiConfigStub = {
  get: jest.fn().mockResolvedValue({
    projectId: 'p-1',
    modelId: null,
    overrides: {},
    defaults: {},
    effective: null,
  }),
  validate: jest.fn(),
  update: jest.fn(),
};

const sessionStub = {
  user: jest.fn(() => ({ id: 'u-1', name: 'Maria', email: 'maria@pixpro.app', role: 'user' })),
};

const uploadProgress: UploadProgress = {
  fileIndex: 0,
  fileName: 'foto.png',
  fileProgress: 100,
  overallProgress: 100,
  completedFiles: 1,
  totalFiles: 1,
};

const file = (name = 'foto.png', type = 'image/png'): File => new File(['pixels'], name, { type });

describe('ProjectDetailComponent', () => {
  let fixture: ComponentFixture<ProjectDetailComponent>;
  let component: ProjectDetailComponent;
  let clickSpy: jest.SpyInstance;

  const render = async (): Promise<void> => {
    fixture.detectChanges();
    await Promise.resolve();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    global.fetch = jest.fn() as unknown as typeof fetch;
    Object.defineProperty(URL, 'createObjectURL', { value: jest.fn(() => 'blob:mock'), writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: jest.fn(), writable: true });
    clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    serviceStub.get.mockResolvedValue(project);
    serviceStub.batches.mockResolvedValue([
      batch('complete'),
      batch('active', { status: 'processing', processedImages: 1 }),
    ]);
    serviceStub.folders.mockResolvedValue([
      { id: 'folder-1', projectId: 'p-1', name: 'Selecionadas', createdAt: '2026-01-01T10:00:00.000Z' },
    ]);
    serviceStub.createFolder.mockResolvedValue({
      id: 'folder-2',
      projectId: 'p-1',
      name: 'Nova',
      createdAt: '2026-01-01T10:00:00.000Z',
    });
    serviceStub.renameFolder.mockResolvedValue({
      id: 'folder-1',
      projectId: 'p-1',
      name: 'Renomeada',
      createdAt: '2026-01-01T10:00:00.000Z',
    });
    serviceStub.removeFolder.mockResolvedValue(undefined);
    serviceStub.moveImage.mockResolvedValue(image('complete-1', { folderId: 'folder-1' }));
    serviceStub.setCover.mockResolvedValue(project);
    serviceStub.clearCover.mockResolvedValue({ ...project, coverImageId: null, coverUrl: null });
    serviceStub.reorderImages.mockResolvedValue(undefined);
    serviceStub.galleryImages.mockResolvedValue([
      image('complete-1'),
      image('new-1'),
      image('new-2', { status: 'processing', processedUrl: null }),
    ]);
    serviceStub.addImages.mockResolvedValue({ projectId: 'p-1', imageCount: 5 });
    serviceStub.upload.mockImplementation(
      async (_projectId: string, _files: File[], _effect: string, onProgress?: (progress: UploadProgress) => void) => {
        onProgress?.(uploadProgress);
        return batch('uploaded', { status: 'processing', processedImages: 0 });
      },
    );
    serviceStub.advanceProcessing.mockResolvedValue(false);

    await TestBed.configureTestingModule({
      imports: [ProjectDetailComponent],
      providers: [
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
        { provide: ProjectsService, useValue: serviceStub },
        { provide: ImagesService, useValue: imageUploadStub },
        { provide: ProjectAiConfigService, useValue: aiConfigStub },
        { provide: SessionService, useValue: sessionStub },
        { provide: ToastService, useValue: toastStub },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: 'p-1' }) } },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProjectDetailComponent);
    component = fixture.componentInstance;
    await component.load();
    await render();
  });

  afterEach(() => {
    clickSpy.mockRestore();
    jest.useRealTimers();
  });

  it('loads the project, batches and gallery', () => {
    expect(serviceStub.get).toHaveBeenCalledWith('p-1');
    expect(serviceStub.batches).toHaveBeenCalledWith('p-1');
    expect(fixture.nativeElement.textContent).toContain('Ensaio Editorial');
    expect(component.processing()).toBe(true);
    expect(component.allImages()).toHaveLength(4);
  });

  it.each(['remove-background', 'object-detection', 'upscale'] as const)(
    'submits %s to the processing API for automatic model selection',
    async (effect) => {
      const photo = file();
      component.effectControl.setValue(effect);
      component.selection.set([{ file: photo, previewUrl: 'blob:mock' }]);
      await component.upload();
      expect(imageUploadStub.create).toHaveBeenCalledWith([photo], { projectId: 'p-1', effect }, expect.any(Function));
      expect(serviceStub.upload).not.toHaveBeenCalled();
    },
  );

  it('shows the automatic model for upscale and updates when the operation changes', async () => {
    TestBed.inject(TranslateService).setTranslation('pt-BR', {
      app: { images: { upload: { modelDefault: 'Automático ({{model}})' } } },
    });
    component.effectControl.setValue('upscale');
    await render();
    expect(fixture.nativeElement.textContent).toContain('Automático (Real-ESRGAN x2plus)');
    component.effectControl.setValue('remove-background');
    await render();
    expect(fixture.nativeElement.textContent).toContain('Automático (U²-Net Lite)');
    component.effectControl.setValue('enhance');
    await render();
    expect(fixture.nativeElement.textContent).not.toContain('Automático (');
  });

  it('renders the not found state and retries', async () => {
    serviceStub.get.mockRejectedValueOnce(new Error('project_not_found'));

    await component.load();
    fixture.detectChanges();

    expect(component.error()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('app.projects.detail.notFoundTitle');

    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.retry();
    expect(loadSpy).toHaveBeenCalled();
  });

  it('renders the loading skeleton before data resolves', () => {
    component.loading.set(true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('ds-skeleton').length).toBeGreaterThan(0);
  });

  it('accepts valid files and rejects invalid ones', () => {
    component.addFiles([file(), file('note.txt', 'text/plain')]);
    expect(component.selection()).toHaveLength(1);

    component.addFiles([{ name: 'big.png', type: 'image/png', size: MAX_FILE_SIZE_BYTES + 1 } as File]);
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.errors.size', { name: 'big.png' });
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.errors.type', { name: 'note.txt' });

    const many = Array.from({ length: MAX_FILES_PER_BATCH }, (_, index) => file(`foto-${index}.png`));
    component.clearSelection();
    component.addFiles(many);
    component.addFiles([file('extra.png')]);

    expect(toastStub.warning).toHaveBeenCalledWith('app.projects.detail.errors.limit');
    expect(component.selection()).toHaveLength(MAX_FILES_PER_BATCH);
  });

  it('accepts files via the input and drag-and-drop handlers', () => {
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', { value: [file('input.png')] });
    component.onFileInput({ target: input } as unknown as Event);

    expect(component.selection()).toHaveLength(1);
    expect(input.value).toBe('');

    const event = {
      preventDefault: jest.fn(),
      dataTransfer: { files: [file('drop.png')] },
    } as unknown as DragEvent;
    component.onDragOver(event);
    expect(component.dragActive()).toBe(true);
    component.onDragLeave(event);
    expect(component.dragActive()).toBe(false);
    component.onDrop(event);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(component.selection()).toHaveLength(2);
  });

  it('ignores new files while uploading and removes or clears selections', () => {
    component.addFiles([file()]);
    component.uploading.set(true);
    component.addFiles([file('other.png')]);
    component.removeFile(0);

    expect(component.selection()).toHaveLength(1);

    component.uploading.set(false);
    component.removeFile(2);
    expect(component.selection()).toHaveLength(1);

    component.clearSelection();
    expect(component.selection()).toHaveLength(0);
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it('uploads the selection, reports progress and reloads the project', async () => {
    component.addFiles([file()]);

    await component.upload();

    expect(serviceStub.upload).toHaveBeenCalledWith('p-1', [expect.any(File)], 'enhance', expect.any(Function));
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.toast.uploaded');
    expect(component.selection()).toHaveLength(0);
    expect(component.uploading()).toBe(false);
    expect(component.progress()).toBeNull();
  });

  it('shows an error toast when upload fails', async () => {
    serviceStub.upload.mockRejectedValueOnce(new Error('boom'));
    component.addFiles([file()]);

    await component.upload();

    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.toast.uploadError');
    expect(component.uploading()).toBe(false);
  });

  it('does nothing when uploading without a selection', async () => {
    await component.upload();

    expect(serviceStub.upload).not.toHaveBeenCalled();
  });

  it('downloads original and processed images', () => {
    component.downloadImage('complete-1', 'original');
    component.downloadImage('complete-1', 'processed');

    expect(clickSpy).toHaveBeenCalledTimes(2);

    component.downloadImage('missing', 'original');
    component.batches.set([batch('no-processed', { images: [image('x', { processedUrl: null })] })]);
    component.downloadImage('x', 'processed');

    expect(clickSpy).toHaveBeenCalledTimes(2);
  });

  it('downloads the gallery as a zip', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    }) as unknown as typeof fetch;

    await component.downloadZip();

    expect(global.fetch).toHaveBeenCalled();
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.toast.downloadStarted');
    expect(component.zipBusy()).toBe(false);
  });

  it('shows an error toast when zip download fails', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('network')) as unknown as typeof fetch;

    await component.downloadZip();

    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.toast.downloadError');
  });

  it('skips zip download when the gallery is empty or busy', async () => {
    component.setGalleryTab('detections');

    await component.downloadZip();
    expect(global.fetch).not.toHaveBeenCalled();

    component.zipBusy.set(true);
    await component.downloadZip();
    expect(component.zipBusy()).toBe(true);
  });

  it('filters the gallery by tab', () => {
    component.batches.set([
      batch('mix', {
        images: [
          image('a', { detections: [{ label: 'person', confidence: 0.9, x: 1, y: 1, width: 10, height: 10 }] }),
          image('b', { processedUrl: null, detections: [] }),
        ],
      }),
    ]);

    component.setGalleryTab('original');
    expect(component.galleryImages()).toHaveLength(2);

    component.setGalleryTab('processed');
    expect(component.galleryImages()).toHaveLength(1);

    component.setGalleryTab('detections');
    expect(component.galleryImages()).toHaveLength(1);
  });

  it('computes batch progress and status labels', () => {
    expect(component.batchProgress(batch('done'))).toBe(100);
    expect(component.batchProgress(batch('empty', { totalImages: 0, processedImages: 0 }))).toBe(0);

    expect(component.statusVariant('completed')).toBe('success');
    expect(component.statusVariant('failed')).toBe('danger');
    expect(component.statusVariant('processing')).toBe('info');
    expect(component.statusVariant('pending')).toBe('warning');

    expect(component.statusKey('processing')).toBe('app.projects.detail.status.processing');
    expect(component.effectKey('upscale')).toBe('app.projects.detail.effects.upscale');
    expect(component.trackFile(0, { file: file(), previewUrl: 'blob:x' })).toBe('blob:x');
  });

  it('polls processing batches and stops when finished', async () => {
    component.batches.set([batch('active', { status: 'processing', processedImages: 1 })]);

    await component.load();
    await jest.advanceTimersByTimeAsync(3000);

    expect(serviceStub.advanceProcessing).toHaveBeenCalledWith('p-1');

    const calls = serviceStub.advanceProcessing.mock.calls.length;
    await jest.advanceTimersByTimeAsync(3000);
    expect(serviceStub.advanceProcessing).toHaveBeenCalledTimes(calls);
  });

  it('stops polling when advancement fails', async () => {
    serviceStub.advanceProcessing.mockRejectedValue(new Error('boom'));
    component.batches.set([batch('active', { status: 'processing', processedImages: 1 })]);

    await component.load();
    await jest.advanceTimersByTimeAsync(3000);

    expect(serviceStub.advanceProcessing).toHaveBeenCalledTimes(1);
  });

  it('renders upload progress, status badges and detection overlays', () => {
    component.addFiles([file()]);
    component.uploading.set(true);
    component.progress.set(uploadProgress);
    component.fileProgress.set({ 0: 50 });
    component.setGalleryTab('detections');
    component.batches.set([
      batch('active', {
        status: 'processing',
        processedImages: 1,
        images: [
          image('detected', {
            status: 'processing',
            detections: [{ label: 'projects.detections.car', confidence: 0.8, x: 5, y: 5, width: 20, height: 20 }],
          }),
        ],
      }),
    ]);

    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('ds-progress').length).toBeGreaterThan(0);
    expect(fixture.nativeElement.textContent).toContain('projects.detections.car');
    expect(fixture.nativeElement.textContent).toContain('app.projects.detail.confidence');
  });

  it('renders gallery empty states', () => {
    component.batches.set([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('app.projects.detail.galleryEmpty');

    component.setGalleryTab('detections');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('app.projects.detail.noDetections');
  });

  it('creates and renames folders with validation and error feedback', async () => {
    const loadFolders = serviceStub.folders.mock.calls.length;

    component.openCreateFolder();
    expect(component.folderDialogOpen()).toBe(true);
    await component.saveFolder();
    expect(serviceStub.createFolder).not.toHaveBeenCalled();
    expect(component.folderForm.controls.name.touched).toBe(true);

    component.folderForm.controls.name.setValue('');
    component.folderForm.controls.name.markAsTouched();
    expect(component.folderFieldError()).toBe('app.projects.detail.folders.validation.nameRequired');
    component.folderForm.controls.name.setValue('x'.repeat(61));
    expect(component.folderFieldError()).toBe('app.projects.detail.folders.validation.nameMax');

    component.folderForm.controls.name.setValue('Destaques');
    await component.saveFolder();
    expect(serviceStub.createFolder).toHaveBeenCalledWith('p-1', 'Destaques');
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.detail.folders.toast.created');
    expect(component.folderDialogOpen()).toBe(false);
    expect(serviceStub.folders.mock.calls.length).toBeGreaterThan(loadFolders);

    const folder = {
      id: 'folder-1',
      projectId: 'p-1',
      name: 'Selecionadas',
      createdAt: '2026-01-01T10:00:00.000Z',
    };
    component.openRenameFolder(folder);
    expect(component.folderForm.controls.name.value).toBe('Selecionadas');
    component.folderForm.controls.name.setValue('Renomeada');
    await component.saveFolder();
    expect(serviceStub.renameFolder).toHaveBeenCalledWith('p-1', 'folder-1', 'Renomeada');
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.detail.folders.toast.renamed');

    component.openCreateFolder();
    component.folderForm.controls.name.setValue('Backup');
    serviceStub.createFolder.mockRejectedValueOnce(new Error('folder_name_taken'));
    await component.saveFolder();
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.folders.toast.nameTaken');

    serviceStub.createFolder.mockRejectedValueOnce(new Error('folder_forbidden'));
    await component.saveFolder();
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.folders.toast.forbidden');

    serviceStub.createFolder.mockRejectedValueOnce(new Error('folder_not_found'));
    await component.saveFolder();
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.folders.toast.notFound');

    serviceStub.createFolder.mockRejectedValueOnce(new Error('boom'));
    await component.saveFolder();
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.folders.toast.saveError');

    component.folderSaving.set(true);
    component.closeFolderDialog();
    expect(component.folderDialogOpen()).toBe(true);
    component.folderSaving.set(false);
    component.closeFolderDialog();
    expect(component.folderDialogOpen()).toBe(false);
  });

  it('deletes folders and returns images to the root', async () => {
    const folder = {
      id: 'folder-1',
      projectId: 'p-1',
      name: 'Selecionadas',
      createdAt: '2026-01-01T10:00:00.000Z',
    };
    const getCalls = serviceStub.get.mock.calls.length;
    component.selectFolder('folder-1');

    component.folderDeleting.set(true);
    component.askDeleteFolder(folder);
    component.cancelDeleteFolder();
    expect(component.folderDeleteTarget()).not.toBeNull();

    component.folderDeleting.set(false);
    await component.confirmDeleteFolder();
    expect(serviceStub.removeFolder).toHaveBeenCalledWith('p-1', 'folder-1');
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.detail.folders.toast.deleted');
    expect(component.selectedFolder()).toBe('all');
    expect(serviceStub.get.mock.calls.length).toBeGreaterThan(getCalls);

    component.folderDeleteTarget.set(null);
    await component.confirmDeleteFolder();
    const removeCalls = serviceStub.removeFolder.mock.calls.length;

    serviceStub.removeFolder.mockRejectedValueOnce(new Error('folder_forbidden'));
    component.askDeleteFolder(folder);
    await component.confirmDeleteFolder();
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.folders.toast.forbidden');

    serviceStub.removeFolder.mockRejectedValueOnce(new Error('boom'));
    component.askDeleteFolder(folder);
    await component.confirmDeleteFolder();
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.folders.toast.deleteError');
    expect(serviceStub.removeFolder.mock.calls.length).toBe(removeCalls + 2);
  });

  it('moves images between folders', async () => {
    const target = image('complete-1');
    const folder = {
      id: 'folder-1',
      projectId: 'p-1',
      name: 'Selecionadas',
      createdAt: '2026-01-01T10:00:00.000Z',
    };

    component.openMoveImage(target);
    expect(component.movingImage()?.id).toBe('complete-1');
    expect(component.moveTarget.value).toBe('root');

    component.moving.set(true);
    component.closeMoveImage();
    expect(component.movingImage()).not.toBeNull();
    component.moving.set(false);
    component.closeMoveImage();
    expect(component.movingImage()).toBeNull();

    component.openMoveImage(target);
    component.moveTarget.setValue(folder.id);
    await component.confirmMoveImage();
    expect(serviceStub.moveImage).toHaveBeenCalledWith('p-1', 'complete-1', folder.id);
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.detail.folders.toast.moved');

    component.openMoveImage(image('complete-2', { folderId: folder.id }));
    component.moveTarget.setValue('root');
    await component.confirmMoveImage();
    expect(serviceStub.moveImage).toHaveBeenLastCalledWith('p-1', 'complete-2', null);

    component.openMoveImage(target);
    serviceStub.moveImage.mockRejectedValueOnce(new Error('folder_not_found'));
    await component.confirmMoveImage();
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.folders.toast.notFound');

    component.openMoveImage(target);
    serviceStub.moveImage.mockRejectedValueOnce(new Error('boom'));
    await component.confirmMoveImage();
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.folders.toast.moveError');

    component.movingImage.set(null);
    await component.confirmMoveImage();
  });

  it('sets and clears the project cover and reports failures', async () => {
    const images = component.allImages();
    expect(component.coverImageId()).toBeNull();
    expect(component.isCover(images[0])).toBe(false);

    serviceStub.setCover.mockResolvedValueOnce({
      ...project,
      coverImageId: images[1].id,
      coverUrl: 'https://cdn.test/cover.jpg',
    });
    await component.setCover(images[1]);
    expect(serviceStub.setCover).toHaveBeenCalledWith('p-1', images[1].id);
    expect(component.isCover(images[1])).toBe(true);
    expect(component.project()?.coverUrl).toBe('https://cdn.test/cover.jpg');
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.detail.folders.toast.coverSet');

    component.coverBusy.set(images[0].id);
    const calls = serviceStub.setCover.mock.calls.length;
    await component.setCover(images[0]);
    expect(serviceStub.setCover).toHaveBeenCalledTimes(calls);
    component.coverBusy.set(null);

    serviceStub.setCover.mockRejectedValueOnce(new Error('boom'));
    await component.setCover(images[0]);
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.folders.toast.coverError');

    await component.clearCover();
    expect(serviceStub.clearCover).toHaveBeenCalledWith('p-1');
    expect(component.coverImageId()).toBeNull();
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.detail.folders.toast.coverRemoved');

    const clearCalls = serviceStub.clearCover.mock.calls.length;
    await component.clearCover();
    expect(serviceStub.clearCover).toHaveBeenCalledTimes(clearCalls);

    component.project.set({ ...project, coverImageId: 'img-1' });
    serviceStub.clearCover.mockRejectedValueOnce(new Error('boom'));
    await component.clearCover();
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.folders.toast.coverRemoveError');
  });

  it('applies the optimistic folder change and rolls back only that folder on failure', async () => {
    const target = component.allImages().find((entry) => entry.id === 'complete-1');
    expect(target).toBeDefined();
    const previousFolderId = target!.folderId;
    let rejectMove: (reason: unknown) => void = () => {};

    component.openMoveImage(target!);
    component.moveTarget.setValue('folder-1');
    serviceStub.moveImage.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectMove = reject;
        }),
    );
    const pending = component.confirmMoveImage();
    expect(component.allImages().find((entry) => entry.id === 'complete-1')?.folderId).toBe('folder-1');

    component.batches.update((batches) =>
      batches.map((batch) => ({
        ...batch,
        images: batch.images.map((entry) =>
          entry.id === 'complete-2' ? { ...entry, name: 'changed mid-move' } : entry,
        ),
      })),
    );
    rejectMove(new Error('folder_move_invalid'));
    await pending;
    expect(component.allImages().find((entry) => entry.id === 'complete-1')?.folderId).toBe(previousFolderId);
    expect(component.allImages().find((entry) => entry.id === 'complete-2')?.name).toBe('changed mid-move');
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.folders.toast.folderMoveInvalid');
  });

  it('keeps the successful move when the post-success reload fails', async () => {
    const target = component.allImages().find((entry) => entry.id === 'complete-1');
    expect(target).toBeDefined();
    const dangerCalls = toastStub.danger.mock.calls.length;

    component.openMoveImage(target!);
    component.moveTarget.setValue('folder-1');
    serviceStub.get.mockRejectedValueOnce(new Error('reload failed'));
    await component.confirmMoveImage();

    expect(serviceStub.moveImage).toHaveBeenCalledWith('p-1', 'complete-1', 'folder-1');
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.detail.folders.toast.moved');
    expect(toastStub.danger).toHaveBeenCalledTimes(dangerCalls);
    expect(component.allImages().find((entry) => entry.id === 'complete-1')?.folderId).toBe('folder-1');
    expect(component.moving()).toBe(false);
  });

  it('applies optimistic cover changes and rolls them back on failure', async () => {
    const target = component.allImages()[1];
    const previousProject = component.project();
    const previousCover = {
      coverImageId: previousProject?.coverImageId ?? null,
      coverUrl: previousProject?.coverUrl ?? null,
    };
    let rejectSetCover: (reason: unknown) => void = () => {};

    serviceStub.setCover.mockImplementationOnce(
      () =>
        new Promise<Project>((_resolve, reject) => {
          rejectSetCover = reject;
        }),
    );
    const setting = component.setCover(target);
    expect(component.coverImageId()).toBe(target.id);
    expect(component.project()?.coverUrl).toBe(target.processedUrl ?? target.originalUrl);

    rejectSetCover(new Error('cover_image_invalid'));
    await setting;
    expect(component.project()).toMatchObject(previousCover);
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.folders.toast.coverImageInvalid');

    const withCover: Project = { ...project, coverImageId: target.id, coverUrl: target.processedUrl };
    component.project.set(withCover);
    let rejectClearCover: (reason: unknown) => void = () => {};
    serviceStub.clearCover.mockImplementationOnce(
      () =>
        new Promise<Project>((_resolve, reject) => {
          rejectClearCover = reject;
        }),
    );
    const clearing = component.clearCover();
    expect(component.coverImageId()).toBeNull();
    expect(component.project()?.coverUrl).toBeNull();

    rejectClearCover(new Error('cover_image_invalid'));
    await clearing;
    expect(component.project()).toMatchObject({
      coverImageId: withCover.coverImageId,
      coverUrl: withCover.coverUrl,
    });
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.folders.toast.coverImageInvalid');
  });

  it('preserves unrelated project updates while rolling back cover fields', async () => {
    const target = component.allImages()[1];
    let rejectSetCover: (reason: unknown) => void = () => {};

    serviceStub.setCover.mockImplementationOnce(
      () =>
        new Promise<Project>((_resolve, reject) => {
          rejectSetCover = reject;
        }),
    );
    const setting = component.setCover(target);
    component.project.update((current) => (current ? { ...current, name: 'Updated during set' } : current));
    rejectSetCover(new Error('boom'));
    await setting;

    expect(component.project()).toMatchObject({
      name: 'Updated during set',
      coverImageId: null,
      coverUrl: null,
    });

    component.project.set({
      ...project,
      name: 'Updated during set',
      coverImageId: target.id,
      coverUrl: target.processedUrl,
    });
    let rejectClearCover: (reason: unknown) => void = () => {};
    serviceStub.clearCover.mockImplementationOnce(
      () =>
        new Promise<Project>((_resolve, reject) => {
          rejectClearCover = reject;
        }),
    );
    const clearing = component.clearCover();
    component.project.update((current) => (current ? { ...current, name: 'Updated during clear' } : current));
    rejectClearCover(new Error('boom'));
    await clearing;

    expect(component.project()).toMatchObject({
      name: 'Updated during clear',
      coverImageId: target.id,
      coverUrl: target.processedUrl,
    });
  });

  it.each([
    ['folder_unauthorized', 'app.projects.detail.folders.toast.forbidden'],
    ['image_not_found', 'app.projects.detail.folders.toast.imageNotFound'],
  ])('maps move failure %s to %s', async (message, key) => {
    component.openMoveImage(component.allImages()[0]);
    serviceStub.moveImage.mockRejectedValueOnce(new Error(message));

    await component.confirmMoveImage();

    expect(toastStub.danger).toHaveBeenCalledWith(key);
  });

  it.each([
    ['project_unauthorized', 'set', 'app.projects.detail.folders.toast.forbidden'],
    ['project_not_found', 'set', 'app.projects.detail.folders.toast.projectNotFound'],
    ['image_not_found', 'set', 'app.projects.detail.folders.toast.imageNotFound'],
    ['project_unauthorized', 'clear', 'app.projects.detail.folders.toast.forbidden'],
    ['project_not_found', 'clear', 'app.projects.detail.folders.toast.projectNotFound'],
    ['image_not_found', 'clear', 'app.projects.detail.folders.toast.imageNotFound'],
  ])('maps cover failure %s during %s to %s', async (message, operation, key) => {
    if (operation === 'clear') {
      component.project.set({ ...project, coverImageId: 'complete-1', coverUrl: 'https://cdn.test/cover.jpg' });
      serviceStub.clearCover.mockRejectedValueOnce(new Error(message));
      await component.clearCover();
    } else {
      serviceStub.setCover.mockRejectedValueOnce(new Error(message));
      await component.setCover(component.allImages()[0]);
    }

    expect(toastStub.danger).toHaveBeenCalledWith(key);
  });

  it('filters the gallery by folder and counts images', () => {
    component.batches.set([
      batch('folders', {
        images: [
          image('a', { folderId: 'folder-1', position: 0 }),
          image('b', { folderId: null, position: 1 }),
          image('c', { folderId: 'folder-1', position: 2 }),
        ],
      }),
    ]);

    expect(component.folderCount(null)).toBe(1);
    expect(component.folderCount('folder-1')).toBe(2);
    expect(component.folderName('folder-1')).toBe('Selecionadas');
    expect(component.folderName(null)).toBe('');

    component.selectFolder('folder-1');
    expect(component.galleryImages().map((entry) => entry.id)).toEqual(['a', 'c']);

    component.selectFolder('root');
    expect(component.galleryImages().map((entry) => entry.id)).toEqual(['b']);

    component.selectFolder('all');
    expect(component.galleryImages()).toHaveLength(3);
  });

  it('reorders gallery images by drag and drop', async () => {
    const images = component.allImages();
    const list = fixture.debugElement.query(By.directive(CdkDropList)).nativeElement as HTMLElement;
    expect(list.classList.contains('cdk-drop-list-disabled')).toBe(false);
    expect(fixture.debugElement.queryAll(By.directive(CdkDrag))).toHaveLength(4);

    const dropEvent = (previousIndex: number, currentIndex: number): CdkDragDrop<ProjectImage[]> =>
      ({
        previousIndex,
        currentIndex,
        container: { data: images },
      }) as unknown as CdkDragDrop<ProjectImage[]>;
    const flush = async (): Promise<void> => {
      for (let index = 0; index < 20; index += 1) {
        await Promise.resolve();
      }
    };

    component.onImageDrop(dropEvent(1, 0));
    await flush();
    expect(serviceStub.reorderImages).toHaveBeenCalledWith('p-1', [
      images[1].id,
      images[0].id,
      images[2].id,
      images[3].id,
    ]);
    expect(component.reorderAnnouncement()).toEqual({
      key: 'app.projects.detail.folders.reorderAnnouncement',
      params: { name: images[1].name, position: 1 },
    });
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.detail.folders.toast.reordered');

    serviceStub.reorderImages.mockRejectedValueOnce(new Error('boom'));
    component.onImageDrop(dropEvent(0, 1));
    await flush();
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.folders.toast.reorderError');

    const calls = serviceStub.reorderImages.mock.calls.length;
    component.onImageDrop(dropEvent(0, 0));
    await flush();
    expect(serviceStub.reorderImages).toHaveBeenCalledTimes(calls);
  });

  it('reorders images with keyboard controls and blocks boundaries', async () => {
    const images = component.allImages();
    expect(component.canReorder()).toBe(true);
    expect(component.canMoveImage(images[0].id, -1)).toBe(false);
    expect(component.canMoveImage(images[0].id, 1)).toBe(true);
    expect(component.canMoveImage(images[3].id, 1)).toBe(false);

    component.moveImageByStep(images[1].id, -1);
    for (let index = 0; index < 20; index += 1) {
      await Promise.resolve();
    }

    expect(serviceStub.reorderImages).toHaveBeenCalledWith('p-1', [
      images[1].id,
      images[0].id,
      images[2].id,
      images[3].id,
    ]);
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.detail.folders.toast.reordered');
    expect(component.reorderAnnouncement()).toEqual({
      key: 'app.projects.detail.folders.reorderAnnouncement',
      params: { name: images[1].name, position: 1 },
    });

    component.selectFolder('root');
    expect(component.canReorder()).toBe(false);
    const calls = serviceStub.reorderImages.mock.calls.length;
    component.moveImageByStep(images[0].id, 1);
    expect(serviceStub.reorderImages).toHaveBeenCalledTimes(calls);
  });

  it('disables drag and drop while the gallery is filtered', () => {
    component.selectFolder('root');
    fixture.detectChanges();

    const list = fixture.debugElement.query(By.directive(CdkDropList)).nativeElement as HTMLElement;
    expect(list.classList.contains('cdk-drop-list-disabled')).toBe(true);
    expect(fixture.debugElement.queryAll(By.directive(CdkDrag))).toHaveLength(4);

    const images = component.allImages();
    const calls = serviceStub.reorderImages.mock.calls.length;
    component.onImageDrop({
      previousIndex: 0,
      currentIndex: 1,
      container: { data: images },
    } as unknown as CdkDragDrop<ProjectImage[]>);
    expect(serviceStub.reorderImages).toHaveBeenCalledTimes(calls);
  });

  it('renders folder controls and dialogs', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('app.projects.detail.folders.title');
    expect(fixture.nativeElement.textContent).toContain('Selecionadas');

    component.openCreateFolder();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('app.projects.detail.folders.createTitle');

    component.closeFolderDialog();
    component.openRenameFolder({
      id: 'folder-1',
      projectId: 'p-1',
      name: 'Selecionadas',
      createdAt: '2026-01-01T10:00:00.000Z',
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('app.projects.detail.folders.editTitle');

    component.closeFolderDialog();
    component.askDeleteFolder({
      id: 'folder-1',
      projectId: 'p-1',
      name: 'Selecionadas',
      createdAt: '2026-01-01T10:00:00.000Z',
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('app.projects.detail.folders.deleteTitle');

    component.cancelDeleteFolder();
    component.openMoveImage(image('complete-1'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('app.projects.detail.folders.moveTitle');
  });

  it('loads the gallery, hides images already in the project and toggles selection', async () => {
    component.openAddImages();
    await component.loadAddGallery();

    expect(component.addImagesOpen()).toBe(true);
    expect(component.addImagesLoading()).toBe(false);
    expect(component.addableGalleryImages().map((entry) => entry.id)).toEqual(['new-1', 'new-2']);

    component.toggleGalleryImage(image('new-1'));
    expect(component.addImageSelection()).toEqual(['new-1']);
    expect(component.isGallerySelected('new-1')).toBe(true);

    component.toggleGalleryImage(image('new-1'));
    expect(component.addImageSelection()).toEqual([]);

    component.addImagesSubmitting.set(true);
    component.toggleGalleryImage(image('new-2'));
    expect(component.addImageSelection()).toEqual([]);
  });

  it('blocks selections when the project image limit is reached', () => {
    const images = Array.from({ length: 200 }, (_, index) => image(`existing-${index}`));
    component.batches.set([batch('full', { images })]);
    component.addGalleryImages.set([image('new-1')]);

    expect(component.projectImageCount()).toBe(200);
    expect(component.addImagesRemaining()).toBe(0);

    component.toggleGalleryImage(image('new-1'));
    expect(component.addImageSelection()).toEqual([]);
    expect(toastStub.warning).toHaveBeenCalledWith('app.projects.detail.addImages.limitReached');
  });

  it('adds selected images and reloads the project', async () => {
    const getCalls = serviceStub.get.mock.calls.length;
    component.addImagesOpen.set(true);
    await component.loadAddGallery();
    component.toggleGalleryImage(image('new-1'));
    component.toggleGalleryImage(image('new-2'));

    await component.confirmAddImages();

    expect(serviceStub.addImages).toHaveBeenCalledWith('p-1', ['new-1', 'new-2']);
    expect(toastStub.success).toHaveBeenCalledWith('app.projects.detail.addImages.toast.added', { count: 2 });
    expect(component.addImagesOpen()).toBe(false);
    expect(component.addImageSelection()).toEqual([]);
    expect(component.addImagesSubmitting()).toBe(false);
    expect(serviceStub.get.mock.calls.length).toBeGreaterThan(getCalls);
  });

  it('maps add-images failures to friendly messages', async () => {
    const cases: Array<[string, string]> = [
      ['project_images_duplicate', 'app.projects.detail.addImages.toast.duplicate'],
      ['project_images_limit', 'app.projects.detail.addImages.toast.limit'],
      ['project_images_forbidden', 'app.projects.detail.addImages.toast.forbidden'],
      ['project_images_not_found', 'app.projects.detail.addImages.toast.notFound'],
      ['boom', 'app.projects.detail.addImages.toast.invalid'],
    ];

    for (const [message, key] of cases) {
      component.addImagesOpen.set(true);
      component.addImageSelection.set(['new-1']);
      serviceStub.addImages.mockRejectedValueOnce(new Error(message));

      await component.confirmAddImages();

      expect(toastStub.danger).toHaveBeenLastCalledWith(key);
      expect(component.addImagesSubmitting()).toBe(false);
    }
  });

  it('reports gallery loading failures and guards closing while submitting', async () => {
    serviceStub.galleryImages.mockRejectedValueOnce(new Error('boom'));

    await component.loadAddGallery();

    expect(component.addImagesError()).toBe(true);
    expect(toastStub.danger).toHaveBeenCalledWith('app.projects.detail.addImages.toast.loadError');

    component.addImagesOpen.set(true);
    component.addImagesSubmitting.set(true);
    component.closeAddImages();
    expect(component.addImagesOpen()).toBe(true);

    component.addImagesSubmitting.set(false);
    component.closeAddImages();
    expect(component.addImagesOpen()).toBe(false);

    component.addImageSelection.set([]);
    await component.confirmAddImages();
    expect(serviceStub.addImages).not.toHaveBeenCalled();
  });
});
