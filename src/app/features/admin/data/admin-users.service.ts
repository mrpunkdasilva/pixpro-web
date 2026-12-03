import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env';
import { firstValueFrom } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import type {
  ManagedAuditPage,
  ManagedRole,
  ManagedStatus,
  ManagedUser,
  ManagedUserError,
  ManagedUserQuery,
  ManagedUsersPage,
} from './admin-users.models';
import {
  parseManagedAuditPage,
  parseManagedUser,
  parseManagedUsersPage,
  toManagedRolePayload,
  toManagedStatusPayload,
} from './admin-users.parser';

const MANAGED_USER_ERRORS: ManagedUserError[] = [
  'admin_users_access_denied',
  'admin_users_unavailable',
  'admin_users_not_found',
  'admin_users_self_action',
  'admin_users_self_deactivation',
];

@Injectable({ providedIn: 'root' })
export class AdminUsersService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/admin/users`;

  list(query: ManagedUserQuery = {}): Promise<ManagedUsersPage> {
    const params: Record<string, string> = {
      page: String(query.page ?? 1),
      limit: String(query.limit ?? 10),
    };
    const search = query.search?.trim();
    if (search) params['search'] = search;
    if (query.role && query.role !== 'all') params['role'] = toManagedRolePayload(query.role);
    if (query.status && query.status !== 'all') {
      params['status'] = toManagedStatusPayload(query.status);
    }

    return firstValueFrom(
      this.http.get<unknown>(this.url, { params }).pipe(
        map((response) => {
          const page = parseManagedUsersPage(response);
          if (!page) throw new Error('admin_users_unavailable');
          return page;
        }),
        catchError((error: unknown) => {
          throw new Error(this.toError(error));
        }),
      ),
    );
  }

  changeRole(id: string, role: ManagedRole): Promise<ManagedUser> {
    return firstValueFrom(
      this.http
        .patch<unknown>(`${this.url}/${encodeURIComponent(id)}`, {
          role: toManagedRolePayload(role),
        })
        .pipe(
          map((response) => this.parseUser(response)),
          catchError((error: unknown) => {
            throw new Error(this.toError(error));
          }),
        ),
    );
  }

  setStatus(id: string, status: ManagedStatus): Promise<ManagedUser> {
    return firstValueFrom(
      this.http
        .patch<unknown>(`${this.url}/${encodeURIComponent(id)}`, {
          status: toManagedStatusPayload(status),
        })
        .pipe(
          map((response) => this.parseUser(response)),
          catchError((error: unknown) => {
            throw new Error(this.toError(error));
          }),
        ),
    );
  }

  deleteUser(id: string): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${this.url}/${encodeURIComponent(id)}`).pipe(
        map(() => undefined),
        catchError((error: unknown) => {
          throw new Error(this.toError(error));
        }),
      ),
    );
  }

  requestPasswordReset(id: string): Promise<void> {
    return firstValueFrom(
      this.http.post<void>(`${this.url}/${encodeURIComponent(id)}/reset-password`, null).pipe(
        map(() => undefined),
        catchError((error: unknown) => {
          throw new Error(this.toError(error));
        }),
      ),
    );
  }

  listAudit(id: string, page = 1, limit = 5): Promise<ManagedAuditPage> {
    return firstValueFrom(
      this.http
        .get<unknown>(`${this.url}/${encodeURIComponent(id)}/audit`, {
          params: { page: String(page), limit: String(limit) },
        })
        .pipe(
          map((response) => {
            const result = parseManagedAuditPage(response);
            if (!result) throw new Error('admin_users_unavailable');
            return result;
          }),
          catchError((error: unknown) => {
            throw new Error(this.toError(error));
          }),
        ),
    );
  }

  private parseUser(response: unknown): ManagedUser {
    const user = parseManagedUser(response);
    if (!user) throw new Error('admin_users_unavailable');
    return user;
  }

  private toError(error: unknown): ManagedUserError {
    if (error instanceof Error && MANAGED_USER_ERRORS.includes(error.message as ManagedUserError)) {
      return error.message as ManagedUserError;
    }

    if (!(error instanceof HttpErrorResponse)) return 'admin_users_unavailable';
    if (error.status === 401 || error.status === 403) return 'admin_users_access_denied';
    if (error.status === 404) return 'admin_users_not_found';

    const body = error.error;
    if (error.status === 409) {
      return typeof body === 'object' &&
        body !== null &&
        'code' in body &&
        (body as { code: unknown }).code === 'admin_user_self_action_forbidden'
        ? 'admin_users_self_action'
        : 'admin_users_unavailable';
    }

    const message =
      typeof body === 'object' && body !== null && 'message' in body
        ? String((body as { message: unknown }).message)
        : '';
    if (error.status === 400 && message.toLowerCase().includes('self')) {
      return 'admin_users_self_deactivation';
    }
    return 'admin_users_unavailable';
  }
}
