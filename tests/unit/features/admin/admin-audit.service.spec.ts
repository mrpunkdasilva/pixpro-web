import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';

import {
  AdminAuditService,
  buildAdminAuditCsv,
  maskAuditText,
  parseAdminAuditEntry,
  parseAdminAuditPage,
  sanitizeAuditMetadata,
} from '@features/admin/data';
import type { AdminAuditApiEntry } from '@features/admin/data';

const URL = `${environment.apiUrl}/admin/audit`;

const apiEntry = (overrides: Partial<AdminAuditApiEntry> = {}): AdminAuditApiEntry => ({
  id: 'a-1',
  actor: 'admin@pixpro.app',
  action: 'auth.login_succeeded',
  target: 'maria@pixpro.app',
  targetType: 'user',
  metadata: { from: 'USER', password: 'plain', accessToken: '[REDACTED]' },
  details: 'from=USER; password=[REDACTED]',
  occurredAt: '2026-11-26T12:00:00.000Z',
  createdAt: '2026-11-26T12:00:00.000Z',
  ...overrides,
});

const apiPage = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  items: [apiEntry()],
  totalItems: 4,
  totalPages: 2,
  currentPage: 1,
  ...overrides,
});

describe('AdminAuditService', () => {
  let service: AdminAuditService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdminAuditService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists entries with default pagination', async () => {
    const pending = service.list();
    const request = http.expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL);

    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('limit')).toBe('10');
    request.flush(apiPage());

    expect((await pending).items[0].action).toBe('auth.login_succeeded');
  });

  it('maps actor, action, target and period filters to the API query', async () => {
    const pending = service.list({
      actor: ' admin@pixpro.app ',
      action: 'auth.login_failed',
      target: ' maria ',
      from: '2026-11-01',
      to: '2026-11-30',
      page: 3,
      limit: 20,
    });
    const request = http.expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL);

    expect(request.request.params.get('actor')).toBe('admin@pixpro.app');
    expect(request.request.params.get('action')).toBe('auth.login_failed');
    expect(request.request.params.get('target')).toBe('maria');
    expect(request.request.params.get('from')).toBe('2026-11-01T00:00:00.000Z');
    expect(request.request.params.get('to')).toBe('2026-11-30T23:59:59.999Z');
    expect(request.request.params.get('page')).toBe('3');
    expect(request.request.params.get('limit')).toBe('20');
    request.flush(apiPage({ currentPage: 3 }));

    expect((await pending).currentPage).toBe(3);
  });

  it('loads every filtered page for CSV export', async () => {
    const pending = service.all({ action: 'auth.logout' });
    const first = http.expectOne((candidate) => candidate.url === URL && candidate.params.get('page') === '1');
    first.flush(apiPage({ totalItems: 3, totalPages: 2, items: [apiEntry()] }));
    await Promise.resolve();

    const second = http.expectOne((candidate) => candidate.url === URL && candidate.params.get('page') === '2');
    expect(second.request.params.get('limit')).toBe('100');
    second.flush(apiPage({ totalItems: 3, totalPages: 2, currentPage: 2, items: [apiEntry({ id: 'a-2' })] }));

    expect((await pending).map((item) => item.id)).toEqual(['a-1', 'a-2']);
  });

  it('maps HTTP errors to stable reasons', async () => {
    for (const [status, reason] of [
      [401, 'admin_audit_access_denied'],
      [403, 'admin_audit_access_denied'],
      [500, 'admin_audit_unavailable'],
    ] as const) {
      const pending = service.list();
      http
        .expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL)
        .flush('error', { status, statusText: 'Error' });
      await expect(pending).rejects.toThrow(reason);
    }
  });

  it('rejects malformed API payloads', async () => {
    const pending = service.list();
    http.expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL).flush({ items: [] });
    await expect(pending).rejects.toThrow('admin_audit_unavailable');
  });
});

describe('admin-audit.parser', () => {
  it('parses entries and masks sensitive metadata', () => {
    const entry = parseAdminAuditEntry(apiEntry());
    expect(entry).toMatchObject({ actor: 'admin@pixpro.app', targetType: 'user' });
    expect(entry?.metadata['password']).toBe('[REDACTED]');
    expect(entry?.details).toContain('[REDACTED]');
    expect(sanitizeAuditMetadata({ token: 'abc', nested: { apiKey: 'xyz', safe: 1 } })).toEqual({
      token: '[REDACTED]',
      nested: { apiKey: '[REDACTED]', safe: 1 },
    });
  });

  it('parses the user deletion action and masks secret metadata', () => {
    const entry = parseAdminAuditEntry(
      apiEntry({
        action: 'admin.user.deleted',
        metadata: { password: 'plain', reason: 'token=abc' },
      }),
    );

    expect(entry?.action).toBe('admin.user.deleted');
    expect(entry?.metadata).toEqual({ password: '[REDACTED]', reason: 'token=[REDACTED]' });
  });

  it('rejects invalid pages and dates', () => {
    expect(parseAdminAuditPage(apiPage({ items: [] }))?.items).toEqual([]);
    expect(parseAdminAuditPage(null)).toBeNull();
    expect(parseAdminAuditPage(apiPage({ currentPage: 0 }))).toBeNull();
    expect(parseAdminAuditEntry(apiEntry({ createdAt: 'invalid' }))).toBeNull();
  });

  it('masks token-shaped values and prevents CSV injection', () => {
    expect(maskAuditText('token=plain-secret')).toContain('[REDACTED]');
    const entry = parseAdminAuditEntry(apiEntry({ action: 'auth.logout', target: '=cmd|calc', details: 'done' }));
    const csv = buildAdminAuditCsv([entry!]);
    expect(csv).toContain('"\'=cmd|calc"');
    expect(csv.split('\r\n')[0]).toBe('when,actor,action,target,targetType,details');
  });
});
