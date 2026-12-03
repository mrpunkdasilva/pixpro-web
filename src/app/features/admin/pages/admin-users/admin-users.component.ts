import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { merge } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

import { SessionService } from '@core/auth';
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
  SelectComponent,
  SkeletonComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';
import type { BadgeVariant } from '@shared/ui';

import {
  AdminUsersService,
  type ManagedAuditEntry,
  type ManagedAuditPage,
  type ManagedRole,
  type ManagedStatus,
  type ManagedUser,
  type ManagedUserError,
  type ManagedUsersPage,
} from '../../data';

type RoleFilter = ManagedRole | 'all';
type StatusFilter = ManagedStatus | 'all';

const AUDIT_PAGE_SIZE = 5;

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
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
    SelectComponent,
    SkeletonComponent,
    StackComponent,
    TextComponent,
  ],
  templateUrl: './admin-users.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminUsersComponent {
  private readonly adminUsers = inject(AdminUsersService);
  private readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly pageSize = 8;
  readonly auditPageSize = AUDIT_PAGE_SIZE;
  readonly roles: RoleFilter[] = ['all', 'user', 'admin'];
  readonly statuses: StatusFilter[] = ['all', 'active', 'suspended'];

  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly roleControl = new FormControl<RoleFilter>('all', { nonNullable: true });
  readonly statusControl = new FormControl<StatusFilter>('all', { nonNullable: true });

  readonly loading = signal(true);
  readonly error = signal<ManagedUserError | null>(null);
  readonly users = signal<ManagedUser[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));
  readonly hasFilters = computed(
    () =>
      this.searchControl.value.trim().length > 0 ||
      this.roleControl.value !== 'all' ||
      this.statusControl.value !== 'all',
  );
  readonly busyId = signal<string | null>(null);

  readonly roleTarget = signal<ManagedUser | null>(null);
  readonly statusTarget = signal<ManagedUser | null>(null);
  readonly resetTarget = signal<ManagedUser | null>(null);
  readonly deleteTarget = signal<ManagedUser | null>(null);

  readonly auditTarget = signal<ManagedUser | null>(null);
  readonly auditItems = signal<ManagedAuditEntry[]>([]);
  readonly auditTotal = signal(0);
  readonly auditCurrentPage = signal(1);
  readonly auditLoading = signal(false);
  readonly auditError = signal<ManagedUserError | null>(null);
  readonly auditTotalPages = computed(() => Math.max(1, Math.ceil(this.auditTotal() / this.auditPageSize)));

  readonly currentUserId = computed(() => this.session.user()?.id ?? null);

  private requestId = 0;
  private auditRequestId = 0;

  constructor() {
    merge(
      this.searchControl.valueChanges.pipe(debounceTime(300), distinctUntilChanged()),
      this.roleControl.valueChanges,
      this.statusControl.valueChanges,
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => void this.load(1));
    void this.load();
  }

  async load(page = this.page()): Promise<void> {
    const requestId = ++this.requestId;
    this.loading.set(true);
    this.error.set(null);

    try {
      const result: ManagedUsersPage = await this.adminUsers.list({
        search: this.searchControl.value,
        role: this.roleControl.value,
        status: this.statusControl.value,
        page,
        limit: this.pageSize,
      });
      if (requestId !== this.requestId) return;
      const totalPages = Math.max(1, Math.ceil(result.totalItems / this.pageSize));
      const currentPage = result.currentPage > totalPages ? 1 : result.currentPage;
      this.users.set(result.items);
      this.total.set(result.totalItems);
      this.page.set(currentPage);
      if (currentPage !== result.currentPage && currentPage !== page) {
        await this.load(currentPage);
        return;
      }
    } catch (error) {
      if (requestId !== this.requestId) return;
      this.users.set([]);
      this.total.set(0);
      this.error.set(this.toError(error));
    } finally {
      if (requestId === this.requestId) this.loading.set(false);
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
    this.roleControl.setValue('all');
    this.statusControl.setValue('all');
  }

  canChangeRole(user: ManagedUser): boolean {
    return !(this.isSelf(user) && user.role === 'admin');
  }

  canChangeStatus(user: ManagedUser): boolean {
    return !(this.isSelf(user) && user.status === 'active');
  }

  askRole(user: ManagedUser): void {
    if (this.busyId() || !this.canChangeRole(user)) return;
    this.roleTarget.set(user);
  }

  cancelRole(): void {
    if (this.busyId()) return;
    this.roleTarget.set(null);
  }

  targetRole(user: ManagedUser): ManagedRole {
    return user.role === 'admin' ? 'user' : 'admin';
  }

  async confirmRole(): Promise<void> {
    const target = this.roleTarget();
    if (!target || this.busyId()) return;

    const role = this.targetRole(target);
    this.busyId.set(target.id);
    try {
      await this.adminUsers.changeRole(target.id, role);
      this.toast.success(role === 'admin' ? 'app.admin.users.toast.promoted' : 'app.admin.users.toast.demoted');
      this.roleTarget.set(null);
      await this.load();
    } catch (error) {
      this.toast.danger(
        this.toError(error) === 'admin_users_self_action'
          ? 'app.admin.users.toast.selfAction'
          : 'app.admin.users.toast.roleError',
      );
    } finally {
      this.busyId.set(null);
    }
  }

  askStatus(user: ManagedUser): void {
    if (!this.canChangeStatus(user)) return;
    this.statusTarget.set(user);
  }

  cancelStatus(): void {
    if (this.busyId()) return;
    this.statusTarget.set(null);
  }

  nextStatus(user: ManagedUser): ManagedStatus {
    return user.status === 'active' ? 'suspended' : 'active';
  }

  async confirmStatus(): Promise<void> {
    const target = this.statusTarget();
    if (!target || this.busyId()) return;

    const status = this.nextStatus(target);
    this.busyId.set(target.id);
    try {
      await this.adminUsers.setStatus(target.id, status);
      this.toast.success(
        status === 'suspended' ? 'app.admin.users.toast.suspended' : 'app.admin.users.toast.activated',
      );
      this.statusTarget.set(null);
      await this.load();
    } catch (error) {
      const reason = this.toError(error);
      this.toast.danger(
        reason === 'admin_users_self_action'
          ? 'app.admin.users.toast.selfAction'
          : reason === 'admin_users_self_deactivation'
            ? 'app.admin.users.toast.selfDeactivation'
            : 'app.admin.users.toast.statusError',
      );
    } finally {
      this.busyId.set(null);
    }
  }

  askReset(user: ManagedUser): void {
    if (this.busyId()) return;
    this.resetTarget.set(user);
  }

  cancelReset(): void {
    if (this.busyId()) return;
    this.resetTarget.set(null);
  }

  async confirmReset(): Promise<void> {
    const target = this.resetTarget();
    if (!target || this.busyId()) return;

    this.busyId.set(target.id);
    try {
      await this.adminUsers.requestPasswordReset(target.id);
      this.toast.success('app.admin.users.toast.resetSent');
      this.resetTarget.set(null);
      await this.load();
    } catch {
      this.toast.danger('app.admin.users.toast.resetError');
    } finally {
      this.busyId.set(null);
    }
  }

  askDelete(user: ManagedUser): void {
    if (this.isSelf(user)) return;
    this.deleteTarget.set(user);
  }

  cancelDelete(): void {
    if (this.busyId()) return;
    this.deleteTarget.set(null);
  }

  async confirmDelete(): Promise<void> {
    const target = this.deleteTarget();
    if (!target || this.busyId()) return;

    this.busyId.set(target.id);
    try {
      await this.adminUsers.deleteUser(target.id);
      this.toast.success('app.admin.users.toast.deleted');
      this.deleteTarget.set(null);
      await this.load();
    } catch (error) {
      const reason = this.toError(error);
      this.toast.danger(
        reason === 'admin_users_self_action'
          ? 'app.admin.users.toast.selfAction'
          : reason === 'admin_users_self_deactivation'
            ? 'app.admin.users.toast.selfDeactivation'
            : 'app.admin.users.toast.deleteError',
      );
    } finally {
      this.busyId.set(null);
    }
  }

  async openAudit(user: ManagedUser): Promise<void> {
    if (this.busyId()) return;
    this.auditTarget.set(user);
    await this.loadAudit(1);
  }

  closeAudit(): void {
    this.auditTarget.set(null);
    this.auditItems.set([]);
    this.auditError.set(null);
  }

  async loadAudit(page = this.auditCurrentPage()): Promise<void> {
    const target = this.auditTarget();
    if (!target) return;

    const requestId = ++this.auditRequestId;
    this.auditLoading.set(true);
    this.auditError.set(null);

    try {
      const result: ManagedAuditPage = await this.adminUsers.listAudit(target.id, page, this.auditPageSize);
      if (requestId !== this.auditRequestId) return;
      this.auditItems.set(result.items);
      this.auditTotal.set(result.totalItems);
      this.auditCurrentPage.set(result.currentPage);
    } catch (error) {
      if (requestId !== this.auditRequestId) return;
      this.auditItems.set([]);
      this.auditTotal.set(0);
      this.auditError.set(this.toError(error));
    } finally {
      if (requestId === this.auditRequestId) this.auditLoading.set(false);
    }
  }

  changeAuditPage(page: number): void {
    void this.loadAudit(page);
  }

  isSelf(user: ManagedUser): boolean {
    return this.currentUserId() === user.id;
  }

  roleVariant(role: ManagedRole): BadgeVariant {
    return role === 'admin' ? 'primary' : 'neutral';
  }

  statusVariant(status: ManagedStatus): BadgeVariant {
    return status === 'active' ? 'success' : 'danger';
  }

  roleKey(role: ManagedRole): string {
    return `app.admin.users.roles.${role}`;
  }

  statusKey(status: ManagedStatus): string {
    return `app.admin.users.statuses.${status}`;
  }

  errorMessageKey(): string {
    return `app.admin.users.error.${this.error() ?? 'message'}`;
  }

  auditErrorMessageKey(): string {
    return `app.admin.users.audit.error.${this.auditError() ?? 'message'}`;
  }

  actionKey(action: string): string {
    return `app.admin.users.audit.actions.${action}`;
  }

  private toError(error: unknown): ManagedUserError {
    if (
      error instanceof Error &&
      (error.message === 'admin_users_access_denied' ||
        error.message === 'admin_users_unavailable' ||
        error.message === 'admin_users_not_found' ||
        error.message === 'admin_users_self_action' ||
        error.message === 'admin_users_self_deactivation')
    ) {
      return error.message;
    }
    return 'admin_users_unavailable';
  }
}
