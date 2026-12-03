import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { SessionService, type AuthUser } from '@core/auth';

const key = 'pixpro.session';
const profile = { id: 'u1', email: 'ana@example.test', name: 'Ana' };
const loginResponse = {
  user: { ...profile, roles: ['USER', 'ADMIN'] },
  accessToken: 'access',
  refreshToken: 'refresh',
};

describe('SessionService', () => {
  let http: HttpTestingController;
  const create = (): SessionService => TestBed.inject(SessionService);

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
    localStorage.clear();
  });

  async function login(service: SessionService, remember?: boolean): Promise<AuthUser> {
    const promise = service.login(profile.email, 'Senha1234', remember);
    http.expectOne('/api/auth/login').flush(loginResponse);
    return promise;
  }

  it('starts a real session, maps ADMIN and honors remember me', async () => {
    const service = create();
    expect(service.isAuthenticated()).toBe(false);
    expect(service.hasRole('admin')).toBe(false);
    expect(await login(service, true)).toEqual({ ...profile, role: 'admin' });
    expect(service.hasRole('admin')).toBe(true);
    expect(localStorage.getItem(key)).toContain('refresh');
    expect(sessionStorage.getItem(key)).toBeNull();
    service.updateName('Atualizado');
    expect(service.user()?.name).toBe('Atualizado');
    expect(localStorage.getItem(key)).toContain('Atualizado');
  });

  it('restores a temporary session in preference to the remembered one', () => {
    localStorage.setItem(key, JSON.stringify({ ...loginResponse, user: { ...profile, role: 'admin' } }));
    sessionStorage.setItem(key, JSON.stringify({ ...loginResponse, user: { ...profile, role: 'user' } }));
    const service = create();
    expect(service.user()?.role).toBe('user');
    expect(service.accessToken()).toBe('access');
  });

  it('ignores the obsolete mock session', () => {
    localStorage.setItem(key, JSON.stringify({ user: { ...profile, role: 'user' }, token: 'mock-access-token-u1' }));
    expect(create().isAuthenticated()).toBe(false);
  });

  it('starts clean if saved data cannot be read', () => {
    localStorage.setItem(key, 'broken');
    expect(create().user()).toBeNull();
    create().updateName('Unused');
  });

  it('shares one refresh and keeps both rotated tokens', async () => {
    const service = create();
    await login(service);
    const pending = Promise.all([firstValueFrom(service.refresh()), firstValueFrom(service.refresh())]);
    const request = http.expectOne('/api/auth/refresh');
    expect(request.request.body).toEqual({ refreshToken: 'refresh' });
    request.flush({ accessToken: 'new-access', refreshToken: 'new-refresh' });
    expect(await pending).toEqual(['new-access', 'new-access']);
    expect(sessionStorage.getItem(key)).toContain('new-refresh');
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('clears the session even when the API cannot confirm logout', async () => {
    const service = create();
    await login(service);
    const promise = expect(service.logout()).rejects.toMatchObject({ status: 503 });
    http.expectOne('/api/auth/logout').flush(null, { status: 503, statusText: 'Unavailable' });
    await promise;
    expect(service.user()).toBeNull();
    expect(sessionStorage.getItem(key)).toBeNull();
    await service.logout();
    await expect(firstValueFrom(service.refresh())).rejects.toThrow('session_expired');
  });

  it('clears the session locally without calling logout', async () => {
    const service = create();
    await login(service);

    service.clearSession();

    expect(service.isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem(key)).toBeNull();
    http.expectNone('/api/auth/logout');
  });

  it('does not restore a session that logged out during refresh', async () => {
    const service = create();
    await login(service);
    const rotated = expect(firstValueFrom(service.refresh())).rejects.toThrow('session_changed');
    const refresh = http.expectOne('/api/auth/refresh');
    const logout = service.logout();
    http.expectOne('/api/auth/logout').flush(null);
    await logout;
    refresh.flush({ accessToken: 'late', refreshToken: 'late' });
    await rotated;
    expect(service.isAuthenticated()).toBe(false);
  });

  it('ends a local session after password reset', async () => {
    const service = create();
    await login(service);
    const reset = service.resetPassword('reset', 'NovaSenha123');
    http.expectOne('/api/auth/reset-password').flush(null, { status: 204, statusText: 'No Content' });
    await reset;
    expect(service.isAuthenticated()).toBe(false);
  });
});
