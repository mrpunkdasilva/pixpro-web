import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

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
  SkeletonComponent,
  StackComponent,
  TextComponent,
  TextareaComponent,
} from '@shared/ui';

import type { Project } from '../../data';
import { ProjectsService } from '../../data';

@Component({
  selector: 'app-projects-list',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    DatePipe,
    RouterLink,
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
    SkeletonComponent,
    StackComponent,
    TextComponent,
    TextareaComponent,
  ],
  templateUrl: './projects-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectsListComponent {
  private readonly projectsService = inject(ProjectsService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly pageSize = 6;
  readonly searchControl = new FormControl('', { nonNullable: true });

  readonly loading = signal(true);
  readonly error = signal(false);
  readonly items = signal<Project[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));

  readonly dialogOpen = signal(false);
  readonly editing = signal<Project | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly deleteTarget = signal<Project | null>(null);
  readonly deleting = signal(false);
  readonly deleteConfirmation = new FormControl('', { nonNullable: true });
  private readonly deleteConfirmationValue = toSignal(this.deleteConfirmation.valueChanges, { initialValue: '' });
  readonly deleteRequiresConfirmation = computed(() => (this.deleteTarget()?.imageCount ?? 0) > 0);
  readonly canConfirmDelete = computed(() => {
    const target = this.deleteTarget();
    if (!target) {
      return false;
    }
    return !this.deleteRequiresConfirmation() || this.deleteConfirmationValue().trim() === target.name;
  });

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]],
    description: ['', [Validators.maxLength(500)]],
  });

  constructor() {
    this.searchControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        void this.load(1, value);
      });
    void this.load();
  }

  async load(page = this.page(), search = this.searchControl.value): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    try {
      const result = await this.projectsService.list({ search, page, pageSize: this.pageSize });
      this.items.set(result.items);
      this.total.set(result.total);
      this.page.set(result.page);
    } catch {
      this.error.set(true);
      this.items.set([]);
      this.total.set(0);
    } finally {
      this.loading.set(false);
    }
  }

  changePage(page: number): void {
    void this.load(page);
  }

  retry(): void {
    void this.load();
  }

  clearSearch(): void {
    this.searchControl.setValue('');
  }

  openCreate(): void {
    this.saveError.set(null);
    this.editing.set(null);
    this.form.reset({ name: '', description: '' });
    this.dialogOpen.set(true);
  }

  openEdit(project: Project): void {
    this.saveError.set(null);
    this.editing.set(project);
    this.form.reset({ name: project.name, description: project.description });
    this.dialogOpen.set(true);
  }

  closeDialog(): void {
    if (this.saving()) {
      return;
    }
    this.dialogOpen.set(false);
  }

  fieldError(name: 'name' | 'description'): string {
    const control = this.form.controls[name];
    if (!control.touched || !control.errors) {
      return '';
    }
    if (control.errors['required'] || control.errors['pattern']) {
      return 'app.projects.form.validation.nameRequired';
    }
    if (control.errors['maxlength']) {
      return name === 'name' ? 'app.projects.form.validation.nameMax' : 'app.projects.form.validation.descriptionMax';
    }
    return '';
  }

  async save(): Promise<void> {
    if (this.saving()) return;
    this.saveError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const editing = this.editing();
    const input = this.form.getRawValue();
    this.saving.set(true);
    try {
      if (editing) {
        await this.projectsService.update(editing.id, input);
        this.toast.success('app.projects.toast.updated');
        this.dialogOpen.set(false);
        await this.load();
      } else {
        await this.projectsService.create(input);
        this.toast.success('app.projects.toast.created');
        this.dialogOpen.set(false);
        await this.load(1);
      }
    } catch (error) {
      const message = this.saveErrorKey(error);
      this.saveError.set(message);
      this.toast.danger(message);
    } finally {
      this.saving.set(false);
    }
  }

  private saveErrorKey(error: unknown): string {
    if (error instanceof HttpErrorResponse && [0, 502, 503, 504].includes(error.status)) {
      return 'app.projects.toast.apiUnavailable';
    }
    if (error instanceof Error) {
      switch (error.message) {
        case 'project_invalid':
          return 'app.projects.toast.validationError';
        case 'project_unauthorized':
          return 'app.projects.toast.unauthorizedError';
        case 'project_forbidden':
          return 'app.projects.toast.forbiddenError';
        case 'project_not_found':
          return 'app.projects.toast.notFoundError';
      }
    }
    return 'app.projects.toast.saveError';
  }

  askDelete(project: Project): void {
    this.deleteConfirmation.reset('');
    this.deleteTarget.set(project);
  }

  cancelDelete(): void {
    if (this.deleting()) {
      return;
    }
    this.deleteConfirmation.reset('');
    this.deleteTarget.set(null);
  }

  async confirmDelete(): Promise<void> {
    const target = this.deleteTarget();
    if (!target || !this.canConfirmDelete()) {
      return;
    }
    this.deleting.set(true);
    try {
      const confirmation = this.deleteRequiresConfirmation() ? this.deleteConfirmation.value : undefined;
      await this.projectsService.remove(target.id, confirmation);
      this.toast.success('app.projects.toast.deleted');
      this.deleteConfirmation.reset('');
      this.deleteTarget.set(null);
      const nextPage = this.items().length === 1 && this.page() > 1 ? this.page() - 1 : this.page();
      await this.load(nextPage);
    } catch (error) {
      this.toast.danger(this.deleteErrorKey(error));
    } finally {
      this.deleting.set(false);
    }
  }

  private deleteErrorKey(error: unknown): string {
    if (error instanceof Error) {
      switch (error.message) {
        case 'project_forbidden':
          return 'app.projects.toast.forbiddenError';
        case 'project_not_found':
          return 'app.projects.toast.notFoundError';
        case 'project_invalid':
          return 'app.projects.toast.validationError';
      }
    }
    return 'app.projects.toast.deleteError';
  }
}
