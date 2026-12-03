import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { AdminDashboardComponent } from '@features/admin/pages/admin-dashboard';
import type { AdminDashboardApiResponse, AdminDashboardMetrics } from '@features/admin/data';
import { AdminDashboardService, parseAdminDashboardResponse } from '@features/admin/data';

const GIGABYTE = 1024 * 1024 * 1024;

const response: AdminDashboardApiResponse = {
  period: {
    days: 30,
    from: '2026-01-01T00:00:00.000Z',
    to: '2026-01-30T23:59:59.999Z',
    previousFrom: '2025-12-02T00:00:00.000Z',
    previousTo: '2025-12-31T23:59:59.999Z',
  },
  users: { current: 42, previous: 31 },
  projects: { current: 6, previous: 6 },
  images: { current: 120, previous: 80 },
  jobs: { current: 17, previous: 23 },
  storageBytes: { current: 1.5 * GIGABYTE, previous: 0.5 * GIGABYTE },
  errorRate: { current: 2.5, previous: 5 },
  jobFailureRate: { current: 1.2, previous: 3.6 },
};

const metrics = parseAdminDashboardResponse(response) as AdminDashboardMetrics;

const dashboardStub = {
  dashboard: jest.fn(),
};

const render = async (fixture: ComponentFixture<AdminDashboardComponent>): Promise<void> => {
  fixture.detectChanges();
  await Promise.resolve();
  await Promise.resolve();
  fixture.detectChanges();
};

