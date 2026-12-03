import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { merge } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

import { EFFECTS, ProjectsService } from '@features/projects/data';
import type { EffectType, Project } from '@features/projects/data';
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
  OptimizedImageDirective,
  PaginationComponent,
  SelectComponent,
  SkeletonComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';
import type { BadgeVariant } from '@shared/ui';
import type { ImageAiStage, ImageAsset, ImageSortField, ImageSortOrder, ImageStatus } from '../../data';
import { IMAGE_AI_STAGES, IMAGE_SORT_FIELDS, IMAGE_SORT_ORDERS, ImageValidationError, ImagesService } from '../../data';
import type { ImageFieldError } from '../../data';
import { ImageArtifactPreviewDirective } from '../../data/image-artifact-preview.directive';

type StatusFilter = ImageStatus | 'all';

const DEFAULT_SORT_BY: ImageSortField = 'createdAt';
const DEFAULT_ORDER: ImageSortOrder = 'desc';

function parseAllowed<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return value && allowed.includes(value as T) ? (value as T) : fallback;
}

@Component({
  selector: 'app-images-list',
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
    OptimizedImageDirective,
    ImageArtifactPreviewDirective,
    PaginationComponent,
    SelectComponent,
    SkeletonComponent,
    StackComponent,
    TextComponent,
  ],
  templateUrl: './images-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImagesListComponent {
  private readonly imagesService = inject(ImagesService);
  private readonly projectsService = inject(ProjectsService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private requestVersion = 0;

  readonly pageSize = 9;
  readonly projects = signal<Project[]>([]);
  readonly statuses: StatusFilter[] = ['all', 'pending', 'processing', 'completed', 'failed', 'expired'];
  readonly effects = EFFECTS;
  readonly aiStages = IMAGE_AI_STAGES;
  readonly sortFields = IMAGE_SORT_FIELDS;
  readonly orders = IMAGE_SORT_ORDERS;

  readonly searchControl: FormControl<string>;
  readonly statusControl: FormControl<StatusFilter>;
  readonly projectControl: FormControl<string>;
  readonly effectControl: FormControl<EffectType | 'all'>;
  readonly aiStageControl: FormControl<ImageAiStage | 'all'>;
  readonly dateFromControl: FormControl<string>;
  readonly dateToControl: FormControl<string>;
  readonly sortByControl: FormControl<ImageSortField>;
  readonly orderControl: FormControl<ImageSortOrder>;

  readonly loading = signal(true);
  readonly error = signal(false);
  readonly searchError = signal<'emptyQuery' | null>(null);
  readonly validationErrors = signal<ImageFieldError[]>([]);
  readonly validationMessage = computed(() =>
    this.validationErrors()
      .map((issue) => `${issue.field}: ${issue.reason}`)
      .join(' · '),
  );
  readonly items = signal<ImageAsset[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));
  readonly hasFilters = computed(
    () =>
      this.searchControl.value.trim().length > 0 ||
      this.statusControl.value !== 'all' ||
      this.projectControl.value !== 'all' ||
      this.effectControl.value !== 'all' ||
      this.aiStageControl.value !== 'all' ||
      this.dateFromControl.value.length > 0 ||
      this.dateToControl.value.length > 0 ||
      this.sortByControl.value !== DEFAULT_SORT_BY ||
      this.orderControl.value !== DEFAULT_ORDER ||
      this.page() > 1,
  );

  readonly deleteTarget = signal<ImageAsset | null>(null);
  readonly deleting = signal(false);

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    const rawSortBy = params.get('sortBy');
    const rawOrder = params.get('order');
    const dateFrom = params.get('dateFrom') ?? '';
    const dateTo = params.get('dateTo') ?? '';
    const issues: ImageFieldError[] = [];

    if (rawSortBy && !IMAGE_SORT_FIELDS.includes(rawSortBy as ImageSortField)) {
      issues.push({
        field: 'sortBy',
        reason: `sortBy deve ser um destes valores: ${IMAGE_SORT_FIELDS.join(', ')}`,
      });
    }
    if (rawOrder && !IMAGE_SORT_ORDERS.includes(rawOrder as ImageSortOrder)) {
      issues.push({
        field: 'order',
        reason: `order deve ser um destes valores: ${IMAGE_SORT_ORDERS.join(', ')}`,
      });
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      issues.push({ field: 'dateTo', reason: 'dateTo não pode ser anterior a dateFrom' });
    }

    this.validationErrors.set(issues);
    this.searchControl = new FormControl(params.get('q') ?? '', { nonNullable: true });
    this.statusControl = new FormControl<StatusFilter>(parseAllowed(params.get('status'), this.statuses, 'all'), {
      nonNullable: true,
    });
    this.projectControl = new FormControl(params.get('projectId') ?? 'all', { nonNullable: true });
    this.effectControl = new FormControl<EffectType | 'all'>(
      parseAllowed<EffectType | 'all'>(params.get('effect'), ['all', ...EFFECTS], 'all'),
      { nonNullable: true },
    );
    this.aiStageControl = new FormControl<ImageAiStage | 'all'>(
      parseAllowed<ImageAiStage | 'all'>(params.get('aiStage'), ['all', ...IMAGE_AI_STAGES], 'all'),
      { nonNullable: true },
    );
    this.dateFromControl = new FormControl(dateFrom, { nonNullable: true });
    this.dateToControl = new FormControl(dateTo, { nonNullable: true });
    this.sortByControl = new FormControl<ImageSortField>(parseAllowed(rawSortBy, IMAGE_SORT_FIELDS, DEFAULT_SORT_BY), {
      nonNullable: true,
    });
    this.orderControl = new FormControl<ImageSortOrder>(parseAllowed(rawOrder, IMAGE_SORT_ORDERS, DEFAULT_ORDER), {
      nonNullable: true,
    });
    const requestedPage = Number(params.get('page'));
    this.page.set(Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1);

    merge(
      this.searchControl.valueChanges.pipe(debounceTime(300), distinctUntilChanged()),
      this.statusControl.valueChanges,
      this.projectControl.valueChanges,
      this.effectControl.valueChanges,
      this.aiStageControl.valueChanges,
      this.dateFromControl.valueChanges,
      this.dateToControl.valueChanges,
      this.sortByControl.valueChanges,
      this.orderControl.valueChanges,
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.validationErrors.set([]);
        void this.persistQueryParams(1);
        void this.load(1);
      });

    void this.loadProjects();
    void this.load(this.page());
  }

  private persistQueryParams(page: number): void {
    const queryParams: Record<string, string | number | null> = {
      q: this.searchControl.value.trim() || null,
      status: this.statusControl.value === 'all' ? null : this.statusControl.value,
      projectId: this.projectControl.value === 'all' ? null : this.projectControl.value,
      effect: this.effectControl.value === 'all' ? null : this.effectControl.value,
      aiStage: this.aiStageControl.value === 'all' ? null : this.aiStageControl.value,
      dateFrom: this.dateFromControl.value || null,
      dateTo: this.dateToControl.value || null,
      sortBy: this.sortByControl.value === DEFAULT_SORT_BY ? null : this.sortByControl.value,
      order: this.orderControl.value === DEFAULT_ORDER ? null : this.orderControl.value,
      page: page > 1 ? page : null,
    };
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private async loadProjects(): Promise<void> {
    try {
      const result = await this.projectsService.list({ page: 1, pageSize: 100 });
      this.projects.set(result.items);
    } catch {
      this.toast.danger('app.images.list.projectLoadError');
    }
  }

  async load(page = this.page()): Promise<void> {
    const requestId = ++this.requestVersion;
    this.loading.set(true);
    this.error.set(false);
    this.searchError.set(null);
    if (this.validationErrors().length > 0) {
      this.error.set(true);
      this.loading.set(false);
      return;
    }
    try {
      const q = this.searchControl.value.trim();
      const query = {
        status: this.statusControl.value,
        projectId: this.projectControl.value,
        effect: this.effectControl.value,
        aiStage: this.aiStageControl.value,
        dateFrom: this.dateFromControl.value,
        dateTo: this.dateToControl.value,
        sortBy: this.sortByControl.value,
        order: this.orderControl.value,
        page,
        pageSize: this.pageSize,
      };
      const result =
        q.length > 0 ? await this.imagesService.search({ ...query, q }) : await this.imagesService.list(query);
      if (requestId !== this.requestVersion) {
        return;
      }
      this.items.set(result.items);
      this.total.set(result.total);
      this.page.set(result.page);
    } catch (error) {
      if (requestId !== this.requestVersion) {
        return;
      }
      if (error instanceof ImageValidationError) {
        this.validationErrors.set(error.fieldErrors);
      } else {
        const code = error instanceof Error ? error.message : '';
        this.searchError.set(code === 'image_search_query_empty' ? 'emptyQuery' : null);
      }
      this.error.set(true);
      this.items.set([]);
      this.total.set(0);
    } finally {
      if (requestId === this.requestVersion) {
        this.loading.set(false);
      }
    }
  }

  changePage(page: number): void {
    this.persistQueryParams(page);
    void this.load(page);
  }

  retry(): void {
    this.validationErrors.set([]);
    void this.load();
  }

  clearSearch(): void {
    this.searchControl.setValue('', { emitEvent: false });
    void this.persistQueryParams(1);
    void this.load(1);
  }

  clearFilters(): void {
    this.searchControl.setValue('', { emitEvent: false });
    this.statusControl.setValue('all', { emitEvent: false });
    this.projectControl.setValue('all', { emitEvent: false });
    this.effectControl.setValue('all', { emitEvent: false });
    this.aiStageControl.setValue('all', { emitEvent: false });
    this.dateFromControl.setValue('', { emitEvent: false });
    this.dateToControl.setValue('', { emitEvent: false });
    this.sortByControl.setValue(DEFAULT_SORT_BY, { emitEvent: false });
    this.orderControl.setValue(DEFAULT_ORDER, { emitEvent: false });
    this.validationErrors.set([]);
    void this.persistQueryParams(1);
    void this.load(1);
  }

  openUpload(): void {
    void this.router.navigateByUrl('/images/upload');
  }

  askDelete(image: ImageAsset): void {
    this.deleteTarget.set(image);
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
      const nextPage = this.items().length === 1 && this.page() > 1 ? this.page() - 1 : this.page();
      this.persistQueryParams(nextPage);
      await this.load(nextPage);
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

  aiStageKey(stage: ImageAiStage): string {
    return `app.images.aiStage.${stage.toLowerCase()}`;
  }

  effectKey(effect: EffectType): string {
    return `app.images.upload.effects.${effect}`;
  }
}
