import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';

import { AdminMetricsService, parseAdminMetrics } from '@features/admin/data';

const URL = `${environment.apiUrl}/admin/metrics`;

const payload = {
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

describe('AdminMetricsService', () => {
  let service: AdminMetricsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdminMetricsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the flat admin metrics payload', async () => {
    const pending = service.metrics();
    const request = http.expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL);

    expect(request.request.params.get('period')).toBe('30');
    request.flush(payload);

    expect(await pending).toEqual({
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
        from: payload.period.from,
        to: payload.period.to,
        previousFrom: undefined,
        previousTo: undefined,
      },
    });
  });

  it('sends the selected period to the API', async () => {
    for (const days of [7, 30, 90] as const) {
      const pending = service.metrics(days);
      const request = http.expectOne((candidate) => candidate.method === 'GET' && candidate.url === URL);
      expect(request.request.params.get('period')).toBe(String(days));
      request.flush({ ...payload, period: { ...payload.period, days } });
      await pending;
    }
  });

  it('rejects malformed payloads with the unavailable error', async () => {
    const pending = service.metrics();
    http.expectOne((candidate) => candidate.url === URL).flush({ items: [] });
    await expect(pending).rejects.toThrow('admin_metrics_unavailable');
  });

  it('maps HTTP errors to stable reasons', async () => {
    for (const [status, reason] of [
      [401, 'admin_metrics_access_denied'],
      [403, 'admin_metrics_access_denied'],
      [503, 'admin_metrics_unavailable'],
      [500, 'admin_metrics_unavailable'],
    ] as const) {
      const pending = service.metrics();
      http.expectOne((candidate) => candidate.url === URL).flush('error', { status, statusText: 'Error' });
      await expect(pending).rejects.toThrow(reason);
    }
  });
});

describe('admin-metrics.parser', () => {
  it('accepts period metadata and numeric values', () => {
    expect(parseAdminMetrics(payload)).toMatchObject({
      totalUsers: 120,
      jobsToday: 27,
      period: { days: 30 },
    });
    expect(parseAdminMetrics({ ...payload, period: 7 })?.period.days).toBe(7);
    expect(parseAdminMetrics({ ...payload, period: undefined, periodDays: 90 })?.period.days).toBe(90);
  });

  it('rejects malformed values and invalid periods', () => {
    expect(parseAdminMetrics(null)).toBeNull();
    expect(parseAdminMetrics({ ...payload, totalUsers: -1 })).toBeNull();
    expect(parseAdminMetrics({ ...payload, failureRate: '4.5' })).toBeNull();
    expect(parseAdminMetrics({ ...payload, period: { days: 14 } })).toBeNull();
    expect(parseAdminMetrics({ ...payload, period: { days: 30, from: 'invalid' } })).toBeNull();
  });
});
