import { HttpErrorResponse, type HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { environment } from '@env';
import { catchError, of, switchMap, tap, throwError } from 'rxjs';

import { SessionService } from '../auth';

const publicEndpoints = new Set([
  'auth/login',
  'auth/register',
  'auth/refresh',
  'auth/forgot-password',
  'auth/reset-password',
]);

const expectedUnauthorizedCodes = new Set(['invalid_current_password', 'invalid_password']);

function storeRequestId(id: string | null): void {
  if (!id) return;
  try {
    sessionStorage.setItem('last_correlation_id', id);
  } catch {
    // O armazenamento de diagnóstico é opcional.
  }
}

export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const prefix = `${environment.apiUrl}/`;
  if (!req.url.startsWith(prefix)) return next(req);

  const session = inject(SessionService);
  const router = inject(Router);
  const isPublic = publicEndpoints.has(req.url.slice(prefix.length));
  const token = isPublic ? null : session.accessToken();
  const revision = session.revision;
  const withToken = (value: string): typeof req => req.clone({ setHeaders: { Authorization: `Bearer ${value}` } });

  return next(token ? withToken(token) : req).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || !token || revision !== session.revision) {
        return throwError(() => error);
      }

      const code = error.error?.['code'];
      if (typeof code === 'string' && expectedUnauthorizedCodes.has(code)) {
        return throwError(() => error);
      }

      const current = session.accessToken();
      const refresh = current && current !== token ? of(current) : session.refresh();
      return refresh.pipe(
        catchError((refreshError: unknown) => {
          if (!session.isAuthenticated() && req.url !== `${prefix}auth/logout`) {
            void router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
          }
          return throwError(() => refreshError);
        }),
        switchMap((newToken) => next(withToken(newToken))),
      );
    }),
    tap({
      next: (event) => {
        if (event instanceof HttpResponse) storeRequestId(event.headers.get('x-request-id'));
      },
      error: (error: unknown) => {
        if (error instanceof HttpErrorResponse) storeRequestId(error.headers.get('x-request-id'));
      },
    }),
  );
};
