import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { AuthService } from '@core/auth/auth.service';

describe('AuthService HTTP contract', () => {
  it('sends the payload expected by each auth endpoint', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const auth = TestBed.inject(AuthService);
    const http = TestBed.inject(HttpTestingController);
    const account = { name: 'Ana', email: 'ana@example.test', password: 'Senha1234' };
    const { email, password } = account;
    const payloads = [
      ['register', auth.register(account), account],
      ['login', auth.login(email, password), { email, password }],
      ['refresh', auth.refresh('old'), { refreshToken: 'old' }],
      ['logout', auth.logout(), null],
      ['forgot-password', auth.requestPasswordReset(email), { email }],
      ['reset-password', auth.resetPassword('reset', password), { token: 'reset', newPassword: password }],
    ] as const;
    for (const [path, response, body] of payloads) {
      const result = firstValueFrom<unknown>(response);
      const request = http.expectOne(`/api/auth/${path}`);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual(body);
      request.flush(null);
      await result;
    }
    http.verify();
  });
});
