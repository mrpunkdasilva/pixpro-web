import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { LoginComponent } from '@features/auth/pages/login';
import { SessionService } from '@core/auth';

describe('LoginComponent', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let component: LoginComponent;
  let session: SessionService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [provideHttpClient(), provideRouter([]), provideTranslateService({ fallbackLang: 'pt-BR' })],
    }).compileComponents();

    session = TestBed.inject(SessionService);
    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => localStorage.clear());

  it('creates the form with email, password and remember controls', () => {
    expect(component.form.controls.email).toBeTruthy();
    expect(component.form.controls.password).toBeTruthy();
    expect(component.form.controls.remember).toBeTruthy();
  });

  it('marks all controls touched and skips login when invalid', async () => {
    const spy = jest.spyOn(session, 'login');

    await component.submit();

    expect(spy).not.toHaveBeenCalled();
    expect(component.form.controls.email.touched).toBe(true);
    expect(component.pending()).toBe(false);
  });

  it('logs in with valid credentials and navigates to the returnUrl', async () => {
    const loginSpy = jest.spyOn(session, 'login').mockResolvedValue({
      id: 'u-1',
      email: 'user@pixpro.app',
      name: 'Maria Silva',
      role: 'user',
    });
    const navigateSpy = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    component.form.setValue({ email: 'user@pixpro.app', password: 'PixPro123!', remember: false });
    await component.submit();

    expect(loginSpy).toHaveBeenCalledWith('user@pixpro.app', 'PixPro123!', false);
    expect(navigateSpy).toHaveBeenCalledWith('/dashboard');
    expect(component.errorKey()).toBeNull();
  });

  it('shows an error alert on invalid credentials', async () => {
    jest.spyOn(session, 'login').mockRejectedValue(new HttpErrorResponse({ status: 401 }));

    component.form.setValue({ email: 'x@y.z', password: 'wrongpass', remember: false });
    await component.submit();
    fixture.detectChanges();

    expect(component.errorKey()).toBe('auth.login.invalidCredentials');
    expect(fixture.nativeElement.querySelector('ds-alert')).toBeTruthy();
  });

  it('maps unknown failures to the generic error key', async () => {
    jest.spyOn(session, 'login').mockRejectedValue(new Error('boom'));

    component.form.setValue({ email: 'x@y.z', password: 'whatever1', remember: false });
    await component.submit();

    expect(component.errorKey()).toBe('auth.errors.generic');
  });

  it('returns validation keys only for touched invalid fields', () => {
    expect(component.fieldError('email')).toBe('');

    component.form.controls.email.markAsTouched();
    expect(component.fieldError('email')).toBe('auth.validation.required');

    component.form.controls.email.setValue('not-an-email');
    expect(component.fieldError('email')).toBe('auth.validation.email');

    component.form.controls.email.setValue('a@b.co');
    expect(component.fieldError('email')).toBe('');
  });
});
