import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs/operators';

import {
  AlertComponent,
  ButtonComponent,
  CardComponent,
  ContainerComponent,
  HeadingComponent,
  InlineComponent,
  LinkComponent,
  MainComponent,
  SelectComponent,
  SkeletonComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';

import type { AdminMetrics, AdminMetricsError, AdminMetricsPeriodDays } from '../../data';
import { AdminMetricsService } from '../../data';

@Component({
  selector: 'app-admin-metrics',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
    ReactiveFormsModule,
    TranslatePipe,
    AlertComponent,
    ButtonComponent,
    CardComponent,
    ContainerComponent,
    HeadingComponent,
    InlineComponent,
    LinkComponent,
    MainComponent,
    SelectComponent,
    SkeletonComponent,
    StackComponent,
    TextComponent,
  ],
  templateUrl: './admin-metrics.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminMetricsComponent {
  private readonly metricsService = inject(AdminMetricsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly periods: AdminMetricsPeriodDays[] = [7, 30, 90];
  readonly periodControl = new FormControl('30', { nonNullable: true });
  readonly period = signal<AdminMetricsPeriodDays>(30);
  readonly metrics = signal<AdminMetrics | null>(null);
  readonly loading = signal(true);
  readonly error = signal<AdminMetricsError | null>(null);
  readonly empty = signal(false);

  private requestId = 0;

  constructor() {
    this.periodControl.valueChanges
      .pipe(
        map((value) => this.toPeriodDays(value)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((days) => void this.load(days));

    void this.load(30);
  }

  async load(days: AdminMetricsPeriodDays = this.period()): Promise<void> {
    const requestId = ++this.requestId;
    this.period.set(days);
    this.loading.set(true);
    this.error.set(null);
    this.empty.set(false);

    try {
      const metrics = await this.metricsService.metrics(days);
      if (requestId !== this.requestId) return;
      this.metrics.set(metrics);
      this.empty.set(this.isEmpty(metrics));
    } catch (error) {
      if (requestId !== this.requestId) return;
      this.metrics.set(null);
      this.error.set(this.toMetricsError(error));
    } finally {
      if (requestId === this.requestId) this.loading.set(false);
    }
  }

  retry(): void {
    void this.load(this.period());
  }

  toPeriodDays(value: string): AdminMetricsPeriodDays {
    const days = Number(value);
    return days === 7 || days === 30 || days === 90 ? days : 30;
  }

  periodOptionKey(days: AdminMetricsPeriodDays): string {
    return `app.admin.metrics.period.options.${days}`;
  }

  storageGb(bytes: number): number {
    return bytes / (1024 * 1024 * 1024);
  }

  errorMessageKey(): string {
    return `app.admin.metrics.error.${this.error() ?? 'message'}`;
  }

  private isEmpty(metrics: AdminMetrics): boolean {
    return (
      metrics.totalUsers === 0 &&
      metrics.activeUsers === 0 &&
      metrics.projects === 0 &&
      metrics.images === 0 &&
      metrics.storageBytes === 0 &&
      metrics.jobsToday === 0 &&
      metrics.failureRate === 0 &&
      metrics.averageProcessingTimeSeconds === 0
    );
  }

  private toMetricsError(error: unknown): AdminMetricsError {
    if (
      error instanceof Error &&
      (error.message === 'admin_metrics_access_denied' || error.message === 'admin_metrics_unavailable')
    ) {
      return error.message;
    }
    return 'admin_metrics_unavailable';
  }
}
