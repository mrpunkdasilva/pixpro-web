import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import {
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ContainerComponent,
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

import type { CompletedResult, ProcessingResult, ResultArtifact, ResultStageTiming } from '../data';
import { ResultApiError, ResultsService } from '../data';

@Component({
  selector: 'app-result',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
    TranslatePipe,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ContainerComponent,
    HeadingComponent,
    InlineComponent,
    LinkComponent,
    MainComponent,
    ProgressComponent,
    SkeletonComponent,
    StackComponent,
    TextComponent,
  ],
  templateUrl: './result.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResultComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly results = inject(ResultsService);

  readonly imageId = this.route.snapshot.paramMap.get('id') ?? '';
  readonly loading = signal(true);
  readonly error = signal<'notFound' | 'loadError' | 'sessionExpired' | null>(null);
  readonly result = signal<CompletedResult | ProcessingResult | null>(null);
  readonly processing = signal<ProcessingResult | null>(null);
  readonly completed = signal<CompletedResult | null>(null);
  readonly zoom = signal(100);

  readonly zoomScale = computed(() => this.zoom() / 100);
  readonly canZoomOut = computed(() => this.zoom() > 50);
  readonly canZoomIn = computed(() => this.zoom() < 200);
  readonly parameters = computed(() => Object.entries(this.result()?.parameters ?? {}));
  readonly stageTimings = computed(() => this.result()?.stageTimings ?? []);
  readonly modelName = computed(() => {
    const config = this.result()?.effectiveAiConfig;
    return config?.['name'] ?? config?.['modelId'] ?? this.result()?.modelId ?? null;
  });

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const loaded = await this.results.get(this.imageId);
      this.result.set(loaded.result);
      this.completed.set(loaded.state === 'ready' ? (loaded.result as CompletedResult) : null);
      this.processing.set(loaded.state === 'processing' ? (loaded.result as ProcessingResult) : null);
    } catch (error) {
      this.result.set(null);
      this.completed.set(null);
      this.processing.set(null);
      const status = error instanceof ResultApiError ? error.status : undefined;
      this.error.set(status === 404 ? 'notFound' : status === 401 ? 'sessionExpired' : 'loadError');
    } finally {
      this.loading.set(false);
    }
  }

  retry(): void {
    void this.load();
  }

  openImage(): void {
    void this.router.navigateByUrl(`/images/${this.imageId}`);
  }

  setZoom(value: string | number): void {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return;
    this.zoom.set(Math.min(200, Math.max(50, Math.round(parsed))));
  }

  zoomBy(delta: number): void {
    this.setZoom(this.zoom() + delta);
  }

  onZoomInput(event: Event): void {
    this.setZoom((event.target as HTMLInputElement).value);
  }

  statusVariant(): BadgeVariant {
    return this.completed() ? 'success' : 'info';
  }

  stageKey(stage: string | null): string {
    return stage ? `app.processing.stage.${stage}` : 'app.results.status.processing';
  }

  timingStageKey(timing: ResultStageTiming): string {
    return typeof timing.stage === 'string' ? `app.processing.stage.${timing.stage}` : 'app.results.timings.unknown';
  }

  parameterLabel(name: string): string {
    return `app.processing.parameters.labels.${name}`;
  }

  formatParameter(value: string | number | boolean): string {
    if (typeof value === 'boolean') return value ? 'true' : 'false';
    return String(value);
  }

  download(artifact: ResultArtifact | undefined, suffix: string): void {
    if (!artifact?.downloadUrl) return;
    const link = document.createElement('a');
    link.href = artifact.downloadUrl;
    link.download = artifact.key ? basename(artifact.key) : `${this.imageId}-${suffix}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
}

function basename(key: string): string {
  return key.split('/').filter(Boolean).at(-1) ?? key;
}
