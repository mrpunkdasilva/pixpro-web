import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { merge } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

import { EFFECTS } from '@features/projects/data';
import type { EffectType } from '@features/projects/data';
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
  InputComponent,
  LinkComponent,
  MainComponent,
  PaginationComponent,
  ProgressComponent,
  SelectComponent,
  SkeletonComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';
import type { BadgeVariant } from '@shared/ui';

import type { JobStatus, ProcessingJob } from '../../data';
import { ProcessingService } from '../../data';

type StatusFilter = JobStatus | 'all';
type EffectFilter = EffectType | 'all';

@Component({
  selector: 'app-jobs-list',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    DatePipe,
    AlertComponent,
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
    PaginationComponent,
    ProgressComponent,
    SelectComponent,
    SkeletonComponent,
    StackComponent,
    TextComponent,
  ],
  templateUrl: './jobs-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobsListComponent {
  private readonly processingService = inject(ProcessingService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly pageSize = 8;
  readonly effects = EFFECTS;
  readonly statuses: StatusFilter[] = ['all', 'queued', 'processing', 'completed', 'failed', 'cancelled'];

  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly statusControl = new FormControl<StatusFilter>('all', { nonNullable: true });
  readonly effectControl = new FormControl<EffectFilter>('all', { nonNullable: true });

  readonly loading = signal(true);
  readonly error = signal(false);
  readonly jobs = signal<ProcessingJob[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));
  readonly hasFilters = computed(
    () =>
      this.searchControl.value.trim().length > 0 ||
      this.statusControl.value !== 'all' ||
      this.effectControl.value !== 'all',
  );
  readonly busyId = signal<string | null>(null);
  readonly deleteTarget = signal<ProcessingJob | null>(null);
  readonly deleting = signal(false);

  constructor() {
    merge(
      this.searchControl.valueChanges.pipe(debounceTime(300), distinctUntilChanged()),
      this.statusControl.valueChanges,
      this.effectControl.valueChanges,
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        void this.load(1);
      });
    void this.load();
  }

  async load(page = this.page()): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    try {
      const result = await this.processingService.list({
        search: this.searchControl.value,
        status: this.statusControl.value,
        effect: this.effectControl.value,
        page,
        pageSize: this.pageSize,
      });
      this.jobs.set(result.items);
      this.total.set(result.total);
      this.page.set(result.page);
    } catch {
      this.error.set(true);
      this.jobs.set([]);
      this.total.set(0);
    } finally {
      this.loading.set(false);
    }
  }

  changePage(page: number): void {
    void this.load(page);
  }

  retryLoad(): void {
    void this.load();
  }

  clearFilters(): void {
    this.searchControl.setValue('');
    this.statusControl.setValue('all');
    this.effectControl.setValue('all');
  }

  canCancel(job: ProcessingJob): boolean {
    return job.status === 'queued' || job.status === 'processing';
  }

  canRetry(job: ProcessingJob): boolean {
    return job.status === 'failed' || job.status === 'cancelled';
  }

  async cancel(job: ProcessingJob): Promise<void> {
    if (this.busyId() !== null) {
      return;
    }
    this.busyId.set(job.id);
    try {
      await this.processingService.cancel(job.id);
      this.toast.success('app.processing.toast.cancelled');
      await this.load();
    } catch {
      this.toast.danger('app.processing.toast.cancelError');
    } finally {
      this.busyId.set(null);
    }
  }

  async retryJob(job: ProcessingJob): Promise<void> {
    if (this.busyId() !== null) {
      return;
    }
    this.busyId.set(job.id);
    try {
      await this.processingService.retry(job.id);
      this.toast.success('app.processing.toast.retried');
      await this.load();
    } catch {
      this.toast.danger('app.processing.toast.retryError');
    } finally {
      this.busyId.set(null);
    }
  }

  askDelete(job: ProcessingJob): void {
    this.deleteTarget.set(job);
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
      const nextPage = this.jobs().length === 1 && this.page() > 1 ? this.page() - 1 : this.page();
      await this.load(nextPage);
    } catch {
      this.toast.danger('app.processing.toast.deleteError');
    } finally {
      this.deleting.set(false);
    }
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

  stageKey(job: ProcessingJob): string {
    return `app.processing.stage.${job.stage}`;
  }

  effectKey(effect: EffectType): string {
    return `app.projects.detail.effects.${effect}`;
  }
}
