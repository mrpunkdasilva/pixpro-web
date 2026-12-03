import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '@core/auth';
import { apiInterceptor } from '@core/interceptors/api.interceptor';

describe('apiInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let router: Router;
  const unauthorized = { status: 401, statusText: 'Unauthorized' };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    sessionStorage.setItem(
      'pixpro.session',
      JSON.stringify({
        user: { id: 'u1', email: 'ana@example.test', name: 'Ana', role: 'user' },
        accessToken: 'access',
        refreshToken: 'refresh',
      }),
    );
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([apiInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
    localStorage.clear();
  });

  it('adds Bearer to protected API calls and reads X-Request-Id', async () => {
    const result = firstValueFrom(client.get('/api/users/u1'));
    const request = http.expectOne('/api/users/u1');
    expect(request.request.headers.get('Authorization')).toBe('Bearer access');
    request.flush({ id: 'u1' }, { headers: { 'X-Request-Id': 'id-1' } });
    await expect(result).resolves.toEqual({ id: 'u1' });
    expect(sessionStorage.getItem('last_correlation_id')).toBe('id-1');
  });

  it.each(['/api/auth/login', '/api/auth/refresh', '/api-other', '/assets/i18n/en.json'])(
    'leaves %s unauthenticated and does not refresh after a 401',
    async (url) => {
      const result = expect(firstValueFrom(client.get(url))).rejects.toMatchObject({ status: 401 });
      const request = http.expectOne(url);
      expect(request.request.headers.has('Authorization')).toBe(false);
      request.flush(null, unauthorized);
      await result;
    },
  );

  it.each(['invalid_current_password', 'invalid_password'])(
    'rethrows the expected 401 %s without refreshing or navigating',
    async (code) => {
      const navigate = jest.spyOn(router, 'navigate').mockResolvedValue(true);
      const session = TestBed.inject(SessionService);
      const result = expect(
        firstValueFrom(client.post('/api/users/me/change-password', { currentPassword: 'wrong' })),
      ).rejects.toMatchObject({ status: 401 });
      const request = http.expectOne('/api/users/me/change-password');
      request.flush({ code, message: 'Credenciais inválidas.' }, unauthorized);
      await result;

      expect(http.match('/api/auth/refresh')).toHaveLength(0);
      expect(navigate).not.toHaveBeenCalled();
      expect(session.isAuthenticated()).toBe(true);
    },
  );

  it('uses one refresh for simultaneous 401s and retries both requests', async () => {
    const urls = ['/api/users/u1', '/api/users/u2'];
    const result = Promise.all(urls.map((url) => firstValueFrom(client.get(url))));
    for (const url of urls) http.expectOne(url).flush(null, unauthorized);
    http.expectOne('/api/auth/refresh').flush({ accessToken: 'new', refreshToken: 'rotated' });
    for (const url of urls) {
      const retry = http.expectOne(url);
      expect(retry.request.headers.get('Authorization')).toBe('Bearer new');
      retry.flush({ ok: true });
    }
    await expect(result).resolves.toEqual([{ ok: true }, { ok: true }]);
  });

  it('fails every queued request and clears the session when refresh is rejected', async () => {
    const navigate = jest.spyOn(router, 'navigate').mockResolvedValue(true);
    const urls = ['/api/users/u1', '/api/users/u2'];
    const results = urls.map((url) => expect(firstValueFrom(client.get(url))).rejects.toMatchObject({ status: 401 }));
    for (const url of urls) http.expectOne(url).flush(null, unauthorized);
    http.expectOne('/api/auth/refresh').flush(null, { ...unauthorized, headers: { 'X-Request-Id': 'id-2' } });
    await Promise.all(results);
    expect(TestBed.inject(SessionService).isAuthenticated()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/' } });
    expect(sessionStorage.getItem('last_correlation_id')).toBe('id-2');
  });

  it('uses the rotated token for a late 401 without refreshing again', async () => {
    const first = firstValueFrom(client.get('/api/users/u1'));
    const second = firstValueFrom(client.get('/api/users/u2'));
    const delayed = http.expectOne('/api/users/u2');
    http.expectOne('/api/users/u1').flush(null, unauthorized);
    http.expectOne('/api/auth/refresh').flush({ accessToken: 'new', refreshToken: 'rotated' });
    http.expectOne('/api/users/u1').flush(null);
    delayed.flush(null, unauthorized);
    const retry = http.expectOne('/api/users/u2');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new');
    retry.flush(null);
    await Promise.all([first, second]);
  });
});
