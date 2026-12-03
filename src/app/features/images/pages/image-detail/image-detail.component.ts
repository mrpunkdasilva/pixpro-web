import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe, KeyValuePipe, NgClass } from '@angular/common';
import { FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { EFFECTS, ProjectsService } from '@features/projects/data';
import type { EffectType, Project } from '@features/projects/data';
import { ToastService } from '@features/shared/notifications';
import {
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ContainerComponent,
  DialogComponent,
  HeadingComponent,
  InlineComponent,
  InputComponent,
  LinkComponent,
  MainComponent,
  OptimizedImageDirective,
  SelectComponent,
  SkeletonComponent,
  StackComponent,
  SwitchComponent,
  TextComponent,
} from '@shared/ui';
import type { BadgeVariant } from '@shared/ui';

import type { ImageAsset, ImageStatus } from '../../data';
import { ImageApiError, ImagesService, sanitizeRequestId } from '../../data';
import { ImageArtifactPreviewDirective } from '../../data/image-artifact-preview.directive';
import { AutomaticAiModelComponent } from '../../automatic-ai-model.component';
import type { AiModel, AiParameterSchema } from '../../data';
import { mapProcessingApiFieldErrors, validateModelParameters } from '@features/processing/data';
import type { ProcessingFieldErrors } from '@features/processing/data';
import type { ModelParameterSchema } from '@features/processing/data';

type PreviewTab = 'original' | 'processed' | 'detections';
type ParameterControl = FormControl<string | boolean>;
type ParameterEntry = { name: string; schema: AiParameterSchema & { key: string } };

@Component({
  selector: 'app-image-detail',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    DatePipe,
    DecimalPipe,
    KeyValuePipe,
    NgClass,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ContainerComponent,
    DialogComponent,
    HeadingComponent,
    InlineComponent,
    InputComponent,
    LinkComponent,
    MainComponent,
    OptimizedImageDirective,
    ImageArtifactPreviewDirective,
    AutomaticAiModelComponent,
    SelectComponent,
    SkeletonComponent,
    StackComponent,
    SwitchComponent,
    TextComponent,
  ],
  templateUrl: './image-detail.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImageDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly imagesService = inject(ImagesService);
  private readonly projectsService = inject(ProjectsService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly translate = inject(TranslateService);

  readonly imageId = this.route.snapshot.paramMap.get('id') ?? '';
  readonly effects = EFFECTS;
  readonly projects = signal<Project[]>([]);
  readonly tabs: PreviewTab[] = ['original', 'processed', 'detections'];

  readonly image = signal<ImageAsset | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly loadErrorKey = signal('notFound');
  readonly projectsUnavailable = signal(false);
  readonly projectName = computed(
    () => this.projects().find((project) => project.id === this.image()?.projectId)?.name,
  );
  readonly tab = signal<PreviewTab>('processed');
  readonly editOpen = signal(false);
  readonly saving = signal(false);
  readonly reprocessing = signal(false);
  readonly deleteTarget = signal<ImageAsset | null>(null);
  readonly deleting = signal(false);
  readonly downloading = signal(false);
  readonly models = signal<AiModel[]>([]);
  readonly modelLoading = signal(true);
  readonly serverFieldErrors = signal<ProcessingFieldErrors>({});
  readonly formRevision = signal(0);
  readonly selectedModelId = signal('');
  readonly hasResult = computed(() => {
    const image = this.image();
    const status = image?.processingStatus ?? image?.status;
    return status === 'completed' && Boolean(image?.resultKey ?? image?.processedUrl);
  });

  readonly previewKind = computed(() => {
    const image = this.image();
    if (this.tab() === 'original') return 'original';
    if (this.tab() === 'processed' && image?.previewUrl) return 'preview';
    return image?.processedUrl ? 'processed' : 'original';
  });

  readonly previewUrl = computed(() => {
    const image = this.image();
    if (!image) {
      return '';
    }
    switch (this.tab()) {
      case 'original':
        return image.originalUrl;
      case 'detections':
        return image.processedUrl ?? image.originalUrl;
      default:
        return image.previewUrl ?? image.processedUrl ?? image.originalUrl;
    }
  });

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    projectId: [''],
    effect: ['enhance' as EffectType],
  });
  readonly selectedEffect = toSignal(this.form.controls.effect.valueChanges, {
    initialValue: this.form.controls.effect.value,
  });
  readonly modelControl = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  readonly parametersForm = new FormGroup<Record<string, ParameterControl>>({});
  readonly selectedModel = computed(() => this.models().find((model) => model.id === this.selectedModelId()) ?? null);
  readonly compatibleModels = computed(() => {
    const operation = processingOperation(this.image()?.effect ?? 'enhance');
    return this.models().filter((model) => model.operation === operation);
  });
  readonly parameterEntries = computed<ParameterEntry[]>(() =>
    Object.entries(this.selectedModel()?.parameters ?? {}).map(([name, schema]) => ({
      name,
      schema: { ...schema, key: name },
    })),
  );

  constructor() {
    this.modelControl.valueChanges.pipe(takeUntilDestroyed()).subscribe((modelId) => {
      this.selectedModelId.set(modelId);
      this.rebuildParameterControls();
      this.serverFieldErrors.set({});
      void modelId;
    });
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    try {
      const [image] = await Promise.all([this.imagesService.get(this.imageId), this.loadProjects(), this.loadModels()]);
      this.image.set(image);
      this.form.reset({
        name: image.name,
        projectId: image.projectId ?? '',
        effect: image.effect,
      });
      this.selectDefaultModel();
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      const status = imageErrorStatus(error);
      this.loadErrorKey.set(
        status === 404 || code === 'image_not_found'
          ? 'notFound'
          : code === 'image_forbidden'
            ? 'forbidden'
            : status === 401 || code === 'image_unauthorized'
              ? 'sessionExpired'
              : 'loadError',
      );
      this.image.set(null);
      this.error.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  private async loadProjects(): Promise<void> {
    try {
      const { items } = await this.projectsService.list({ pageSize: 100 });
      this.projects.set(items);
      this.projectsUnavailable.set(false);
    } catch {
      this.projectsUnavailable.set(true);
    }
  }

  private async loadModels(): Promise<void> {
    this.modelLoading.set(true);
    try {
      this.models.set(await this.imagesService.listAiModels());
    } catch {
      this.models.set([]);
    } finally {
      this.modelLoading.set(false);
    }
  }

  retry(): void {
    void this.load();
  }

  openResult(): void {
    void this.router.navigateByUrl(`/images/${this.imageId}/result`);
  }

  setTab(tab: PreviewTab): void {
    this.tab.set(tab);
  }

  openEdit(): void {
    const image = this.image();
    if (!image) {
      return;
    }
    this.form.reset({
      name: image.name,
      projectId: image.projectId ?? '',
      effect: image.effect,
    });
    this.editOpen.set(true);
  }

  closeEdit(): void {
    if (this.saving()) {
      return;
    }
    this.editOpen.set(false);
  }

  fieldError(): string {
    const control = this.form.controls.name;
    if (!control.touched || !control.errors) {
      return '';
    }
    return control.errors['required'] ? 'app.images.form.nameRequired' : 'app.images.form.nameMax';
  }

  async save(): Promise<void> {
    const current = this.image();
    if (!current || this.form.invalid || this.saving() || this.reprocessing()) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    try {
      const updated = await this.imagesService.update(current.id, {
        name: value.name,
        projectId: value.projectId || null,
        effect: value.effect,
      });
      this.image.set(updated);
      this.toast.success('app.images.toast.updated');
      this.editOpen.set(false);
    } catch {
      this.toast.danger('app.images.toast.saveError');
    } finally {
      this.saving.set(false);
    }
  }

  async reprocess(): Promise<void> {
    const current = this.image();
    if (!current || this.reprocessing() || this.saving()) {
      return;
    }
    const model = this.selectedModel();
    if (this.parametersForm.invalid || !this.modelControl.value || !model) {
      this.parametersForm.markAllAsTouched();
      this.modelControl.markAsTouched();
      return;
    }
    const parameters = this.parameterValues(model);
    const localErrors = validateModelParameters(model, parameters);
    if (Object.keys(localErrors).length > 0) {
      this.parametersForm.markAllAsTouched();
      return;
    }
    let jobId: string | null = null;
    this.reprocessing.set(true);
    this.serverFieldErrors.set({});
    try {
      const job = await this.imagesService.startProcessing(current.id, {
        effect: current.effect,
        modelId: model.id,
        parameters,
      });
      jobId = job.id;
      if (job.duplicate) {
        this.toast.info('app.images.toast.alreadyQueued');
      } else {
        this.toast.success('app.images.toast.processingStarted');
      }
    } catch (error) {
      this.serverFieldErrors.set(mapProcessingApiFieldErrors(error));
      this.notifyStartError(error);
    } finally {
      this.reprocessing.set(false);
    }
    if (jobId) {
      await this.router.navigateByUrl(`/processing/${jobId}`, {
        state: { processingJustStarted: true },
      });
    }
  }

  askDelete(): void {
    this.deleteTarget.set(this.image());
  }

  cancelDelete(): void {
    if (this.deleting()) {
      return;
    }
    this.deleteTarget.set(null);
  }

  async confirmDelete(): Promise<void> {
    const target = this.deleteTarget();
    if (!target) {
      return;
    }
    this.deleting.set(true);
    try {
      await this.imagesService.remove(target.id);
      this.toast.success('app.images.toast.deleted');
      this.deleteTarget.set(null);
      await this.router.navigateByUrl('/images');
    } catch (error) {
      const errorCode = error instanceof Error ? error.message : '';
      const messageKey =
        errorCode === 'image_not_found'
          ? 'app.images.toast.imageNotFound'
          : errorCode === 'image_delete_forbidden'
            ? 'app.images.toast.deleteForbidden'
            : 'app.images.toast.deleteError';
      this.toast.danger(messageKey);
    } finally {
      this.deleting.set(false);
    }
  }

  async download(kind: 'original' | 'processed'): Promise<void> {
    const image = this.image();
    if (!image || this.downloading()) {
      return;
    }
    const url = kind === 'processed' ? image.processedUrl : image.originalUrl;
    if (!url) {
      return;
    }
    const name = kind === 'processed' ? withSuffix(image.name, '-processada') : image.name;
    if (!url.startsWith('file:')) {
      triggerDownload(url, name);
      return;
    }
    this.downloading.set(true);
    try {
      const blob = await firstValueFrom(this.imagesService.artifact(image.id, kind));
      const objectUrl = URL.createObjectURL(blob);
      triggerDownload(objectUrl, kind === 'processed' ? name.replace(/\.[^.]+$/, '') + '.webp' : name);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      this.toast.danger('app.images.toast.downloadError');
    } finally {
      this.downloading.set(false);
    }
  }

  statusVariant(status: ImageStatus): BadgeVariant {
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

  statusKey(status: ImageStatus): string {
    return `app.images.status.${status}`;
  }

  effectKey(effect: EffectType): string {
    return `app.projects.detail.effects.${effect}`;
  }

  sizeMb(size: number): number {
    return size / (1024 * 1024);
  }

  parameterControl(name: string): ParameterControl | null {
    return this.parametersForm.controls[name] ?? null;
  }

  parameterLabel(schema: ModelParameterSchema): string {
    const key = `app.processing.parameters.labels.${schema.key}`;
    const translated = this.translate.instant(key);
    return translated === key ? schema.description : translated;
  }

  parameterRange(schema: ModelParameterSchema): string {
    if (schema.min === undefined && schema.max === undefined) return '';
    return `${schema.min ?? '−∞'} – ${schema.max ?? '∞'}`;
  }

  parameterError(name: string): string {
    const serverError = this.serverFieldErrors()[`parameters.${name}`];
    if (serverError) return serverError;
    const control = this.parameterControl(name);
    if (!control?.touched) return '';
    const model = this.selectedModel();
    if (model) {
      const localError = validateModelParameters(model, this.parameterValues(model))[name];
      if (localError) return localError;
    }
    if (!control.errors) return '';
    if (control.errors['min']) return 'app.processing.parameters.errors.min';
    if (control.errors['max']) return 'app.processing.parameters.errors.max';
    if (control.errors['required']) return 'app.processing.parameters.errors.required';
    return 'app.processing.parameters.errors.number';
  }

  modelError(): string {
    if (this.serverFieldErrors()['modelId']) return this.serverFieldErrors()['modelId'];
    return this.modelControl.touched && this.modelControl.hasError('required')
      ? 'app.processing.parameters.errors.model'
      : '';
  }

  private notifyStartError(error: unknown): void {
    const code = error instanceof Error ? error.message : '';
    const status = imageErrorStatus(error);
    let key: string;
    let variant: 'danger' | 'info';
    if (status === 400 || code === 'image_bad_request') {
      key = 'app.images.toast.startValidationError';
      variant = 'danger';
    } else if (status === 401 || code === 'image_unauthorized') {
      key = 'app.images.toast.sessionExpired';
      variant = 'danger';
    } else if (status === 409 || code === 'image_conflict') {
      key = 'app.images.toast.startConflict';
      variant = 'info';
    } else if (status === 404 || code === 'image_not_found') {
      key = 'app.images.toast.imageNotFound';
      variant = 'danger';
    } else {
      key = 'app.images.toast.startError';
      variant = 'danger';
    }
    const requestId = imageRequestId(error);
    if (requestId) {
      this.toast[variant](`${key}WithRequestId`, { requestId });
    } else {
      this.toast[variant](key);
    }
  }

  private selectDefaultModel(): void {
    const selected = this.compatibleModels()[0];
    this.modelControl.setValue(selected?.id ?? '', { emitEvent: false });
    this.selectedModelId.set(selected?.id ?? '');
    this.rebuildParameterControls();
  }

  private rebuildParameterControls(): void {
    for (const key of Object.keys(this.parametersForm.controls)) {
      delete this.parametersForm.controls[key];
    }
    this.parametersForm.updateValueAndValidity({ emitEvent: false });
    const model = this.models().find((candidate) => candidate.id === this.selectedModelId());
    for (const [key, schema] of Object.entries(model?.parameters ?? {})) {
      const validators = [];
      if (schema.type === 'number') {
        validators.push(Validators.required);
        if (schema.min !== undefined) validators.push(Validators.min(schema.min));
        if (schema.max !== undefined) validators.push(Validators.max(schema.max));
      }
      const value = schema.type === 'boolean' ? Boolean(schema.default) : String(schema.default);
      this.parametersForm.addControl(
        key,
        new FormControl<string | boolean>(value, {
          nonNullable: true,
          validators,
        }),
      );
    }
    this.formRevision.update((revision) => revision + 1);
  }

  private parameterValues(model: AiModel): Record<string, string | number | boolean> {
    this.formRevision();
    const values: Record<string, string | number | boolean> = {};
    for (const [key, schema] of Object.entries(model.parameters)) {
      const value = this.parameterControl(key)?.value;
      if (schema.type === 'boolean') {
        values[key] = value === true || value === 'true';
      } else if (schema.type === 'number') {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) values[key] = parsed;
      } else {
        values[key] = String(value);
      }
    }
    return values;
  }
}

function imageErrorStatus(error: unknown): number | undefined {
  if (error instanceof ImageApiError) return error.status;
  return typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number'
    ? error.status
    : undefined;
}

function imageRequestId(error: unknown): string | undefined {
  if (error instanceof ImageApiError) return sanitizeRequestId(error.requestId);
  return typeof error === 'object' && error !== null && 'requestId' in error
    ? sanitizeRequestId(error.requestId)
    : undefined;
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

function processingOperation(effect: EffectType): AiModel['operation'] {
  if (effect === 'remove-background' || effect === 'upscale') return effect;
  return 'detect-objects';
}
