import { signal, type Type } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { SessionService } from '@core/auth';
import { AdminAuditComponent } from '@features/admin/pages/admin-audit';
import { AdminMetricsComponent } from '@features/admin/pages/admin-metrics';
import { AdminUsersComponent } from '@features/admin/pages/admin-users';
import type {
  AdminAuditEntry,
  AdminAuditPage,
  AdminMetrics,
  ManagedAuditEntry,
  ManagedAuditPage,
  ManagedUser,
  ManagedUsersPage,
} from '@features/admin/data';
import { AdminAuditService, AdminMetricsService, AdminUsersService, parseAdminMetrics } from '@features/admin/data';
import { ToastService } from '@features/shared/notifications';

const managedUser = (overrides: Partial<ManagedUser> = {}): ManagedUser => ({
  id: 'u-1',
  name: 'Maria Silva',
  email: 'maria@pixpro.app',
  role: 'user',
  status: 'active',
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-02-01T10:00:00.000Z',
  ...overrides,
});

const managedUsersPage = (items: ManagedUser[] = [managedUser()]): ManagedUsersPage => ({
  items,
  totalItems: 12,
  totalPages: 2,
  currentPage: 1,
});

const managedAuditEntry = (overrides: Partial<ManagedAuditEntry> = {}): ManagedAuditEntry => ({
  id: 'a-1',
  actor: 'admin@pixpro.app',
  action: 'admin.user.role_changed',
  target: 'maria@pixpro.app',
  details: 'from=USER; to=ADMIN',
  createdAt: '2026-11-26T12:00:00.000Z',
  ...overrides,
});

const managedAuditPage = (): ManagedAuditPage => ({
  items: [managedAuditEntry()],
  totalItems: 6,
  totalPages: 2,
  currentPage: 1,
});

const auditEntry = (overrides: Partial<AdminAuditEntry> = {}): AdminAuditEntry => ({
  id: 'a-1',
  actor: 'admin@pixpro.app',
  action: 'auth.login_succeeded',
  target: 'maria@pixpro.app',
  targetType: 'user',
  metadata: { from: 'USER' },
  details: 'from=USER',
  occurredAt: '2026-11-26T12:00:00.000Z',
  createdAt: '2026-11-26T12:00:00.000Z',
  ...overrides,
});

const auditPage = (overrides: Partial<AdminAuditPage> = {}): AdminAuditPage => ({
  items: [auditEntry(), auditEntry({ id: 'a-2', action: 'auth.login_failed' })],
  totalItems: 25,
  totalPages: 3,
  currentPage: 1,
  ...overrides,
});

const metrics: AdminMetrics = {
  totalUsers: 120,
  activeUsers: 96,
  projects: 34,
  images: 512,
  storageBytes: 5 * 1024 * 1024 * 1024,
  jobsToday: 27,
  failureRate: 4.5,
  averageProcessingTimeSeconds: 6.2,
  period: {
    days: 30,
    from: '2026-10-28T00:00:00.000Z',
    to: '2026-11-27T00:00:00.000Z',
  },
};

const zeroedMetrics = (): AdminMetrics => {
  const parsed = parseAdminMetrics({
    totalUsers: 0,
    activeUsers: 0,
    projects: 0,
    images: 0,
    storageBytes: 0,
    jobsToday: 0,
    failureRate: 0,
    averageProcessingTimeSeconds: 0,
    period: { days: 30 },
  });
  if (!parsed) throw new Error('invalid zeroed metrics payload');
  return parsed;
};

const auditStub = {
  list: jest.fn(),
  all: jest.fn(),
};

const managedUsersStub = {
  list: jest.fn(),
  changeRole: jest.fn(),
  setStatus: jest.fn(),
  deleteUser: jest.fn(),
  requestPasswordReset: jest.fn(),
  listAudit: jest.fn(),
};

const metricsStub = {
  metrics: jest.fn(),
};

const toastStub = {
  success: jest.fn(),
  info: jest.fn(),
  warning: jest.fn(),
  danger: jest.fn(),
  show: jest.fn(),
  dismiss: jest.fn(),
  messages: jest.fn(() => []),
};

const sessionStub = {
  user: signal({
    id: 'admin-1',
    email: 'admin@pixpro.app',
    name: 'Admin',
    role: 'admin' as const,
  }),
};