describe('AdminDashboardComponent', () => {
  let fixture: ComponentFixture<AdminDashboardComponent>;
  let component: AdminDashboardComponent;

  beforeEach(async () => {
    jest.clearAllMocks();
    dashboardStub.dashboard.mockResolvedValue(metrics);

    await TestBed.configureTestingModule({
      imports: [AdminDashboardComponent],
      providers: [
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
        { provide: AdminDashboardService, useValue: dashboardStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminDashboardComponent);
    component = fixture.componentInstance;
    await render(fixture);
  });

  it('loads the default 30-day dashboard', () => {
    expect(dashboardStub.dashboard).toHaveBeenCalledTimes(1);
    expect(dashboardStub.dashboard).toHaveBeenCalledWith(30);
    expect(component.period()).toBe(30);
    expect(component.loading()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('app.admin.dashboard.title');
    expect(fixture.nativeElement.textContent).toContain('app.admin.dashboard.subtitle');
  });

  it('requests one dashboard per period change', async () => {
    component.periodControl.setValue('7');
    await render(fixture);
    expect(dashboardStub.dashboard).toHaveBeenCalledTimes(2);
    expect(dashboardStub.dashboard).toHaveBeenLastCalledWith(7);
    expect(component.period()).toBe(7);

    component.periodControl.setValue('90');
    await render(fixture);
    expect(dashboardStub.dashboard).toHaveBeenCalledTimes(3);
    expect(dashboardStub.dashboard).toHaveBeenLastCalledWith(90);
    expect(component.period()).toBe(90);
  });

  it('renders all seven aggregated values, previous values and comparisons', () => {
    const text = fixture.nativeElement.textContent as string;

    expect(fixture.nativeElement.querySelectorAll('ds-card')).toHaveLength(8);
    expect(text).toContain('app.admin.dashboard.cards.users.label');
    expect(text).toContain('app.admin.dashboard.cards.projects.label');
    expect(text).toContain('app.admin.dashboard.cards.images.label');
    expect(text).toContain('app.admin.dashboard.cards.jobs.label');
    expect(text).toContain('app.admin.dashboard.cards.storageBytes.label');
    expect(text).toContain('app.admin.dashboard.cards.errorRate.label');
    expect(text).toContain('app.admin.dashboard.cards.jobFailureRate.label');
    expect(text).toContain('42');
    expect(text).toContain('31');
    expect(text).toContain('6');
    expect(text).toContain('120');
    expect(text).toContain('17');
    expect(text).toContain('23');
    expect(text).toContain('1.5');
    expect(text).toContain('0.5');
    expect(text).toContain('2.5');
    expect(text).toContain('1.2');
    expect(text).toContain('app.admin.dashboard.previous');
    expect(text).toContain('app.admin.dashboard.comparison.upDetail');
    expect(text).toContain('app.admin.dashboard.comparison.downDetail');
    expect(text).toContain('app.admin.dashboard.units.percent');
    expect(text).toContain('app.admin.dashboard.units.gigabytes');
  });

  it('exposes direction in comparison badges for assistive technology', () => {
    const badges = fixture.nativeElement.querySelectorAll('ds-badge') as NodeListOf<HTMLElement>;

    expect(badges).toHaveLength(7);
    expect(badges[0].textContent).toContain('app.admin.dashboard.comparison.up');
    expect(badges[0].querySelector('[aria-label]')?.getAttribute('aria-label')).toContain(
      'app.admin.dashboard.comparison.up',
    );
    expect(badges[3].textContent).toContain('app.admin.dashboard.comparison.down');
    expect(badges[3].querySelector('[aria-label]')?.getAttribute('aria-label')).toContain(
      'app.admin.dashboard.comparison.down',
    );
    expect(badges[1].textContent).toContain('app.admin.dashboard.comparison.flat');
  });

  it('renders a baseline-free comparison when the previous value is zero', async () => {
    const noBaselineMetrics = parseAdminDashboardResponse({
      ...response,
      users: { current: 5, previous: 0 },
    }) as AdminDashboardMetrics;
    dashboardStub.dashboard.mockResolvedValueOnce(noBaselineMetrics);

    await component.load(7);
    fixture.detectChanges();

    const usersCard = Array.from(fixture.nativeElement.querySelectorAll('ds-card') as NodeListOf<HTMLElement>).find(
      (card) => card.textContent?.includes('app.admin.dashboard.cards.users.label'),
    );
    expect(usersCard?.textContent).toContain('app.admin.dashboard.comparison.noBaseline');
    expect(usersCard?.textContent).not.toContain('app.admin.dashboard.comparison.upDetail');
  });

  it('shows a loading skeleton while a request is pending', async () => {
    let release!: (value: AdminDashboardMetrics) => void;
    dashboardStub.dashboard.mockReturnValueOnce(
      new Promise<AdminDashboardMetrics>((resolve) => {
        release = resolve;
      }),
    );

    const pending = component.load(7);
    fixture.detectChanges();
    expect(component.loading()).toBe(true);
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain(
      'app.admin.dashboard.loading',
    );
    expect(fixture.nativeElement.querySelectorAll('ds-skeleton')).toHaveLength(21);

    release(metrics);
    await pending;
    fixture.detectChanges();
    expect(component.loading()).toBe(false);
    expect(fixture.nativeElement.querySelectorAll('ds-skeleton')).toHaveLength(0);
  });

  it('shows the empty state when the API returns no usage', async () => {
    dashboardStub.dashboard.mockResolvedValueOnce(null);

    await component.load();
    fixture.detectChanges();

    expect(component.empty()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('app.admin.dashboard.empty.title');
    expect(fixture.nativeElement.textContent).toContain('app.admin.dashboard.empty.message');
    expect(fixture.nativeElement.textContent).toContain('app.admin.dashboard.empty.retry');
    expect(fixture.nativeElement.textContent).not.toContain('app.admin.dashboard.cards.users.label');
  });

  it('shows accessible errors and retries with the selected period', async () => {
    dashboardStub.dashboard.mockRejectedValueOnce(new Error('boom'));

    await component.load();
    fixture.detectChanges();

    expect(component.error()).toBe('admin_dashboard_unavailable');
    expect(fixture.nativeElement.querySelector('ds-alert')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('app.admin.dashboard.error.title');
    expect(fixture.nativeElement.textContent).toContain('app.admin.dashboard.error.admin_dashboard_unavailable');
    expect(fixture.nativeElement.textContent).toContain('app.admin.dashboard.error.retry');

    dashboardStub.dashboard.mockRejectedValueOnce(new Error('admin_dashboard_access_denied'));
    await component.load();
    fixture.detectChanges();
    expect(component.error()).toBe('admin_dashboard_access_denied');
    expect(component.errorMessageKey()).toBe('app.admin.dashboard.error.admin_dashboard_access_denied');

    dashboardStub.dashboard.mockResolvedValueOnce(metrics);
    component.retry();
    await render(fixture);
    expect(dashboardStub.dashboard).toHaveBeenLastCalledWith(30);
    expect(component.error()).toBeNull();
  });

  it('uses semantic headings and a labelled, keyboard-accessible selector', () => {
    const select = fixture.nativeElement.querySelector('#admin-dashboard-period') as HTMLSelectElement;
    const label = fixture.nativeElement.querySelector('label[for="admin-dashboard-period"]') as HTMLLabelElement;

    expect(fixture.nativeElement.querySelector('h1')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('h2')).toBeTruthy();
    expect(select.tagName).toBe('SELECT');
    expect(select.options).toHaveLength(3);
    expect(select.options[0].value).toBe('7');
    expect(select.options[2].value).toBe('90');
    expect(label.textContent).toContain('app.admin.dashboard.period.label');
  });
});
