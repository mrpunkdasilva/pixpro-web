import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { DatePipe, NgClass } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';

import { NotificationsStore } from '@core/notifications/notifications.store';
import type { AiModel, AiParameterSchema } from '@features/images/data';
import { ImagesService } from '@features/images/data';
import { ToastService } from '@features/shared/notifications';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ContainerComponent,
  DialogComponent,
  HeadingComponent,
  InlineComponent,
  LinkComponent,
  MainComponent,
  ProgressComponent,
  SkeletonComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';
import type { BadgeVariant } from '@shared/ui';

import type { AiConfigSource, EffectiveAiConfig, EffectType } from '@features/projects/data';
import type { JobStage, JobStatus, ProcessingJob } from '../../data';
import { ProcessingService } from '../../data';

type StageState = 'done' | 'active' | 'pending';

@Component({
  selector: 'app-job-detail',
  standalone: true,
  imports: [
    TranslatePipe,
    DatePipe,
    NgClass,
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ContainerComponent,
    DialogComponent,
    HeadingComponent,
    InlineComponent,
    LinkComponent,
    MainComponent,
    ProgressComponent,
    SkeletonComponent,
    StackComponent,
    TextComponent,
  ],
  templateUrl: './job-detail.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly processingService = inject(ProcessingService);
  private readonly imagesService = inject(ImagesService);
  private readonly translate = inject(TranslateService);
  private readonly toast = inject(ToastService);
  private readonly notifications = inject(NotificationsStore);
  private lastNotificationTick = 0;

  readonly jobId = this.route.snapshot.paramMap.get('jobId') ?? '';
  readonly stages: JobStage[] = ['queued', 'preprocessing', 'inference', 'postprocessing', 'completed'];
  private processingJustStarted = this.hasProcessingJustStarted();

  readonly job = signal<ProcessingJob | null>(null);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly preparing = signal(false);
  readonly busy = signal(false);
  readonly deleteTarget = signal<ProcessingJob | null>(null);
  readonly deleting = signal(false);
  readonly models = signal<AiModel[]>([]);
  readonly canCancel = computed(() => {
    const status = this.job()?.status;
    return status === 'queued' || status === 'processing';
  });
  readonly canRetry = computed(() => {
    const status = this.job()?.status;
    return status === 'failed' || status === 'cancelled';
  });

  constructor() {
    void this.load();
    effect(() => {
      const tick = this.notifications.refreshTicks()[this.jobId] ?? 0;
      if (tick > this.lastNotificationTick) {
        this.lastNotificationTick = tick;
        void this.load();
      }
    });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    this.preparing.set(false);
    try {
      const [job] = await Promise.all([
        this.processingService.get(this.jobId),
        this.imagesService
          .listAiModels()
          .then((models) => this.models.set(models))
          .catch(() => undefined),
      ]);
      this.job.set(job);
      this.processingJustStarted = false;
    } catch (error) {
      if (this.processingJustStarted && isJobNotFoundError(error)) {
        this.preparing.set(true);
      } else {
        this.error.set(true);
      }
    } finally {
      this.loading.set(false);
    }
  }

  retryLoad(): void {
    void this.load();
  }

  async cancel(): Promise<void> {
    const job = this.job();
    if (!job || this.busy()) {
      return;
    }
    this.busy.set(true);
    try {
      this.job.set(await this.processingService.cancel(job.id));
      this.toast.success('app.processing.toast.cancelled');
    } catch {
      this.toast.danger('app.processing.toast.cancelError');
    } finally {
      this.busy.set(false);
    }
  }

  async retryJob(): Promise<void> {
    const job = this.job();
    if (!job || this.busy()) {
      return;
    }
    this.busy.set(true);
    try {
      this.job.set(await this.processingService.retry(job.id));
      this.toast.success('app.processing.toast.retried');
    } catch {
      this.toast.danger('app.processing.toast.retryError');
    } finally {
      this.busy.set(false);
    }
  }

  async advance(): Promise<void> {
    const job = this.job();
    if (!job || this.busy()) {
      return;
    }
    this.busy.set(true);
    try {
      this.job.set(await this.processingService.advance(job.id));
      await this.load();
    } catch {
      this.toast.danger('app.processing.toast.advanceError');
    } finally {
      this.busy.set(false);
    }
  }

  askDelete(): void {
    this.deleteTarget.set(this.job());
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
      await this.processingService.remove(target.id);
      this.toast.success('app.processing.toast.deleted');
      this.deleteTarget.set(null);
      await this.router.navigateByUrl('/processing');
    } catch {
      this.toast.danger('app.processing.toast.deleteError');
    } finally {
      this.deleting.set(false);
    }
  }

  stageState(stage: JobStage): StageState {
    const job = this.job();
    if (!job) {
      return 'pending';
    }
    const current = this.stages.indexOf(job.stage);
    const index = this.stages.indexOf(stage);
    if (job.stage === 'failed') {
      return stage === 'queued' || stage === 'preprocessing' || stage === 'inference' ? 'done' : 'pending';
    }
    if (index < current) {
      return 'done';
    }
    if (index === current) {
      return job.status === 'completed' ? 'done' : 'active';
    }
    return 'pending';
  }

  statusVariant(status: JobStatus): BadgeVariant {
    switch (status) {
      case 'completed':
        return 'success';
      case 'failed':
        return 'danger';
      case 'processing':
        return 'info';
      case 'cancelled':
        return 'neutral';
      default:
        return 'warning';
    }
  }

  statusKey(status: JobStatus): string {
    return `app.processing.status.${status}`;
  }

  stageKey(stage: JobStage): string {
    return `app.processing.stage.${stage}`;
  }

  effectKey(effect: EffectType): string {
    return `app.projects.detail.effects.${effect}`;
  }

  effectiveModel(job: ProcessingJob): string {
    const effective = job.effectiveAiConfig;
    return effective?.name ?? effective?.modelId ?? job.modelId ?? '';
  }

  effectiveParameters(effective: EffectiveAiConfig): Array<{
    name: string;
    value: string | number | boolean;
    schema: AiParameterSchema | null;
  }> {
    const model = this.models().find((candidate) => candidate.id === effective.modelId);
    return Object.entries(effective.parameters).map(([name, value]) => ({
      name,
      value,
      schema: model?.parameters[name] ?? null,
    }));
  }

  jobParameters(job: ProcessingJob): Array<{
    name: string;
    value: string | number | boolean;
    schema: AiParameterSchema | null;
  }> {
    const effective = job.effectiveAiConfig;
    const modelId = effective?.modelId ?? job.modelId;
    const model = this.models().find((candidate) => candidate.id === modelId);
    const parameters = effective?.parameters ?? job.parameters;
    return Object.entries(parameters).map(([name, value]) => ({
      name,
      value,
      schema: model?.parameters[name] ?? null,
    }));
  }

  parameterSource(effective: EffectiveAiConfig, name: string): AiConfigSource {
    return effective.sources.parameters[name] ?? 'catalogue';
  }

  sourceKey(source: AiConfigSource): string {
    return `app.processing.detail.aiConfig.sources.${source}`;
  }

  parameterLabel(name: string, schema: AiParameterSchema | null): string {
    const key = `app.processing.parameters.labels.${name}`;
    const translated = this.translate.instant(key);
    if (translated !== key) return translated;
    const legacy = this.translate.instant('app.processing.parameters.legacy');
    return schema?.description ?? `${legacy}: ${name}`;
  }

  parameterRange(schema: AiParameterSchema | null): string {
    if (!schema || (schema.min === undefined && schema.max === undefined)) return '';
    return `${schema.min ?? '−∞'} – ${schema.max ?? '∞'}`;
  }

  private hasProcessingJustStarted(): boolean {
    const navigationState = this.router.getCurrentNavigation()?.extras.state as Record<string, unknown> | undefined;
    const historyState = typeof history !== 'undefined' ? (history.state as Record<string, unknown> | null) : null;
    return navigationState?.['processingJustStarted'] === true || historyState?.['processingJustStarted'] === true;
  }
}

function isJobNotFoundError(error: unknown): boolean {
  if (error instanceof Error && error.message === 'job_not_found') return true;
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 404;
}
