import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, KeyValuePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { merge } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ContainerComponent,
  HeadingComponent,
  InlineComponent,
  InputComponent,
  LinkComponent,
  MainComponent,
  PaginationComponent,
  SelectComponent,
  SkeletonComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';
import type { BadgeVariant } from '@shared/ui';

import {
  AdminAuditService,
  buildAdminAuditCsv,
  sanitizeAuditMetadata,
  type AdminAuditAction,
  type AdminAuditEntry,
  type AdminAuditError,
  type AdminAuditQuery,
} from '../../data';

type ActionFilter = AdminAuditAction | 'all';

const ACTIONS: AdminAuditAction[] = [
  'admin.user.deactivated',
  'admin.user.deleted',
  'admin.user.password_reset_requested',
  'admin.user.reactivated',
  'admin.user.role_changed',
  'auth.login_failed',
  'auth.login_succeeded',
  'auth.logout',
  'image.deleted',
  'image.downloaded',
  'project.deleted',
  'user.deleted',
];

@Component({
  selector: 'app-admin-audit',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    DatePipe,
    KeyValuePipe,
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ContainerComponent,
    HeadingComponent,
    InlineComponent,
    InputComponent,
    LinkComponent,
    MainComponent,
    PaginationComponent,
    SelectComponent,
    SkeletonComponent,
    StackComponent,
    TextComponent,
  ],
  templateUrl: './admin-audit.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAuditComponent {
  private readonly adminAudit = inject(AdminAuditService);
  private readonly destroyRef = inject(DestroyRef);

  readonly pageSize = 10;
  readonly actions = ACTIONS;
  readonly actorControl = new FormControl('', { nonNullable: true });
  readonly actionControl = new FormControl<ActionFilter>('all', { nonNullable: true });
  readonly targetControl = new FormControl('', { nonNullable: true });
  readonly fromControl = new FormControl('', { nonNullable: true });
  readonly toControl = new FormControl('', { nonNullable: true });

  readonly loading = signal(true);
  readonly exporting = signal(false);
  readonly error = signal<AdminAuditError | null>(null);
  readonly errorMessageKey = computed(() => (this.error() ? `app.admin.audit.error.${this.error()}` : ''));
  readonly entries = signal<AdminAuditEntry[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly totalPages = signal(1);
  readonly pages = computed(() => Math.max(1, this.totalPages()));

  private requestId = 0;

  constructor() {
    merge(
      this.actorControl.valueChanges.pipe(debounceTime(300), distinctUntilChanged()),
      this.targetControl.valueChanges.pipe(debounceTime(300), distinctUntilChanged()),
      this.actionControl.valueChanges,
      this.fromControl.valueChanges,
      this.toControl.valueChanges,
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        void this.load(1);
      });
    void this.load();
  }

  async load(page = this.page()): Promise<void> {
    const requestId = ++this.requestId;
    if (this.invalidRange()) {
      this.error.set('admin_audit_invalid_range');
      this.loading.set(false);
      this.entries.set([]);
      this.total.set(0);
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    try {
      const result = await this.adminAudit.list(this.query(page, this.pageSize));
      if (requestId !== this.requestId) return;
      this.entries.set(result.items);
      this.total.set(result.totalItems);
      this.page.set(result.currentPage);
      this.totalPages.set(result.totalPages);
    } catch (error) {
      if (requestId !== this.requestId) return;
      this.error.set(this.toError(error));
      this.entries.set([]);
      this.total.set(0);
      this.totalPages.set(1);
    } finally {
      if (requestId === this.requestId) this.loading.set(false);
    }
  }

  async exportCsv(): Promise<void> {
    if (this.exporting()) return;
    if (this.invalidRange()) {
      this.error.set('admin_audit_invalid_range');
      return;
    }

    this.exporting.set(true);
    this.error.set(null);
    try {
      const items = await this.adminAudit.all(this.query(1, 100));
      const content = buildAdminAuditCsv(items);
      const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8;' }));
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'admin-audit.csv';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      this.error.set(this.toError(error));
    } finally {
      this.exporting.set(false);
    }
  }

  changePage(page: number): void {
    void this.load(page);
  }

  retryLoad(): void {
    void this.load();
  }

  clearFilters(): void {
    this.actorControl.setValue('', { emitEvent: false });
    this.actionControl.setValue('all', { emitEvent: false });
    this.targetControl.setValue('', { emitEvent: false });
    this.fromControl.setValue('', { emitEvent: false });
    this.toControl.setValue('', { emitEvent: false });
    void this.load(1);
  }

  hasFilters(): boolean {
    return (
      this.actorControl.value.trim().length > 0 ||
      this.actionControl.value !== 'all' ||
      this.targetControl.value.trim().length > 0 ||
      this.fromControl.value.length > 0 ||
      this.toControl.value.length > 0
    );
  }

  invalidRange(): boolean {
    const from = this.fromControl.value;
    const to = this.toControl.value;
    return from.length > 0 && to.length > 0 && from > to;
  }

  actionKey(action: AdminAuditAction): string {
    const key = action.replace(/\./g, '-').replace(/_/g, '-');
    return `app.admin.audit.actions.${key}`;
  }

  metadataFor(entry: AdminAuditEntry): Record<string, unknown> {
    return sanitizeAuditMetadata(entry.metadata);
  }

  actionVariant(action: AdminAuditAction): BadgeVariant {
    if (action.includes('failed') || action.includes('deleted') || action.includes('deactivated')) {
      return 'danger';
    }
    if (action.includes('succeeded') || action.includes('created') || action.includes('reactivated')) {
      return 'success';
    }
    return 'neutral';
  }

  private toError(error: unknown): AdminAuditError {
    if (
      error instanceof Error &&
      (error.message === 'admin_audit_access_denied' ||
        error.message === 'admin_audit_invalid_range' ||
        error.message === 'admin_audit_unavailable')
    ) {
      return error.message;
    }
    return 'admin_audit_unavailable';
  }

  private query(page: number, limit: number): AdminAuditQuery {
    return {
      actor: this.actorControl.value,
      action: this.actionControl.value,
      target: this.targetControl.value,
      from: this.fromControl.value,
      to: this.toControl.value,
      page,
      limit,
    };
  }
}
