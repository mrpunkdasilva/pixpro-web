import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { DecimalPipe, NgClass } from '@angular/common';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import {
  ACCEPTED_EXTENSIONS,
  ACCEPTED_MIME_TYPES,
  EFFECTS,
  MAX_FILES_PER_BATCH,
  MAX_FILE_SIZE_BYTES,
  ProjectsService,
} from '@features/projects/data';
import type { EffectType, Project } from '@features/projects/data';
import { ToastService } from '@features/shared/notifications';
import {
  ButtonComponent,
  CardComponent,
  ContainerComponent,
  HeadingComponent,
  InlineComponent,
  LinkComponent,
  MainComponent,
  ProgressComponent,
  SelectComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';

import { aiOperationForEffect, ImagesService } from '../../data';
import type { AiModel, ImageUploadProgress } from '../../data';

interface SelectedFile {
  file: File;
  previewUrl: string;
}

@Component({
  selector: 'app-image-upload',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    DecimalPipe,
    NgClass,
    ButtonComponent,
    CardComponent,
    ContainerComponent,
    HeadingComponent,
    InlineComponent,
    LinkComponent,
    MainComponent,
    ProgressComponent,
    SelectComponent,
    StackComponent,
    TextComponent,
  ],
  templateUrl: './image-upload.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImageUploadComponent {
  private readonly imagesService = inject(ImagesService);
  private readonly projectsService = inject(ProjectsService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly effects = EFFECTS;
  readonly projects = signal<Project[]>([]);
  readonly projectLoadFailed = signal(false);
  readonly projectControl = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  readonly effectControl = new FormControl<EffectType>('enhance', { nonNullable: true });
  readonly modelControl = new FormControl('', { nonNullable: true });
  readonly models = signal<AiModel[]>([]);
  readonly modelsLoading = signal(true);
  readonly modelsError = signal(false);
  private readonly selectedEffect = toSignal(this.effectControl.valueChanges, {
    initialValue: this.effectControl.value,
  });
  readonly operation = computed(() => aiOperationForEffect(this.selectedEffect()));
  readonly compatibleModels = computed(() => this.models().filter((model) => model.operation === this.operation()));

  readonly selection = signal<SelectedFile[]>([]);
  readonly dragActive = signal(false);
  readonly uploading = signal(false);
  readonly progress = signal<ImageUploadProgress | null>(null);
  readonly fileProgress = signal<Partial<Record<number, number>>>({});

  constructor() {
    this.effectControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.modelControl.reset());
    void this.loadProjects();
    void this.loadModels();
  }

  async loadModels(): Promise<void> {
    this.modelsLoading.set(true);
    this.modelsError.set(false);
    try {
      const models = await this.imagesService.listAiModels();
      this.models.set(models);
      if (!this.compatibleModels().some((model) => model.id === this.modelControl.value)) {
        this.modelControl.reset();
      }
    } catch {
      this.modelsError.set(true);
      this.modelControl.reset();
    } finally {
      this.modelsLoading.set(false);
    }
  }

  async loadProjects(): Promise<void> {
    this.projectLoadFailed.set(false);
    try {
      const { items } = await this.projectsService.list({ pageSize: 100 });
      this.projects.set(items);
    } catch {
      this.projectLoadFailed.set(true);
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
    if (files.length === 0 || this.uploading() || this.projectControl.invalid) {
      this.projectControl.markAsTouched();
      return;
    }
    this.uploading.set(true);
    this.progress.set(null);
    this.fileProgress.set({});
    try {
      await this.imagesService.create(
        files,
        {
          projectId: this.projectControl.value,
          effect: this.effectControl.value,
          ...(this.modelControl.value && { modelId: this.modelControl.value }),
        },
        (progress) => {
          this.progress.set(progress);
          this.fileProgress.update((map) => ({ ...map, [progress.fileIndex]: progress.fileProgress }));
        },
      );
      this.revokeSelection();
      this.toast.success('app.images.toast.uploaded');
      await this.router.navigateByUrl('/images');
    } catch {
      this.toast.danger('app.images.toast.uploadError');
    } finally {
      this.uploading.set(false);
      this.progress.set(null);
      this.fileProgress.set({});
    }
  }

  trackFile(_: number, item: SelectedFile): string {
    return item.previewUrl;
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
