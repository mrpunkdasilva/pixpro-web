import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { CdkDrag, CdkDropList, moveItemInArray, type CdkDragDrop } from '@angular/cdk/drag-drop';
import { DatePipe, DecimalPipe, NgClass } from '@angular/common';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { ImagesService } from '@features/images/data';
import { AutomaticAiModelComponent } from '@features/images/automatic-ai-model.component';
import { ToastService } from '@features/shared/notifications';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ContainerComponent,
  DialogComponent,
  FormComponent,
  HeadingComponent,
  InlineComponent,
  InputComponent,
  LinkComponent,
  MainComponent,
  OptimizedImageDirective,
  ProgressComponent,
  SelectComponent,
  SkeletonComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';
import type { BadgeVariant } from '@shared/ui';

import { ProjectAiConfigPanelComponent } from './project-ai-config-panel.component';

import type {
  Batch,
  EffectType,
  ProcessingStatus,
  Project,
  ProjectFolder,
  ProjectImage,
  UploadProgress,
} from '../../data';
import {
  ACCEPTED_EXTENSIONS,
  ACCEPTED_MIME_TYPES,
  EFFECTS,
  MAX_FILES_PER_BATCH,
  MAX_FILE_SIZE_BYTES,
  MAX_FOLDER_NAME_LENGTH,
  MAX_PROJECT_IMAGES,
  ProjectsService,
  createZip,
} from '../../data';

interface SelectedFile {
  file: File;
  previewUrl: string;
}

type GalleryTab = 'original' | 'processed' | 'detections';