const render = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  fixture.detectChanges();
  await Promise.resolve();
  await Promise.resolve();
  fixture.detectChanges();
};

const setup = async <T>(component: Type<T>): Promise<ComponentFixture<T>> => {
  await TestBed.configureTestingModule({
    imports: [component],
    providers: [
      provideRouter([]),
      provideTranslateService({ fallbackLang: 'pt-BR' }),
      { provide: AdminAuditService, useValue: auditStub },
      { provide: AdminMetricsService, useValue: metricsStub },
      { provide: AdminUsersService, useValue: managedUsersStub },
      { provide: SessionService, useValue: sessionStub },
      { provide: ToastService, useValue: toastStub },
    ],
  }).compileComponents();
  return TestBed.createComponent(component);
};

describe('AdminUsersComponent', () => {
  let fixture: ComponentFixture<AdminUsersComponent>;
  let component: AdminUsersComponent;

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    managedUsersStub.list.mockResolvedValue(
      managedUsersPage([managedUser(), managedUser({ id: 'u-2', role: 'admin', status: 'suspended' })]),
    );
    managedUsersStub.changeRole.mockResolvedValue(managedUser({ role: 'admin' }));
    managedUsersStub.setStatus.mockResolvedValue(managedUser({ status: 'suspended' }));
    managedUsersStub.deleteUser.mockResolvedValue(undefined);
    managedUsersStub.requestPasswordReset.mockResolvedValue(undefined);
    managedUsersStub.listAudit.mockResolvedValue(managedAuditPage());

    fixture = await setup(AdminUsersComponent);
    component = fixture.componentInstance;
    await render(fixture);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('loads users from the API and renders the table', () => {
    expect(managedUsersStub.list).toHaveBeenCalledWith({
      search: '',
      role: 'all',
      status: 'all',
      page: 1,
      limit: 8,
    });
    expect(component.users()).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toContain('maria@pixpro.app');
    expect(fixture.nativeElement.textContent).toContain('app.admin.users.changeRole');
    expect(fixture.nativeElement.textContent).toContain('app.admin.users.viewAudit');
    expect(
      Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('thead th')).every(
        (header) => header.getAttribute('scope') === 'col',
      ),
    ).toBe(true);
  });

  it('applies filters, clears them and changes pages', async () => {
    component.searchControl.setValue('maria');
    await jest.advanceTimersByTimeAsync(300);
    await render(fixture);
    expect(managedUsersStub.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'maria', page: 1 }));

    component.roleControl.setValue('admin');
    await render(fixture);
    expect(managedUsersStub.list).toHaveBeenLastCalledWith(expect.objectContaining({ role: 'admin' }));

    component.clearFilters();
    await render(fixture);
    expect(component.hasFilters()).toBe(false);
    expect(component.searchControl.value).toBe('');
    expect(component.roleControl.value).toBe('all');
    expect(component.statusControl.value).toBe('all');

    component.changePage(2);
    await render(fixture);
    expect(managedUsersStub.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
  });

  it('changes a role after confirmation', async () => {
    const target = component.users()[0];
    component.askRole(target);
    expect(component.roleTarget()).toBe(target);
    expect(component.targetRole(target)).toBe('admin');

    await component.confirmRole();
    fixture.detectChanges();

    expect(managedUsersStub.changeRole).toHaveBeenCalledWith('u-1', 'admin');
    expect(toastStub.success).toHaveBeenCalledWith('app.admin.users.toast.promoted');
    expect(component.roleTarget()).toBeNull();
    expect(managedUsersStub.list).toHaveBeenCalledTimes(2);
  });

  it('blocks role, reset and audit actions while another action is busy', async () => {
    let release!: (user: ManagedUser) => void;
    managedUsersStub.changeRole.mockReturnValueOnce(
      new Promise<ManagedUser>((resolve) => {
        release = resolve;
      }),
    );

    const target = component.users()[0];
    const other = component.users()[1];
    component.askRole(target);
    const pending = component.confirmRole();
    fixture.detectChanges();
    expect(component.busyId()).toBe(target.id);

    component.askRole(other);
    component.askReset(other);
    await component.openAudit(other);
    expect(component.roleTarget()).toBe(target);
    expect(component.resetTarget()).toBeNull();
    expect(component.auditTarget()).toBeNull();
    expect(managedUsersStub.listAudit).not.toHaveBeenCalled();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('tbody tr:first-child button'),
    );
    expect(buttons).toHaveLength(5);
    expect(buttons.every((button) => button.disabled)).toBe(true);
    expect(buttons.slice(0, 3).every((button) => button.getAttribute('aria-busy') === 'true')).toBe(true);

    release(managedUser({ role: 'admin' }));
    await pending;
    fixture.detectChanges();
    expect(component.busyId()).toBeNull();
  });

  it('changes status after confirmation and blocks self-deactivation', async () => {
    const target = component.users()[0];
    component.askStatus(target);
    expect(component.statusTarget()).toBe(target);
    expect(component.nextStatus(target)).toBe('suspended');

    await component.confirmStatus();
    fixture.detectChanges();
    expect(managedUsersStub.setStatus).toHaveBeenCalledWith('u-1', 'suspended');
    expect(toastStub.success).toHaveBeenCalledWith('app.admin.users.toast.suspended');
    expect(managedUsersStub.list).toHaveBeenCalledTimes(2);

    const self = managedUser({ id: 'admin-1' });
    component.askStatus(self);
    expect(component.statusTarget()).toBeNull();
  });

  it('reports an API self-deactivation rejection', async () => {
    managedUsersStub.setStatus.mockRejectedValueOnce(new Error('admin_users_self_deactivation'));
    component.askStatus(component.users()[0]);

    await component.confirmStatus();
    expect(toastStub.danger).toHaveBeenCalledWith('app.admin.users.toast.selfDeactivation');
  });

  it('reports an API self-action rejection', async () => {
    managedUsersStub.changeRole.mockRejectedValueOnce(new Error('admin_users_self_action'));
    component.askRole(component.users()[0]);

    await component.confirmRole();
    expect(toastStub.danger).toHaveBeenCalledWith('app.admin.users.toast.selfAction');
  });

  it('blocks demote, suspend and delete actions for the signed-in user', async () => {
    managedUsersStub.list.mockResolvedValueOnce(
      managedUsersPage([managedUser({ id: 'admin-1', role: 'admin', status: 'active' })]),
    );
    await component.load();
    fixture.detectChanges();

    const self = component.users()[0];
    expect(component.canChangeRole(self)).toBe(false);
    expect(component.canChangeStatus(self)).toBe(false);
    component.askRole(self);
    component.askStatus(self);
    component.askDelete(self);
    expect(component.roleTarget()).toBeNull();
    expect(component.statusTarget()).toBeNull();
    expect(component.deleteTarget()).toBeNull();

    const buttonFor = (key: string): HTMLButtonElement | undefined =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button')).find((button) =>
        button.textContent?.includes(key),
      );
    expect(buttonFor('app.admin.users.changeRole')?.disabled).toBe(true);
    expect(buttonFor('app.admin.users.suspend')?.disabled).toBe(true);
    expect(buttonFor('app.admin.users.deleteUser')?.disabled).toBe(true);
  });

  it('deletes a user after confirmation with in-flight, success and error states', async () => {
    let release!: () => void;
    managedUsersStub.deleteUser.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        release = resolve;
      }),
    );
    component.askDelete(component.users()[0]);
    expect(component.deleteTarget()).toBe(component.users()[0]);

    const pending = component.confirmDelete();
    fixture.detectChanges();
    expect(component.busyId()).toBe('u-1');
    expect(fixture.nativeElement.textContent).toContain('app.admin.users.delete.confirm');

    release();
    await pending;
    fixture.detectChanges();

    expect(managedUsersStub.deleteUser).toHaveBeenCalledWith('u-1');
    expect(toastStub.success).toHaveBeenCalledWith('app.admin.users.toast.deleted');
    expect(component.deleteTarget()).toBeNull();
    expect(component.busyId()).toBeNull();
    expect(managedUsersStub.list).toHaveBeenCalledTimes(2);

    managedUsersStub.deleteUser.mockRejectedValueOnce(new Error('boom'));
    component.askDelete(component.users()[0]);
    await component.confirmDelete();
    expect(toastStub.danger).toHaveBeenCalledWith('app.admin.users.toast.deleteError');
  });

  it('clamps stale pagination to page 1 after a delete', async () => {
    managedUsersStub.list.mockResolvedValueOnce({
      items: [],
      totalItems: 0,
      totalPages: 1,
      currentPage: 3,
    });

    await component.load(3);

    expect(managedUsersStub.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
    expect(component.page()).toBe(1);
    expect(component.users()).toHaveLength(2);
    expect(component.loading()).toBe(false);
  });

  it('requests a password reset after confirmation', async () => {
    component.askReset(component.users()[0]);
    expect(component.resetTarget()).toBe(component.users()[0]);

    await component.confirmReset();
    expect(managedUsersStub.requestPasswordReset).toHaveBeenCalledWith('u-1');
    expect(toastStub.success).toHaveBeenCalledWith('app.admin.users.toast.resetSent');
    expect(managedUsersStub.list).toHaveBeenCalledTimes(2);

    managedUsersStub.requestPasswordReset.mockRejectedValueOnce(new Error('boom'));
    component.askReset(component.users()[0]);
    await component.confirmReset();
    expect(toastStub.danger).toHaveBeenCalledWith('app.admin.users.toast.resetError');
  });

  it('loads, paginates and retries the target audit history', async () => {
    await component.openAudit(component.users()[0]);
    fixture.detectChanges();

    expect(managedUsersStub.listAudit).toHaveBeenCalledWith('u-1', 1, 5);
    expect(component.auditItems()).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('app.admin.users.audit.actions.admin.user.role_changed');
    expect(fixture.nativeElement.textContent).toContain('from=USER; to=ADMIN');
    expect(fixture.nativeElement.querySelector('[role="dialog"]')?.getAttribute('aria-labelledby')).toBe(
      'admin-users-audit-title',
    );
    expect(
      Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('thead th')).every(
        (header) => header.getAttribute('scope') === 'col',
      ),
    ).toBe(true);

    component.changeAuditPage(2);
    await render(fixture);
    expect(managedUsersStub.listAudit).toHaveBeenLastCalledWith('u-1', 2, 5);

    managedUsersStub.listAudit.mockRejectedValueOnce(new Error('boom'));
    await component.loadAudit();
    fixture.detectChanges();
    expect(component.auditError()).toBe('admin_users_unavailable');
    expect(fixture.nativeElement.querySelector('ds-alert')).toBeTruthy();

    managedUsersStub.listAudit.mockResolvedValueOnce(managedAuditPage());
    await component.loadAudit();
    expect(component.auditError()).toBeNull();

    component.closeAudit();
    expect(component.auditTarget()).toBeNull();
  });

  it('shows empty, loading and error states with retry', async () => {
    managedUsersStub.list.mockResolvedValueOnce(managedUsersPage([]));
    await component.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('app.admin.users.empty.title');

    let release!: (value: ManagedUsersPage) => void;
    managedUsersStub.list.mockReturnValueOnce(
      new Promise<ManagedUsersPage>((resolve) => {
        release = resolve;
      }),
    );
    const pending = component.load();
    fixture.detectChanges();
    expect(component.loading()).toBe(true);
    release(managedUsersPage());
    await pending;
    fixture.detectChanges();
    expect(component.loading()).toBe(false);

    managedUsersStub.list.mockRejectedValueOnce(new Error('admin_users_access_denied'));
    await component.load();
    fixture.detectChanges();
    expect(component.error()).toBe('admin_users_access_denied');
    expect(component.errorMessageKey()).toBe('app.admin.users.error.admin_users_access_denied');
    expect(fixture.nativeElement.querySelector('ds-alert')).toBeTruthy();

    component.retryLoad();
    await render(fixture);
    expect(component.error()).toBeNull();
  });

  it('maps badges and label keys', () => {
    expect(component.roleVariant('admin')).toBe('primary');
    expect(component.roleVariant('user')).toBe('neutral');
    expect(component.statusVariant('active')).toBe('success');
    expect(component.statusVariant('suspended')).toBe('danger');
    expect(component.roleKey('admin')).toBe('app.admin.users.roles.admin');
    expect(component.statusKey('suspended')).toBe('app.admin.users.statuses.suspended');
    expect(component.actionKey('admin.user.deactivated')).toBe('app.admin.users.audit.actions.admin.user.deactivated');
    expect(component.actionKey('admin.user.deleted')).toBe('app.admin.users.audit.actions.admin.user.deleted');
    expect(component.actionKey('job.cancelled')).toBe('app.admin.users.audit.actions.job.cancelled');
  });
});

