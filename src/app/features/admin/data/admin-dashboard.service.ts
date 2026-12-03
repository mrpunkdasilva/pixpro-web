import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env';
import { firstValueFrom } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { parseAdminDashboardResponse } from './admin-dashboard.parser';
import type { AdminDashboardMetrics, AdminPeriodDays } from './admin-dashboard.models';

@Injectable({ providedIn: 'root' })
export class AdminDashboardService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/admin/metrics`;

  dashboard(days: AdminPeriodDays = 30): Promise<AdminDashboardMetrics | null> {
    return firstValueFrom(
      this.http.get<unknown>(this.url, { params: { period: String(days) } }).pipe(
        map((response) => parseAdminDashboardResponse(response)),
        catchError((error: unknown) => {
          const status = error instanceof HttpErrorResponse ? error.status : 0;
          const reason =
            status === 401 || status === 403 ? 'admin_dashboard_access_denied' : 'admin_dashboard_unavailable';
          throw new Error(reason);
        }),
      ),
    );
  }
}
