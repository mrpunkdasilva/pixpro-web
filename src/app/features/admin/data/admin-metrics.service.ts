import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env';
import { firstValueFrom } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { parseAdminMetrics } from './admin-metrics.parser';
import type { AdminMetrics, AdminMetricsError, AdminMetricsPeriodDays } from './admin-metrics.models';

@Injectable({ providedIn: 'root' })
export class AdminMetricsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/admin/metrics`;

  metrics(days: AdminMetricsPeriodDays = 30): Promise<AdminMetrics> {
    return firstValueFrom(
      this.http.get<unknown>(this.url, { params: { period: String(days) } }).pipe(
        map((response) => {
          const metrics = parseAdminMetrics(response);
          if (!metrics) throw new Error('admin_metrics_unavailable');
          return metrics;
        }),
        catchError((error: unknown) => {
          throw new Error(this.toError(error));
        }),
      ),
    );
  }

  private toError(error: unknown): AdminMetricsError {
    if (
      error instanceof Error &&
      (error.message === 'admin_metrics_access_denied' || error.message === 'admin_metrics_unavailable')
    ) {
      return error.message;
    }
    if (!(error instanceof HttpErrorResponse)) return 'admin_metrics_unavailable';
    if (error.status === 401 || error.status === 403) return 'admin_metrics_access_denied';
    return 'admin_metrics_unavailable';
  }
}
