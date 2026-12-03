import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';

import {
  AdminUsersService,
  parseManagedAuditPage,
  parseManagedUser,
  parseManagedUsersPage,
} from '@features/admin/data';
import type { AdminUserApiResponse, AdminUsersApiPage, AdminUserAuditApiPage } from '@features/admin/data';

const URL = `${environment.apiUrl}/admin/users`;

const apiUser = (overrides: Partial<AdminUserApiResponse> = {}): AdminUserApiResponse => ({
  id: 'u-1',
  name: 'Maria Silva',
  email: 'maria@pixpro.app',
  roles: ['USER'],
  status: 'ACTIVE',
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-02-01T10:00:00.000Z',
  ...overrides,
});

const apiPage = (overrides: Partial<AdminUsersApiPage> = {}): AdminUsersApiPage => ({
  items: [apiUser(), apiUser({ id: 'u-2', roles: ['ADMIN'], status: 'INACTIVE' })],
  totalItems: 12,
  totalPages: 2,
  currentPage: 1,
  ...overrides,
});

const auditPage: AdminUserAuditApiPage = {
  items: [
    {
      id: 'a-1',
      actor: 'admin@pixpro.app',
      action: 'admin.user.role_changed',
      target: 'maria@pixpro.app',
      details: 'from=USER; to=ADMIN',
      createdAt: '2026-11-26T12:00:00.000Z',
    },
  ],
  totalItems: 1,
  totalPages: 1,
  currentPage: 1,
};

describe('AdminUsersService', () => {
  let service: AdminUsersService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdminUsersService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists users with default pagination', async () => {
    const pending = service.list();
    const request = http.expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL);

    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('limit')).toBe('10');
    expect(request.request.params.has('search')).toBe(false);
    request.flush(apiPage());

    const page = await pending;
    expect(page.items[0]).toMatchObject({ role: 'user', status: 'active' });
    expect(page.items[1]).toMatchObject({ role: 'admin', status: 'suspended' });
    expect(page.totalItems).toBe(12);
  });

  it('maps filters to the API query', async () => {
    const pending = service.list({
      search: ' maria ',
      role: 'admin',
      status: 'suspended',
      page: 3,
      limit: 8,
    });
    const request = http.expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL);

    expect(request.request.params.get('search')).toBe('maria');
    expect(request.request.params.get('role')).toBe('ADMIN');
    expect(request.request.params.get('status')).toBe('INACTIVE');
    expect(request.request.params.get('page')).toBe('3');
    expect(request.request.params.get('limit')).toBe('8');
    request.flush(apiPage({ currentPage: 3 }));

    expect((await pending).currentPage).toBe(3);
  });

  it('changes a role through the canonical endpoint with an uppercase payload', async () => {
    const pending = service.changeRole('u-1', 'admin');
    const request = http.expectOne(`${URL}/u-1`);

    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ role: 'ADMIN' });
    request.flush(apiUser({ roles: ['ADMIN'] }));

    expect((await pending).role).toBe('admin');
  });

  it('changes status through the canonical endpoint with an uppercase payload', async () => {
    const pending = service.setStatus('u-1', 'suspended');
    const request = http.expectOne(`${URL}/u-1`);

    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ status: 'INACTIVE' });
    request.flush(apiUser({ status: 'INACTIVE' }));

    expect((await pending).status).toBe('suspended');
  });

  it('deletes a user through the canonical endpoint', async () => {
    const pending = service.deleteUser('u-1');
    const request = http.expectOne(`${URL}/u-1`);

    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });

    await expect(pending).resolves.toBeUndefined();
  });

  it('requests an administrative password reset', async () => {
    const pending = service.requestPasswordReset('u-1');
    const request = http.expectOne(`${URL}/u-1/reset-password`);

    expect(request.request.method).toBe('POST');
    request.flush(null, { status: 202, statusText: 'Accepted' });

    await expect(pending).resolves.toBeUndefined();
  });

  it('loads the audit history for a target', async () => {
    const pending = service.listAudit('u-1', 2, 5);
    const request = http.expectOne((candidate) => candidate.method === 'GET' && candidate.url === `${URL}/u-1/audit`);

    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('limit')).toBe('5');
    request.flush({ ...auditPage, currentPage: 2 });

    expect((await pending).items[0].action).toBe('admin.user.role_changed');
  });

  it('maps HTTP errors to stable reasons', async () => {
    for (const [status, reason] of [
      [401, 'admin_users_access_denied'],
      [403, 'admin_users_access_denied'],
      [404, 'admin_users_not_found'],
      [500, 'admin_users_unavailable'],
    ] as const) {
      const pending = service.list();
      http
        .expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL)
        .flush('error', { status, statusText: 'Error' });
      await expect(pending).rejects.toThrow(reason);
    }

    const legacySelf = service.setStatus('u-1', 'suspended');
    http
      .expectOne(`${URL}/u-1`)
      .flush({ message: 'admin_user_self_deactivation' }, { status: 400, statusText: 'Bad Request' });
    await expect(legacySelf).rejects.toThrow('admin_users_self_deactivation');

    const self = service.deleteUser('u-1');
    http
      .expectOne(`${URL}/u-1`)
      .flush({ code: 'admin_user_self_action_forbidden' }, { status: 409, statusText: 'Conflict' });
    await expect(self).rejects.toThrow('admin_users_self_action');

    const otherConflict = service.deleteUser('u-2');
    http.expectOne(`${URL}/u-2`).flush({ message: 'self_protection' }, { status: 409, statusText: 'Conflict' });
    await expect(otherConflict).rejects.toThrow('admin_users_unavailable');
  });

  it('rejects malformed API payloads', async () => {
    const pending = service.list();
    http.expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL).flush({ items: [] });
    await expect(pending).rejects.toThrow('admin_users_unavailable');
  });
});

describe('admin-users.parser', () => {
  it('maps roles and statuses to UI values', () => {
    expect(parseManagedUser(apiUser())).toMatchObject({ role: 'user', status: 'active' });
    expect(parseManagedUser(apiUser({ roles: ['ADMIN'], status: 'INACTIVE' }))).toMatchObject({
      role: 'admin',
      status: 'suspended',
    });
  });

  it('accepts empty pages and rejects malformed entries', () => {
    expect(parseManagedUsersPage({ items: [], totalItems: 0, totalPages: 1, currentPage: 1 })).toEqual({
      items: [],
      totalItems: 0,
      totalPages: 1,
      currentPage: 1,
    });
    expect(parseManagedUsersPage(null)).toBeNull();
    expect(parseManagedUsersPage(apiPage({ totalItems: -1 }))).toBeNull();
    expect(parseManagedUsersPage(apiPage({ items: [apiUser({ id: '' })] }))).toBeNull();
    expect(parseManagedUser({ ...apiUser(), roles: ['OWNER'] })).toBeNull();
    expect(parseManagedUser({ ...apiUser(), status: 'SUSPENDED' })).toBeNull();
  });

  it('parses audit entries and rejects invalid dates', () => {
    expect(parseManagedAuditPage(auditPage)?.items).toHaveLength(1);
    expect(parseManagedAuditPage({ ...auditPage, items: [] })).toEqual({
      items: [],
      totalItems: 1,
      totalPages: 1,
      currentPage: 1,
    });
    expect(
      parseManagedAuditPage({
        ...auditPage,
        items: [{ ...auditPage.items[0], createdAt: 'invalid' }],
      }),
    ).toBeNull();
  });
});