describe('AdminMetricsComponent', () => {
  let fixture: ComponentFixture<AdminMetricsComponent>;
  let component: AdminMetricsComponent;

  beforeEach(async () => {
    jest.clearAllMocks();
    metricsStub.metrics.mockResolvedValue(metrics);

    fixture = await setup(AdminMetricsComponent);
    component = fixture.componentInstance;
    await render(fixture);
  });

  it('loads the flat metrics payload for the default period', () => {
    expect(metricsStub.metrics).toHaveBeenCalledWith(30);
    expect(component.metrics()).toEqual(metrics);
    expect(fixture.nativeElement.textContent).toContain('120');
    expect(fixture.nativeElement.textContent).toContain('96');
    expect(fixture.nativeElement.textContent).toContain('4.5%');
    expect(fixture.nativeElement.textContent).toContain('6.2s');
    expect(fixture.nativeElement.textContent).toContain('app.admin.metrics.totalUsers');
    expect(fixture.nativeElement.textContent).toContain('app.admin.metrics.jobsToday');
    expect(fixture.nativeElement.textContent).toContain('app.admin.metrics.averageProcessingTimeSeconds');
  });

  it('reloads when the period selector changes', async () => {
    component.periodControl.setValue('7');
    await render(fixture);

    expect(component.period()).toBe(7);
    expect(metricsStub.metrics).toHaveBeenLastCalledWith(7);
    expect(fixture.nativeElement.textContent).toContain('app.admin.metrics.period.options.7');
  });

  it('shows the in-flight state while reloading', async () => {
    let release!: (value: AdminMetrics) => void;
    metricsStub.metrics.mockReturnValueOnce(
      new Promise<AdminMetrics>((resolve) => {
        release = resolve;
      }),
    );

    const pending = component.load(30);
    fixture.detectChanges();
    expect(component.loading()).toBe(true);

    release(metrics);
    await pending;
    fixture.detectChanges();
    expect(component.loading()).toBe(false);
  });

  it('shows the empty state for a zeroed metrics payload', async () => {
    const payload = zeroedMetrics();
    metricsStub.metrics.mockResolvedValueOnce(payload);
    await component.load();
    fixture.detectChanges();
    expect(component.metrics()).toEqual(payload);
    expect(component.empty()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('app.admin.metrics.empty.title');
  });

  it('handles failures, access errors and retries', async () => {
    metricsStub.metrics.mockRejectedValueOnce(new Error('boom'));
    await component.load();
    fixture.detectChanges();
    expect(component.error()).toBe('admin_metrics_unavailable');
    expect(fixture.nativeElement.textContent).toContain('app.admin.metrics.error.title');

    metricsStub.metrics.mockRejectedValueOnce(new Error('admin_metrics_access_denied'));
    await component.load();
    fixture.detectChanges();
    expect(component.error()).toBe('admin_metrics_access_denied');
    expect(component.errorMessageKey()).toBe('app.admin.metrics.error.admin_metrics_access_denied');

    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.retry();
    expect(loadSpy).toHaveBeenCalledWith(30);
  });

  it('converts bytes to gigabytes', () => {
    expect(component.storageGb(1024 * 1024 * 1024)).toBe(1);
  });
});

describe('AdminAuditComponent', () => {
  let fixture: ComponentFixture<AdminAuditComponent>;
  let component: AdminAuditComponent;

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    auditStub.list.mockResolvedValue(auditPage());
    auditStub.all.mockResolvedValue(auditPage().items);

    fixture = await setup(AdminAuditComponent);
    component = fixture.componentInstance;
    await render(fixture);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('loads audit entries with the shared envelope', () => {
    expect(auditStub.list).toHaveBeenCalledWith({
      actor: '',
      action: 'all',
      target: '',
      from: '',
      to: '',
      page: 1,
      limit: 10,
    });
    expect(component.entries()).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toContain('from=USER');
    expect(fixture.nativeElement.querySelector('ds-pagination')).toBeTruthy();
    expect(
      Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('thead th')).every(
        (header) => header.getAttribute('scope') === 'col',
      ),
    ).toBe(true);
  });

  it('applies actor, target, action and period filters and clears them', async () => {
    component.actorControl.setValue('admin@pixpro.app');
    await jest.advanceTimersByTimeAsync(300);
    await render(fixture);
    expect(auditStub.list).toHaveBeenLastCalledWith(expect.objectContaining({ actor: 'admin@pixpro.app', page: 1 }));

    component.targetControl.setValue('maria');
    await jest.advanceTimersByTimeAsync(300);
    expect(auditStub.list).toHaveBeenLastCalledWith(expect.objectContaining({ target: 'maria' }));

    component.actionControl.setValue('auth.login_failed');
    component.fromControl.setValue('2026-11-01');
    component.toControl.setValue('2026-11-30');
    await render(fixture);
    expect(auditStub.list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: 'auth.login_failed',
        from: '2026-11-01',
        to: '2026-11-30',
      }),
    );

    component.clearFilters();
    await render(fixture);
    expect(component.hasFilters()).toBe(false);
    expect(component.actionControl.value).toBe('all');
    expect(auditStub.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
  });

  it('reports API failures, invalid ranges and retries', async () => {
    auditStub.list.mockRejectedValueOnce(new Error('boom'));
    await component.load();
    fixture.detectChanges();
    expect(component.error()).toBe('admin_audit_unavailable');
    expect(component.errorMessageKey()).toBe('app.admin.audit.error.admin_audit_unavailable');
    expect(fixture.nativeElement.querySelector('ds-alert')).toBeTruthy();

    component.fromControl.setValue('2026-11-30');
    component.toControl.setValue('2026-11-01');
    await component.load();
    expect(component.error()).toBe('admin_audit_invalid_range');

    component.clearFilters();
    const retry = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.retryLoad();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('reports a 403 rejection as access denied', async () => {
    auditStub.list.mockRejectedValueOnce(new Error('admin_audit_access_denied'));
    await component.load();
    fixture.detectChanges();

    expect(component.error()).toBe('admin_audit_access_denied');
    expect(component.errorMessageKey()).toBe('app.admin.audit.error.admin_audit_access_denied');
  });

  it('reports a 403 export rejection as access denied', async () => {
    auditStub.all.mockRejectedValueOnce(new Error('admin_audit_access_denied'));
    await component.exportCsv();

    expect(component.error()).toBe('admin_audit_access_denied');
    expect(component.exporting()).toBe(false);
  });

  it('ignores stale filter and page responses', async () => {
    let releaseFirst!: (value: AdminAuditPage) => void;
    auditStub.list.mockReturnValueOnce(
      new Promise<AdminAuditPage>((resolve) => {
        releaseFirst = resolve;
      }),
    );

    const stale = component.load(1);
    fixture.detectChanges();
    expect(component.loading()).toBe(true);

    auditStub.list.mockResolvedValueOnce(auditPage({ items: [auditEntry({ id: 'fresh' })], currentPage: 2 }));
    await component.load(2);
    expect(component.page()).toBe(2);
    expect(component.entries().map((entry) => entry.id)).toEqual(['fresh']);
    expect(component.loading()).toBe(false);

    releaseFirst(auditPage({ items: [auditEntry({ id: 'stale' })] }));
    await stale;
    fixture.detectChanges();

    expect(component.page()).toBe(2);
    expect(component.entries().map((entry) => entry.id)).toEqual(['fresh']);
    expect(component.loading()).toBe(false);
  });

  it('exports the filtered result as CSV', async () => {
    const createObjectURL = jest.fn().mockReturnValue('blob:audit');
    const revokeObjectURL = jest.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectURL,
    });
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    await component.exportCsv();

    expect(auditStub.all).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 100 }));
    expect(createObjectURL).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:audit');
    expect(component.exporting()).toBe(false);
  });

  it('renders the deletion action label and masked metadata', async () => {
    auditStub.list.mockResolvedValueOnce(
      auditPage({ items: [auditEntry({ action: 'admin.user.deleted', metadata: { password: 'plain' } })] }),
    );
    await component.load();
    fixture.detectChanges();

    expect(component.actionKey('admin.user.deleted')).toBe('app.admin.audit.actions.admin-user-deleted');
    expect(fixture.nativeElement.textContent).toContain('[REDACTED]');
  });

  it('maps actions to i18n keys and badge variants', () => {
    expect(component.actionKey('admin.user.role_changed')).toBe('app.admin.audit.actions.admin-user-role-changed');
    expect(component.actionKey('auth.login_failed')).toBe('app.admin.audit.actions.auth-login-failed');
    expect(component.actionVariant('auth.login_failed')).toBe('danger');
    expect(component.actionVariant('user.deleted')).toBe('danger');
    expect(component.actionVariant('auth.login_succeeded')).toBe('success');
    expect(component.actionVariant('auth.logout')).toBe('neutral');
  });
});
