import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, type ActivatedRouteSnapshot, type RouterStateSnapshot } from '@angular/router';

import { authGuard, guestGuard, roleGuard } from '@core/guards';
import { SessionService } from '@core/auth';
import { SettingsService } from '@features/settings/data';
import { routes } from '../../../../src/app/app.routes';

const persistSession = (role: 'user' | 'admin'): void => {
  localStorage.setItem(
    'pixpro.session',
    JSON.stringify({
      user: {
        id: role === 'admin' ? 'u-2' : 'u-1',
        email: role === 'admin' ? 'admin@pixpro.app' : 'user@pixpro.app',
        name: 'Test',
        role,
      },
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    }),
  );
};

describe('route guards', () => {
  const state = (url = '/dashboard'): RouterStateSnapshot => ({ url, root: {} }) as RouterStateSnapshot;

  const route = (roles?: Array<'user' | 'admin'>): ActivatedRouteSnapshot =>
    ({ data: roles ? { roles } : {} }) as ActivatedRouteSnapshot;

  const run = <T>(
    guard: (r: ActivatedRouteSnapshot, s: RouterStateSnapshot) => T,
    routeSnapshot: ActivatedRouteSnapshot = route(),
    stateSnapshot: RouterStateSnapshot = state(),
  ): T => TestBed.runInInjectionContext(() => guard(routeSnapshot, stateSnapshot));

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideRouter([])] });
  });

  afterEach(() => localStorage.clear());

  describe('authGuard', () => {
    it('allows authenticated users', () => {
      persistSession('user');
      expect(TestBed.inject(SessionService).isAuthenticated()).toBe(true);
      expect(run(authGuard)).toBe(true);
    });

    it('redirects anonymous users to login preserving returnUrl', () => {
      const result = run(authGuard) as { toString(): string; queryParams: Record<string, string> };
      expect(result.toString()).toContain('/login');
      expect(result.queryParams['returnUrl']).toBe('/dashboard');
    });
  });

  describe('guestGuard', () => {
    it('allows anonymous users', () => {
      expect(run(guestGuard)).toBe(true);
    });

    it('redirects authenticated users to dashboard', () => {
      persistSession('user');
      const result = run(guestGuard) as { toString(): string };
      expect(result.toString()).toContain('/dashboard');
    });
  });

  describe('roleGuard', () => {
    it('redirects anonymous users to login', () => {
      const result = run(roleGuard, route(['admin']), state('/admin')) as { toString(): string };
      expect(result.toString()).toContain('/login');
    });

    it('allows users with the required role', () => {
      persistSession('admin');
      expect(run(roleGuard, route(['admin']), state('/admin'))).toBe(true);
    });

    it('denies users without the required role', () => {
      persistSession('user');
      const result = run(roleGuard, route(['admin']), state('/admin')) as { toString(): string };
      expect(result.toString()).toContain('/access-denied');
    });

    it('protects the admin dashboard through the guarded admin parent route', () => {
      const adminRoute = routes.find((entry) => entry.path === 'admin');
      expect(adminRoute?.canActivate).toEqual([authGuard, roleGuard]);
      expect(adminRoute?.data?.['roles']).toEqual(['admin']);

      const dashboardRoute = adminRoute?.children?.find((entry) => entry.path === 'dashboard');
      expect(dashboardRoute?.loadComponent).toBeDefined();

      persistSession('user');
      const result = run(roleGuard, route(['admin']), state('/admin/dashboard')) as { toString(): string };
      expect(result.toString()).toContain('/access-denied');
    });

    it('isolates settings state behind the authenticated settings route', () => {
      const settingsRoute = routes.find((entry) => entry.path === 'settings');
      expect(settingsRoute?.canActivate).toEqual([authGuard]);
      expect(settingsRoute?.providers).toEqual([SettingsService]);
    });

    it('allows any authenticated user when no roles are declared', () => {
      persistSession('user');
      expect(run(roleGuard, route(), state('/somewhere'))).toBe(true);
    });
  });
});
