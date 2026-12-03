import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env';
import { firstValueFrom } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import type { AdminAuditEntry, AdminAuditError, AdminAuditPage, AdminAuditQuery } from './admin-audit.models';
import { parseAdminAuditPage } from './admin-audit.parser';

@Injectable({ providedIn: 'root' })
export class AdminAuditService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/admin/audit`;

  list(query: AdminAuditQuery = {}): Promise<AdminAuditPage> {
    return firstValueFrom(
      this.http.get<unknown>(this.url, { params: this.toParams(query) }).pipe(
        map((response) => {
          const page = parseAdminAuditPage(response);
          if (!page) throw new Error('admin_audit_unavailable');
          return page;
        }),
        catchError((error: unknown) => {
          throw new Error(this.toError(error));
        }),
      ),
    );
  }

  async all(query: AdminAuditQuery = {}): Promise<AdminAuditEntry[]> {
    const first = await this.list({ ...query, page: 1, limit: 100 });
    const items = [...first.items];
    for (let page = 2; page <= first.totalPages; page += 1) {
      const result = await this.list({ ...query, page, limit: 100 });
      items.push(...result.items);
    }
    return items;
  }

  private toParams(query: AdminAuditQuery): Record<string, string> {
    const params: Record<string, string> = {
      page: String(query.page ?? 1),
      limit: String(query.limit ?? 10),
    };
    const actor = query.actor?.trim();
    const target = query.target?.trim();
    if (actor) params['actor'] = actor;
    if (query.action && query.action !== 'all') params['action'] = query.action;
    if (target) params['target'] = target;

    const from = this.toIso(query.from, false);
    const to = this.toIso(query.to, true);
    if (from) params['from'] = from;
    if (to) params['to'] = to;
    return params;
  }

  private toIso(value: string | undefined, endOfDay: boolean): string | undefined {
    const trimmed = value?.trim();
    if (!trimmed) return undefined;

    const date = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
      ? new Date(`${trimmed}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`)
      : new Date(trimmed);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }

  private toError(error: unknown): AdminAuditError {
    if (error instanceof Error && error.message.startsWith('admin_audit_')) {
      return error.message as AdminAuditError;
    }
    if (!(error instanceof HttpErrorResponse)) return 'admin_audit_unavailable';
    if (error.status === 401 || error.status === 403) return 'admin_audit_access_denied';
    return 'admin_audit_unavailable';
  }
}
