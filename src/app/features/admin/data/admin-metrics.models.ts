export type AdminMetricsPeriodDays = 7 | 30 | 90;

export interface AdminMetricsPeriod {
  days: AdminMetricsPeriodDays;
  from?: string;
  to?: string;
  previousFrom?: string;
  previousTo?: string;
}

export interface AdminMetrics {
  totalUsers: number;
  activeUsers: number;
  projects: number;
  images: number;
  storageBytes: number;
  jobsToday: number;
  failureRate: number;
  averageProcessingTimeSeconds: number;
  period: AdminMetricsPeriod;
}

export type AdminMetricsError = 'admin_metrics_access_denied' | 'admin_metrics_unavailable';
