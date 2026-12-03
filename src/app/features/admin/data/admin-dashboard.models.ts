export type AdminPeriodDays = 7 | 30 | 90;

export interface AdminDashboardPeriod {
  days: AdminPeriodDays;
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
}

export interface AdminDashboardValue {
  current: number;
  previous: number;
}

export interface AdminDashboardApiResponse {
  period: AdminDashboardPeriod;
  users: AdminDashboardValue;
  projects: AdminDashboardValue;
  images: AdminDashboardValue;
  jobs: AdminDashboardValue;
  storageBytes: AdminDashboardValue;
  errorRate: AdminDashboardValue;
  jobFailureRate: AdminDashboardValue;
}

export type AdminDashboardMetricKey =
  'users' | 'projects' | 'images' | 'jobs' | 'storageBytes' | 'errorRate' | 'jobFailureRate';

export const ADMIN_DASHBOARD_RATE_KEYS: ReadonlySet<AdminDashboardMetricKey> = new Set(['errorRate', 'jobFailureRate']);

export type AdminDashboardDeltaDirection = 'up' | 'down' | 'flat';

export interface AdminDashboardDelta {
  delta: number;
  deltaPercent: number | null;
  direction: AdminDashboardDeltaDirection;
}

export interface AdminDashboardComparison extends AdminDashboardValue, AdminDashboardDelta {
  key: AdminDashboardMetricKey;
}

export interface AdminDashboardMetrics {
  period: AdminDashboardPeriod;
  cards: AdminDashboardComparison[];
}

export type AdminDashboardError = 'admin_dashboard_access_denied' | 'admin_dashboard_unavailable';