@Component({
  selector: 'app-project-detail',
  standalone: true,
  imports: [
    CdkDrag,
    CdkDropList,
    ReactiveFormsModule,
    TranslatePipe,
    DatePipe,
    DecimalPipe,
    NgClass,
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ContainerComponent,
    DialogComponent,
    FormComponent,
    HeadingComponent,
    InlineComponent,
    InputComponent,
    LinkComponent,
    MainComponent,
    OptimizedImageDirective,
    ProgressComponent,
    SelectComponent,
    AutomaticAiModelComponent,
    ProjectAiConfigPanelComponent,
    SkeletonComponent,
    StackComponent,
    TextComponent,
  ],
  templateUrl: './project-detail.component.html',
  styles: [
    `
      .cdk-drag-placeholder {
        opacity: 0.4;
      }

      .cdk-drag-animating,
      .cdk-drop-list-dragging .cdk-drag:not(.cdk-drag-placeholder) {
        transition: transform var(--duration-base) var(--easing-out);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly projectsService = inject(ProjectsService);
  private readonly imagesService = inject(ImagesService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly projectId = this.route.snapshot.paramMap.get('id') ?? '';
  readonly effects = EFFECTS;
  readonly galleryTabs: GalleryTab[] = ['original', 'processed', 'detections'];
  readonly effectControl = new FormControl<EffectType>('enhance', { nonNullable: true });
  readonly selectedEffect = toSignal(this.effectControl.valueChanges, {
    initialValue: this.effectControl.value,
  });

  readonly project = signal<Project | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);

  readonly batches = signal<Batch[]>([]);
  readonly folders = signal<ProjectFolder[]>([]);
  readonly selectedFolder = signal('all');

  readonly folderDialogOpen = signal(false);
  readonly editingFolder = signal<ProjectFolder | null>(null);
  readonly folderSaving = signal(false);
  readonly folderDeleteTarget = signal<ProjectFolder | null>(null);
  readonly folderDeleting = signal(false);
  readonly folderForm = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(MAX_FOLDER_NAME_LENGTH)]],
  });

  readonly movingImage = signal<ProjectImage | null>(null);
  readonly moveTarget = new FormControl('root', { nonNullable: true });
  readonly moving = signal(false);
  readonly coverBusy = signal<string | null>(null);
  readonly reorderBusy = signal(false);
  readonly reorderAnnouncement = signal<{
    key: string;
    params: { name: string; position: number };
  } | null>(null);

  readonly selection = signal<SelectedFile[]>([]);
  readonly dragActive = signal(false);
  readonly uploading = signal(false);
  readonly progress = signal<UploadProgress | null>(null);
  readonly fileProgress = signal<Partial<Record<number, number>>>({});
  readonly zipBusy = signal(false);
  readonly galleryTab = signal<GalleryTab>('processed');
  readonly maxProjectImages = MAX_PROJECT_IMAGES;

  readonly addImagesOpen = signal(false);
  readonly addImagesLoading = signal(false);
  readonly addImagesError = signal(false);
  readonly addImagesSubmitting = signal(false);
  readonly addGalleryImages = signal<ProjectImage[]>([]);
  readonly addImageSelection = signal<string[]>([]);

  readonly allImages = computed(() =>
    this.batches()
      .flatMap((batch) => batch.images)
      .slice()
      .sort((a, b) => a.position - b.position),
  );
  readonly projectImageCount = computed(() => this.allImages().length);
  readonly addableGalleryImages = computed(() => {
    const existing = new Set(this.allImages().map((image) => image.id));
    return this.addGalleryImages().filter((image) => !existing.has(image.id));
  });
  readonly addImagesRemaining = computed(() =>
    Math.max(0, MAX_PROJECT_IMAGES - this.projectImageCount() - this.addImageSelection().length),
  );
  readonly processing = computed(() =>
    this.batches().some(
      (batch) =>
        batch.status === 'processing' ||
        batch.status === 'pending' ||
        batch.images.some((image) => image.status === 'processing' || image.status === 'pending'),
    ),
  );
  readonly coverImageId = computed(() => this.project()?.coverImageId ?? null);
  readonly galleryImages = computed(() => {
    const folder = this.selectedFolder();
    const images = this.allImages().filter((image) => {
      if (folder === 'all') {
        return true;
      }
      return folder === 'root' ? image.folderId === null : image.folderId === folder;
    });
    switch (this.galleryTab()) {
      case 'original':
        return images;
      case 'detections':
        return images.filter((image) => image.detections.length > 0);
      default:
        return images.filter((image) => image.processedUrl !== null);
    }
  });
  readonly reorderAvailable = computed(
    () =>
      this.selectedFolder() === 'all' &&
      this.allImages().length > 0 &&
      this.galleryImages().length === this.allImages().length,
  );
  readonly canReorder = computed(() => this.reorderAvailable() && !this.reorderBusy());

  private pollTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.stopPolling();
      this.revokeSelection();
    });
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    try {
      const [project, batches, folders] = await Promise.all([
        this.projectsService.get(this.projectId),
        this.projectsService.batches(this.projectId),
        this.projectsService.folders(this.projectId),
      ]);
      this.project.set(project);
      this.batches.set(batches);
      this.folders.set(folders);
      this.syncPolling();
    } catch {
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  retry(): void {
    void this.load();
  }

  openAddImages(): void {
    this.addImageSelection.set([]);
    this.addImagesOpen.set(true);
    void this.loadAddGallery();
  }

  closeAddImages(): void {
    if (this.addImagesSubmitting()) {
      return;
    }
    this.addImagesOpen.set(false);
  }

  async loadAddGallery(): Promise<void> {
    this.addImagesLoading.set(true);
    this.addImagesError.set(false);
    try {
      this.addGalleryImages.set(await this.projectsService.galleryImages());
    } catch {
      this.addImagesError.set(true);
      this.toast.danger('app.projects.detail.addImages.toast.loadError');
    } finally {
      this.addImagesLoading.set(false);
    }
  }

  isGallerySelected(imageId: string): boolean {
    return this.addImageSelection().includes(imageId);
  }

  toggleGalleryImage(image: ProjectImage): void {
    if (this.addImagesSubmitting()) {
      return;
    }
    if (this.isGallerySelected(image.id)) {
      this.addImageSelection.update((ids) => ids.filter((id) => id !== image.id));
      return;
    }
    if (this.addImagesRemaining() <= 0) {
      this.toast.warning('app.projects.detail.addImages.limitReached');
      return;
    }
    this.addImageSelection.update((ids) => [...ids, image.id]);
  }

  async confirmAddImages(): Promise<void> {
    const imageIds = this.addImageSelection();
    if (imageIds.length === 0 || this.addImagesSubmitting()) {
      return;
    }

    this.addImagesSubmitting.set(true);
    try {
      await this.projectsService.addImages(this.projectId, imageIds);
      this.toast.success('app.projects.detail.addImages.toast.added', { count: imageIds.length });
      this.addImagesOpen.set(false);
      this.addImageSelection.set([]);
      await this.reloadProject();
    } catch (error) {
      this.toast.danger(addImagesErrorKey(error));
    } finally {
      this.addImagesSubmitting.set(false);
    }
  }

  onFileInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files) {
      this.addFiles(Array.from(input.files));
    }
    input.value = '';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragActive.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    this.dragActive.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragActive.set(false);
    if (event.dataTransfer?.files) {
      this.addFiles(Array.from(event.dataTransfer.files));
    }
  }

  addFiles(files: File[]): void {
    if (this.uploading()) {
      return;
    }
    const current = this.selection();
    const remaining = MAX_FILES_PER_BATCH - current.length;
    if (remaining <= 0) {
      this.toast.warning('app.projects.detail.errors.limit');
      return;
    }

    const accepted: SelectedFile[] = [];
    for (const file of files.slice(0, remaining)) {
      if (!isAcceptedFile(file)) {
        this.toast.danger('app.projects.detail.errors.type', { name: file.name });
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        this.toast.danger('app.projects.detail.errors.size', { name: file.name });
        continue;
      }
      accepted.push({ file, previewUrl: URL.createObjectURL(file) });
    }

    if (files.length > remaining) {
      this.toast.warning('app.projects.detail.errors.limit');
    }
    if (accepted.length > 0) {
      this.selection.set([...current, ...accepted]);
    }
  }

  removeFile(index: number): void {
    if (this.uploading()) {
      return;
    }
    const current = this.selection();
    const target = current[index];
    if (!target) {
      return;
    }
    URL.revokeObjectURL(target.previewUrl);
    this.selection.set(current.filter((_, position) => position !== index));
  }

  clearSelection(): void {
    if (this.uploading()) {
      return;
    }
    this.revokeSelection();
  }

  async upload(): Promise<void> {
    const files = this.selection().map((item) => item.file);
    if (files.length === 0 || this.uploading()) {
      return;
    }
    this.uploading.set(true);
    this.progress.set(null);
    this.fileProgress.set({});
    try {
      const effect = this.effectControl.value;
      const onProgress = (progress: UploadProgress): void => {
        this.progress.set(progress);
        this.fileProgress.update((map) => ({ ...map, [progress.fileIndex]: progress.fileProgress }));
      };
      if (effect === 'remove-background' || effect === 'object-detection' || effect === 'upscale') {
        await this.imagesService.create(files, { projectId: this.projectId, effect }, onProgress);
      } else {
        await this.projectsService.upload(this.projectId, files, effect, onProgress);
      }
      this.revokeSelection();
      this.toast.success('app.projects.toast.uploaded');
      await this.reloadProject();
    } catch {
      this.toast.danger('app.projects.toast.uploadError');
    } finally {
      this.uploading.set(false);
      this.progress.set(null);
      this.fileProgress.set({});
    }
  }

  downloadImage(imageId: string, kind: 'original' | 'processed'): void {
    const image = this.allImages().find((item) => item.id === imageId);
    if (!image) {
      return;
    }
    const url = kind === 'processed' ? image.processedUrl : image.originalUrl;
    if (!url) {
      return;
    }
    triggerDownload(url, kind === 'processed' ? withSuffix(image.name, '-processada') : image.name);
  }

  async downloadZip(): Promise<void> {
    const images = this.galleryImages();
    if (images.length === 0 || this.zipBusy()) {
      return;
    }
    this.zipBusy.set(true);
    try {
      const entries = await Promise.all(
        images.map(async (image, index) => {
          const url = image.processedUrl ?? image.originalUrl;
          const response = await fetch(url);
          const data = new Uint8Array(await response.arrayBuffer());
          return { name: uniqueFileName(image.name, index), data };
        }),
      );
      const blob = createZip(entries);
      const objectUrl = URL.createObjectURL(blob);
      triggerDownload(objectUrl, `${slugify(this.project()?.name ?? 'pixpro')}-imagens.zip`);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
      this.toast.success('app.projects.toast.downloadStarted');
    } catch {
      this.toast.danger('app.projects.toast.downloadError');
    } finally {
      this.zipBusy.set(false);
    }
  }

  setGalleryTab(tab: GalleryTab): void {
    this.galleryTab.set(tab);
  }

  selectFolder(folderId: string): void {
    this.selectedFolder.set(folderId);
  }

  folderCount(folderId: string | null): number {
    const images = this.allImages();
    return folderId === null
      ? images.filter((image) => image.folderId === null).length
      : images.filter((image) => image.folderId === folderId).length;
  }

  folderName(folderId: string | null): string {
    if (!folderId) {
      return '';
    }
    return this.folders().find((folder) => folder.id === folderId)?.name ?? '';
  }

  openCreateFolder(): void {
    this.editingFolder.set(null);
    this.folderForm.reset({ name: '' });
    this.folderDialogOpen.set(true);
  }

  openRenameFolder(folder: ProjectFolder): void {
    this.editingFolder.set(folder);
    this.folderForm.reset({ name: folder.name });
    this.folderDialogOpen.set(true);
  }

  closeFolderDialog(): void {
    if (this.folderSaving()) {
      return;
    }
    this.folderDialogOpen.set(false);
  }

  folderFieldError(): string {
    const control = this.folderForm.controls.name;
    if (!control.touched || !control.errors) {
      return '';
    }
    return control.errors['required']
      ? 'app.projects.detail.folders.validation.nameRequired'
      : 'app.projects.detail.folders.validation.nameMax';
  }

  async saveFolder(): Promise<void> {
    if (this.folderForm.invalid) {
      this.folderForm.markAllAsTouched();
      return;
    }
    const name = this.folderForm.controls.name.value;
    const editing = this.editingFolder();
    this.folderSaving.set(true);
    try {
      if (editing) {
        await this.projectsService.renameFolder(this.projectId, editing.id, name);
        this.toast.success('app.projects.detail.folders.toast.renamed');
      } else {
        await this.projectsService.createFolder(this.projectId, name);
        this.toast.success('app.projects.detail.folders.toast.created');
      }
      this.folderDialogOpen.set(false);
      await Promise.all([this.reloadProject(), this.reloadFolders()]);
    } catch (error) {
      this.toast.danger(folderErrorKey(error));
    } finally {
      this.folderSaving.set(false);
    }
  }

  askDeleteFolder(folder: ProjectFolder): void {
    this.folderDeleteTarget.set(folder);
  }

  cancelDeleteFolder(): void {
    if (this.folderDeleting()) {
      return;
    }
    this.folderDeleteTarget.set(null);
  }

  async confirmDeleteFolder(): Promise<void> {
    const target = this.folderDeleteTarget();
    if (!target) {
      return;
    }
    this.folderDeleting.set(true);
    try {
      await this.projectsService.removeFolder(this.projectId, target.id);
      this.toast.success('app.projects.detail.folders.toast.deleted');
      this.folderDeleteTarget.set(null);
      if (this.selectedFolder() === target.id) {
        this.selectedFolder.set('all');
      }
      await Promise.all([this.reloadProject(), this.reloadFolders()]);
    } catch (error) {
      this.toast.danger(folderActionErrorKey(error, 'app.projects.detail.folders.toast.deleteError'));
    } finally {
      this.folderDeleting.set(false);
    }
  }

  openMoveImage(image: ProjectImage): void {
    this.movingImage.set(image);
    this.moveTarget.setValue(image.folderId ?? 'root');
  }

  closeMoveImage(): void {
    if (this.moving()) {
      return;
    }
    this.movingImage.set(null);
  }

  async confirmMoveImage(): Promise<void> {
    const image = this.movingImage();
    if (!image || this.moving()) {
      return;
    }
    const target = this.moveTarget.value;
    const folderId = target === 'root' ? null : target;
    const previousFolderId = image.folderId;
    this.moving.set(true);
    this.batches.update((batches) =>
      batches.map((batch) => ({
        ...batch,
        images: batch.images.map((entry) => (entry.id === image.id ? { ...entry, folderId } : entry)),
      })),
    );
    try {
      try {
        await this.projectsService.moveImage(this.projectId, image.id, folderId);
      } catch (error) {
        this.batches.update((batches) =>
          batches.map((batch) => ({
            ...batch,
            images: batch.images.map((entry) =>
              entry.id === image.id ? { ...entry, folderId: previousFolderId } : entry,
            ),
          })),
        );
        this.toast.danger(moveErrorKey(error));
        return;
      }
      this.toast.success('app.projects.detail.folders.toast.moved');
      this.movingImage.set(null);
      await Promise.all([this.reloadProject(), this.reloadFolders()]).catch(() => undefined);
    } finally {
      this.moving.set(false);
    }
  }

  async setCover(image: ProjectImage): Promise<void> {
    if (this.coverBusy() !== null) {
      return;
    }
    const previousCoverImageId = this.project()?.coverImageId ?? null;
    const previousCoverUrl = this.project()?.coverUrl ?? null;
    this.coverBusy.set(image.id);
    this.project.update((current) =>
      current ? { ...current, coverImageId: image.id, coverUrl: image.processedUrl ?? image.originalUrl } : current,
    );
    try {
      const project = await this.projectsService.setCover(this.projectId, image.id);
      this.project.set(project);
      this.toast.success('app.projects.detail.folders.toast.coverSet');
    } catch (error) {
      this.project.update((current) =>
        current ? { ...current, coverImageId: previousCoverImageId, coverUrl: previousCoverUrl } : current,
      );
      this.toast.danger(coverErrorKey(error, 'app.projects.detail.folders.toast.coverError'));
    } finally {
      this.coverBusy.set(null);
    }
  }

  async clearCover(): Promise<void> {
    if (this.coverBusy() !== null || this.coverImageId() === null) {
      return;
    }
    const previousCoverImageId = this.project()?.coverImageId ?? null;
    const previousCoverUrl = this.project()?.coverUrl ?? null;
    this.coverBusy.set('clear');
    this.project.update((current) => (current ? { ...current, coverImageId: null, coverUrl: null } : current));
    try {
      const project = await this.projectsService.clearCover(this.projectId);
      this.project.set(project);
      this.toast.success('app.projects.detail.folders.toast.coverRemoved');
    } catch (error) {
      this.project.update((current) =>
        current ? { ...current, coverImageId: previousCoverImageId, coverUrl: previousCoverUrl } : current,
      );
      this.toast.danger(coverErrorKey(error, 'app.projects.detail.folders.toast.coverRemoveError'));
    } finally {
      this.coverBusy.set(null);
    }
  }

  isCover(image: ProjectImage): boolean {
    return this.coverImageId() === image.id;
  }

  canMoveImage(imageId: string, direction: -1 | 1): boolean {
    if (!this.canReorder()) {
      return false;
    }
    const visible = this.galleryImages().map((image) => image.id);
    const index = visible.indexOf(imageId);
    const target = index + direction;
    return index >= 0 && target >= 0 && target < visible.length;
  }

  moveImageByStep(imageId: string, direction: -1 | 1): void {
    if (!this.canMoveImage(imageId, direction)) {
      return;
    }
    const visible = this.galleryImages().map((image) => image.id);
    const index = visible.indexOf(imageId);
    const target = index + direction;
    const image = this.galleryImages()[index];
    [visible[index], visible[target]] = [visible[target], visible[index]];
    void this.persistReorder(visible, {
      key: 'app.projects.detail.folders.reorderAnnouncement',
      params: { name: image.name, position: target + 1 },
    });
  }

  onImageDrop(event: CdkDragDrop<ProjectImage[]>): void {
    if (!this.canReorder() || event.previousIndex === event.currentIndex) {
      return;
    }
    const next = [...event.container.data];
    moveItemInArray(next, event.previousIndex, event.currentIndex);
    const moved = next[event.currentIndex];
    void this.persistReorder(
      next.map((image) => image.id),
      {
        key: 'app.projects.detail.folders.reorderAnnouncement',
        params: { name: moved.name, position: event.currentIndex + 1 },
      },
    );
  }

  private async persistReorder(
    next: string[],
    announcement?: { key: string; params: { name: string; position: number } },
  ): Promise<void> {
    this.reorderBusy.set(true);
    try {
      await this.projectsService.reorderImages(this.projectId, next);
      if (announcement) {
        this.reorderAnnouncement.set(announcement);
      }
      this.toast.success('app.projects.detail.folders.toast.reordered');
    } catch {
      this.toast.danger('app.projects.detail.folders.toast.reorderError');
    } finally {
      this.reorderBusy.set(false);
    }
  }

  private async reloadFolders(): Promise<void> {
    this.folders.set(await this.projectsService.folders(this.projectId));
  }

  batchProgress(batch: Batch): number {
    if (batch.totalImages === 0) {
      return 0;
    }
    return (batch.processedImages / batch.totalImages) * 100;
  }

  statusVariant(status: ProcessingStatus): BadgeVariant {
    switch (status) {
      case 'completed':
        return 'success';
      case 'failed':
        return 'danger';
      case 'processing':
        return 'info';
      default:
        return 'warning';
    }
  }

  statusKey(status: ProcessingStatus): string {
    return `app.projects.detail.status.${status}`;
  }

  effectKey(effect: EffectType): string {
    return `app.projects.detail.effects.${effect}`;
  }

  trackFile(_: number, item: SelectedFile): string {
    return item.previewUrl;
  }

  private async reloadProject(): Promise<void> {
    const [project, batches] = await Promise.all([
      this.projectsService.get(this.projectId),
      this.projectsService.batches(this.projectId),
    ]);
    this.project.set(project);
    this.batches.set(batches);
    this.syncPolling();
  }

  private syncPolling(): void {
    if (this.processing()) {
      if (this.pollTimer === null) {
        this.pollTimer = setInterval(() => void this.tick(), 3000);
      }
      return;
    }
    this.stopPolling();
  }

  private async tick(): Promise<void> {
    try {
      const stillProcessing = await this.projectsService.advanceProcessing(this.projectId);
      await this.reloadProject();
      if (
        !stillProcessing &&
        !this.allImages().some((image) => image.status === 'processing' || image.status === 'pending')
      ) {
        this.stopPolling();
      }
    } catch {
      this.stopPolling();
    }
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private revokeSelection(): void {
    for (const item of this.selection()) {
      URL.revokeObjectURL(item.previewUrl);
    }
    this.selection.set([]);
  }
}

function isAcceptedFile(file: File): boolean {
  const type = file.type.toLowerCase();
  if ((ACCEPTED_MIME_TYPES as readonly string[]).includes(type)) {
    return true;
  }
  const name = file.name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((extension) => name.endsWith(extension));
}

function triggerDownload(url: string, filename: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function withSuffix(name: string, suffix: string): string {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) {
    return `${name}${suffix}`;
  }
  return `${name.slice(0, dot)}${suffix}${name.slice(dot)}`;
}

function uniqueFileName(name: string, index: number): string {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  return `${String(index + 1).padStart(2, '0')}-${base}${extension}`;
}

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function addImagesErrorKey(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  switch (message) {
    case 'project_images_duplicate':
      return 'app.projects.detail.addImages.toast.duplicate';
    case 'project_images_limit':
      return 'app.projects.detail.addImages.toast.limit';
    case 'project_images_forbidden':
      return 'app.projects.detail.addImages.toast.forbidden';
    case 'project_images_not_found':
      return 'app.projects.detail.addImages.toast.notFound';
    default:
      return 'app.projects.detail.addImages.toast.invalid';
  }
}

function folderErrorKey(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  switch (message) {
    case 'folder_name_required':
      return 'app.projects.detail.folders.validation.nameRequired';
    case 'folder_name_too_long':
      return 'app.projects.detail.folders.validation.nameMax';
    case 'folder_name_taken':
      return 'app.projects.detail.folders.toast.nameTaken';
    case 'folder_forbidden':
    case 'folder_unauthorized':
      return 'app.projects.detail.folders.toast.forbidden';
    case 'folder_not_found':
      return 'app.projects.detail.folders.toast.notFound';
    default:
      return 'app.projects.detail.folders.toast.saveError';
  }
}

function folderActionErrorKey(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : '';
  switch (message) {
    case 'folder_forbidden':
    case 'folder_unauthorized':
      return 'app.projects.detail.folders.toast.forbidden';
    case 'folder_not_found':
      return 'app.projects.detail.folders.toast.notFound';
    default:
      return fallback;
  }
}

function moveErrorKey(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  switch (message) {
    case 'folder_move_invalid':
      return 'app.projects.detail.folders.toast.folderMoveInvalid';
    case 'folder_forbidden':
    case 'folder_unauthorized':
      return 'app.projects.detail.folders.toast.forbidden';
    case 'image_not_found':
      return 'app.projects.detail.folders.toast.imageNotFound';
    case 'folder_not_found':
      return 'app.projects.detail.folders.toast.notFound';
    default:
      return 'app.projects.detail.folders.toast.moveError';
  }
}

function coverErrorKey(error: unknown, fallback: string): string {
  const message = error instanceof Error ? error.message : '';
  switch (message) {
    case 'cover_image_invalid':
      return 'app.projects.detail.folders.toast.coverImageInvalid';
    case 'project_forbidden':
    case 'project_unauthorized':
      return 'app.projects.detail.folders.toast.forbidden';
    case 'image_not_found':
      return 'app.projects.detail.folders.toast.imageNotFound';
    case 'project_not_found':
      return 'app.projects.detail.folders.toast.projectNotFound';
    default:
      return fallback;
  }
}
