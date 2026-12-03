import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';

import { AdminDashboardService, parseAdminDashboardResponse, toAdminDashboardDelta } from '@features/admin/data';
import type { AdminDashboardApiResponse } from '@features/admin/data';

const URL = `${environment.apiUrl}/admin/metrics`;

const response = (overrides: Partial<AdminDashboardApiResponse> = {}): AdminDashboardApiResponse => ({
  period: {
    days: 30,
    from: '2026-01-01T00:00:00.000Z',
    to: '2026-01-30T23:59:59.999Z',
    previousFrom: '2025-12-02T00:00:00.000Z',
    previousTo: '2025-12-31T23:59:59.999Z',
    ...overrides['period'],
  },
  users: { current: 120, previous: 100 },
  projects: { current: 24, previous: 30 },
  images: { current: 500, previous: 250 },
  jobs: { current: 80, previous: 80 },
  storageBytes: { current: 1073741824, previous: 536870912 },
  errorRate: { current: 2.5, previous: 5 },
  jobFailureRate: { current: 1, previous: 4 },
  ...overrides,
});

describe('AdminDashboardService', () => {
  let service: AdminDashboardService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdminDashboardService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests the default 30-day period', async () => {
    const pending = service.dashboard();
    const request = http.expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL);

    expect(request.request.params.get('period')).toBe('30');
    request.flush(response());

    const metrics = await pending;
    expect(metrics?.period.days).toBe(30);
    expect(metrics?.cards).toHaveLength(7);
  });

  it('requests each supported period', async () => {
    for (const days of [7, 30, 90] as const) {
      const pending = service.dashboard(days);
      const request = http.expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL);

      expect(request.request.params.get('period')).toBe(String(days));
      request.flush(response({ period: { ...response().period, days } }));

      expect((await pending)?.period.days).toBe(days);
    }
  });

  it('maps aggregated values and deltas', async () => {
    const pending = service.dashboard();
    http.expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL).flush(response());

    const metrics = await pending;
    expect(metrics?.cards).toEqual([
      { key: 'users', current: 120, previous: 100, delta: 20, deltaPercent: 20, direction: 'up' },
      { key: 'projects', current: 24, previous: 30, delta: -6, deltaPercent: -20, direction: 'down' },
      { key: 'images', current: 500, previous: 250, delta: 250, deltaPercent: 100, direction: 'up' },
      { key: 'jobs', current: 80, previous: 80, delta: 0, deltaPercent: 0, direction: 'flat' },
      {
        key: 'storageBytes',
        current: 1073741824,
        previous: 536870912,
        delta: 536870912,
        deltaPercent: 100,
        direction: 'up',
      },
      { key: 'errorRate', current: 2.5, previous: 5, delta: -2.5, deltaPercent: -50, direction: 'down' },
      { key: 'jobFailureRate', current: 1, previous: 4, delta: -3, deltaPercent: -75, direction: 'down' },
    ]);
  });

  it('reports a null delta percent when the previous value is zero', async () => {
    const pending = service.dashboard();
    http
      .expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL)
      .flush(response({ users: { current: 5, previous: 0 } }));

    const users = (await pending)?.cards.find((card) => card.key === 'users');
    expect(users).toEqual({ key: 'users', current: 5, previous: 0, delta: 5, deltaPercent: null, direction: 'up' });
  });

  it('maps 401 and 403 to the access error', async () => {
    for (const status of [401, 403]) {
      const pending = service.dashboard();
      http
        .expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL)
        .flush('denied', { status, statusText: 'Denied' });
      await expect(pending).rejects.toThrow('admin_dashboard_access_denied');
    }
  });

  it('maps 500 to the unavailable error', async () => {
    const pending = service.dashboard();
    http
      .expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL)
      .flush('error', { status: 500, statusText: 'Server Error' });

    await expect(pending).rejects.toThrow('admin_dashboard_unavailable');
  });
});

describe('admin-dashboard.parser', () => {
  it('clamps rates to the 0..100 range', () => {
    const metrics = parseAdminDashboardResponse(response({ errorRate: { current: 150, previous: 100 } }));

    expect(metrics?.cards.find((card) => card.key === 'errorRate')).toEqual({
      key: 'errorRate',
      current: 100,
      previous: 100,
      delta: 0,
      deltaPercent: 0,
      direction: 'flat',
    });
  });

  it('rejects non-finite, negative and malformed values', () => {
    expect(parseAdminDashboardResponse(null)).toBeNull();
    expect(parseAdminDashboardResponse({})).toBeNull();
    expect(parseAdminDashboardResponse(response({ users: { current: Number.NaN, previous: 1 } }))).toBeNull();
    expect(parseAdminDashboardResponse(response({ projects: { current: -1, previous: 1 } }))).toBeNull();
    expect(parseAdminDashboardResponse({ ...response(), period: { ...response().period, days: 14 } })).toBeNull();
    expect(parseAdminDashboardResponse(response({ period: { ...response().period, from: 'invalid' } }))).toBeNull();
  });

  it('returns null when current and previous counts and storage are zero', () => {
    const empty = response({
      users: { current: 0, previous: 0 },
      projects: { current: 0, previous: 0 },
      images: { current: 0, previous: 0 },
      jobs: { current: 0, previous: 0 },
      storageBytes: { current: 0, previous: 0 },
    });

    expect(parseAdminDashboardResponse(empty)).toBeNull();
  });

  it('keeps comparisons when current values are zero but the previous period had usage', () => {
    const dropped = response({
      users: { current: 0, previous: 10 },
      projects: { current: 0, previous: 4 },
      images: { current: 0, previous: 8 },
      jobs: { current: 0, previous: 2 },
      storageBytes: { current: 0, previous: 1024 },
    });

    const metrics = parseAdminDashboardResponse(dropped);
    expect(metrics).not.toBeNull();
    expect(metrics?.cards.find((card) => card.key === 'users')).toMatchObject({
      current: 0,
      previous: 10,
      direction: 'down',
    });
  });

  it('computes deltas directly', () => {
    expect(toAdminDashboardDelta(10, 0)).toEqual({ delta: 10, deltaPercent: null, direction: 'up' });
    expect(toAdminDashboardDelta(4, 5)).toEqual({ delta: -1, deltaPercent: -20, direction: 'down' });
    expect(toAdminDashboardDelta(5, 5)).toEqual({ delta: 0, deltaPercent: 0, direction: 'flat' });
  });
});
