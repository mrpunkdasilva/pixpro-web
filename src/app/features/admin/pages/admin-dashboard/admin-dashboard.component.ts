import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs/operators';

import {
  AlertComponent,
  BadgeComponent,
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
import type { BadgeVariant } from '@shared/ui';

import {
  ADMIN_DASHBOARD_RATE_KEYS,
  AdminDashboardService,
  type AdminDashboardComparison,
  type AdminDashboardDeltaDirection,
  type AdminDashboardError,
  type AdminDashboardMetricKey,
  type AdminDashboardMetrics,
  type AdminPeriodDays,
} from '../../data';

const BYTES_PER_GIGABYTE = 1024 * 1024 * 1024;

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    DecimalPipe,
    AlertComponent,
    BadgeComponent,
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
  templateUrl: './admin-dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminDashboardComponent {
  private readonly dashboardService = inject(AdminDashboardService);
  private readonly destroyRef = inject(DestroyRef);

  readonly periods: AdminPeriodDays[] = [7, 30, 90];
  readonly periodControl = new FormControl('30', { nonNullable: true });
  readonly period = signal<AdminPeriodDays>(30);
  readonly metrics = signal<AdminDashboardMetrics | null>(null);
  readonly loading = signal(true);
  readonly error = signal<AdminDashboardError | null>(null);
  readonly empty = signal(false);
  readonly cards = computed(() => this.metrics()?.cards ?? []);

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

  async load(days: AdminPeriodDays = this.period()): Promise<void> {
    const requestId = ++this.requestId;
    this.period.set(days);
    this.loading.set(true);
    this.error.set(null);
    this.empty.set(false);

    try {
      const metrics = await this.dashboardService.dashboard(days);
      if (requestId !== this.requestId) return;
      this.metrics.set(metrics);
      this.empty.set(metrics === null);
    } catch (error) {
      if (requestId !== this.requestId) return;
      this.metrics.set(null);
      this.error.set(this.toDashboardError(error));
    } finally {
      if (requestId === this.requestId) this.loading.set(false);
    }
  }

  retry(): void {
    void this.load(this.period());
  }

  toPeriodDays(value: string): AdminPeriodDays {
    const days = Number(value);
    return days === 7 || days === 30 || days === 90 ? days : 30;
  }

  cardLabelKey(key: AdminDashboardMetricKey): string {
    return `app.admin.dashboard.cards.${key}.label`;
  }

  unitKey(key: AdminDashboardMetricKey): string {
    return key === 'storageBytes' ? 'app.admin.dashboard.units.gigabytes' : 'app.admin.dashboard.units.percent';
  }

  hasUnit(key: AdminDashboardMetricKey): boolean {
    return key === 'storageBytes' || ADMIN_DASHBOARD_RATE_KEYS.has(key);
  }

  periodOptionKey(days: AdminPeriodDays): string {
    return `app.admin.dashboard.period.options.${days}`;
  }

  numberFormat(key: AdminDashboardMetricKey): string {
    return ADMIN_DASHBOARD_RATE_KEYS.has(key) || key === 'storageBytes' ? '1.0-1' : '1.0-0';
  }

  displayNumber(card: AdminDashboardComparison, value: number): number {
    return card.key === 'storageBytes' ? value / BYTES_PER_GIGABYTE : value;
  }

  badgeVariant(direction: AdminDashboardDeltaDirection): BadgeVariant {
    if (direction === 'up') return 'info';
    if (direction === 'down') return 'warning';
    return 'neutral';
  }

  comparisonLabelKey(direction: AdminDashboardDeltaDirection): string {
    return `app.admin.dashboard.comparison.${direction}`;
  }

  comparisonTextKey(card: AdminDashboardComparison): string {
    return card.deltaPercent === null
      ? 'app.admin.dashboard.comparison.noBaseline'
      : `app.admin.dashboard.comparison.${card.direction}Detail`;
  }

  absoluteDeltaPercent(card: AdminDashboardComparison): number {
    return Math.abs(card.deltaPercent ?? 0);
  }

  errorMessageKey(): string {
    return `app.admin.dashboard.error.${this.error() ?? 'message'}`;
  }

  private toDashboardError(error: unknown): AdminDashboardError {
    if (
      error instanceof Error &&
      (error.message === 'admin_dashboard_access_denied' || error.message === 'admin_dashboard_unavailable')
    ) {
      return error.message;
    }
    return 'admin_dashboard_unavailable';
  }
}
