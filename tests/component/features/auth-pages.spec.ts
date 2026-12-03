import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { RegisterComponent } from '@features/auth/pages/register';
import { ForgotPasswordComponent } from '@features/auth/pages/forgot-password';
import { ResetPasswordComponent } from '@features/auth/pages/reset-password';
import { SessionService } from '@core/auth';

const providers = [
  provideRouter([]),
  provideTranslateService({ fallbackLang: 'pt-BR' }),
  provideHttpClient(),
  { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
];

const routeWithToken = {
  provide: ActivatedRoute,
  useValue: { snapshot: { queryParamMap: convertToParamMap({ token: 'reset-token-abc' }) } },
};

describe('RegisterComponent', () => {
  let fixture: ComponentFixture<RegisterComponent>;
  let component: RegisterComponent;
  let session: SessionService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers,
    }).compileComponents();

    session = TestBed.inject(SessionService);
    fixture = TestBed.createComponent(RegisterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => localStorage.clear());

  it('renders the registration title inside an h1', () => {
    const h1 = fixture.nativeElement.querySelector('h1');

    expect(h1).toBeTruthy();
    expect(fixture.nativeElement.innerHTML).toContain('auth.register.title');
  });

  it('marks every field touched and skips the request when invalid', async () => {
    const spy = jest.spyOn(session, 'register');

    await component.submit();

    expect(spy).not.toHaveBeenCalled();
    expect(component.form.controls.email.touched).toBe(true);
    expect(component.form.controls.confirm.touched).toBe(true);
    expect(component.pending()).toBe(false);
  });

  it('registers and navigates to login when valid', async () => {
    const registerSpy = jest.spyOn(session, 'register').mockResolvedValue({
      id: 'u-9',
      email: 'ana@pixpro.dev',
      name: 'Ana',
      roles: ['USER'],
    });
    const navigateSpy = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    component.form.setValue({
      name: 'Ana',
      email: 'ana@pixpro.dev',
      password: 'Senha123!',
      confirm: 'Senha123!',
      terms: true,
    });
    await component.submit();

    expect(registerSpy).toHaveBeenCalledWith({ name: 'Ana', email: 'ana@pixpro.dev', password: 'Senha123!' });
    expect(navigateSpy).toHaveBeenCalledWith(['/login'], { queryParams: { registered: true } });
    expect(component.errorKey()).toBeNull();
    expect(component.pending()).toBe(false);
  });

  it('maps the email_taken rejection to its own error key', async () => {
    jest.spyOn(session, 'register').mockRejectedValue(new HttpErrorResponse({ status: 409 }));

    component.form.setValue({
      name: 'Ana',
      email: 'user@pixpro.app',
      password: 'Senha123!',
      confirm: 'Senha123!',
      terms: true,
    });
    await component.submit();
    fixture.detectChanges();

    expect(component.errorKey()).toBe('auth.register.emailTaken');
    expect(fixture.nativeElement.querySelector('ds-alert')).toBeTruthy();
  });

  it('reports a password mismatch on the confirm field once touched', () => {
    expect(component.fieldError('confirm')).toBe('');

    component.form.controls.password.setValue('Senha123!');
    component.form.controls.confirm.setValue('OutraSenha1');
    component.form.controls.confirm.markAsTouched();

    expect(component.fieldError('confirm')).toBe('auth.validation.passwordMismatch');
    component.form.controls.password.setValue('OutraSenha1');
    expect(component.fieldError('confirm')).toBe('');
  });

  it('validates the password policy and the maximum name length', () => {
    component.form.controls.password.setValue('SemNumeros');
    component.form.controls.password.markAsTouched();
    component.form.controls.name.setValue('a'.repeat(151));
    component.form.controls.name.markAsTouched();
    expect(component.fieldError('password')).toBe('auth.validation.passwordPattern');
    expect(component.fieldError('name')).toBe('auth.validation.maxLength');
  });
});

describe('ForgotPasswordComponent', () => {
  let fixture: ComponentFixture<ForgotPasswordComponent>;
  let component: ForgotPasswordComponent;
  let session: SessionService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ForgotPasswordComponent],
      providers,
    }).compileComponents();

    session = TestBed.inject(SessionService);
    fixture = TestBed.createComponent(ForgotPasswordComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders the recovery title inside an h1', () => {
    const h1 = fixture.nativeElement.querySelector('h1');

    expect(h1).toBeTruthy();
    expect(fixture.nativeElement.innerHTML).toContain('auth.forgot.title');
  });

  it('shows the success alert after a valid request', async () => {
    const spy = jest.spyOn(session, 'requestPasswordReset').mockResolvedValue();

    component.form.controls.email.setValue('ana@pixpro.dev');
    await component.submit();
    fixture.detectChanges();

    expect(spy).toHaveBeenCalledWith('ana@pixpro.dev');
    expect(component.success()).toBe(true);
    expect(component.submittedEmail()).toBe('ana@pixpro.dev');
    expect(fixture.nativeElement.querySelector('ds-alert')).toBeTruthy();
    expect(fixture.nativeElement.innerHTML).toContain('auth.forgot.successTitle');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });

  it('keeps the form and marks the email touched when invalid', async () => {
    const spy = jest.spyOn(session, 'requestPasswordReset');

    await component.submit();

    expect(spy).not.toHaveBeenCalled();
    expect(component.form.controls.email.touched).toBe(true);
    expect(component.success()).toBe(false);
    expect(component.fieldError('email')).toBe('auth.validation.required');
    component.form.controls.email.setValue('bad-address');
    expect(component.fieldError('email')).toBe('auth.validation.email');
  });

  it('keeps recovery available after rate limiting', async () => {
    jest.spyOn(session, 'requestPasswordReset').mockRejectedValue(new HttpErrorResponse({ status: 429 }));
    component.form.controls.email.setValue('ana@pixpro.dev');
    await component.submit();
    expect(component.errorKey()).toBe('auth.errors.rateLimited');
    expect(component.success()).toBe(false);
    expect(component.pending()).toBe(false);
  });
});

describe('ResetPasswordComponent without token', () => {
  let fixture: ComponentFixture<ResetPasswordComponent>;
  let component: ResetPasswordComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ResetPasswordComponent],
      providers,
    }).compileComponents();

    fixture = TestBed.createComponent(ResetPasswordComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows the invalid-token alert instead of the form', () => {
    expect(component.token()).toBeNull();
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(fixture.nativeElement.querySelector('h1')).toBeNull();

    const alert = fixture.nativeElement.querySelector('ds-alert');
    expect(alert).toBeTruthy();
    expect(fixture.nativeElement.innerHTML).toContain('auth.reset.invalidTokenTitle');
  });
});

describe('ResetPasswordComponent with token', () => {
  let fixture: ComponentFixture<ResetPasswordComponent>;
  let component: ResetPasswordComponent;
  let session: SessionService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ResetPasswordComponent],
      providers: [providers[0], providers[1], providers[2], routeWithToken],
    }).compileComponents();

    session = TestBed.inject(SessionService);
    fixture = TestBed.createComponent(ResetPasswordComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders the reset form when a token is present', () => {
    expect(component.token()).toBe('reset-token-abc');
    expect(fixture.nativeElement.querySelector('h1')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('form')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('ds-alert')).toBeNull();
  });

  it('resets the password with the token and navigates to login', async () => {
    const resetSpy = jest.spyOn(session, 'resetPassword').mockResolvedValue();
    const navigateSpy = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    component.form.setValue({ password: 'Senha123!', confirm: 'Senha123!' });
    await component.submit();

    expect(resetSpy).toHaveBeenCalledWith('reset-token-abc', 'Senha123!');
    expect(navigateSpy).toHaveBeenCalledWith('/login');
    expect(component.errorKey()).toBeNull();
  });

  it('maps reset failures to the generic error key', async () => {
    jest.spyOn(session, 'resetPassword').mockRejectedValue(new Error('boom'));

    component.form.setValue({ password: 'Senha123!', confirm: 'Senha123!' });
    await component.submit();
    fixture.detectChanges();

    expect(component.errorKey()).toBe('auth.errors.generic');
    expect(fixture.nativeElement.querySelector('ds-alert')).toBeTruthy();
  });

  it('shows a specific message for an expired or already used token', async () => {
    jest.spyOn(session, 'resetPassword').mockRejectedValue(new HttpErrorResponse({ status: 400 }));
    component.form.setValue({ password: 'Senha123!', confirm: 'Senha123!' });
    await component.submit();
    expect(component.errorKey()).toBe('auth.reset.invalidTokenBody');
  });

  it('marks the fields touched and skips the request when invalid', async () => {
    const spy = jest.spyOn(session, 'resetPassword');

    await component.submit();

    expect(spy).not.toHaveBeenCalled();
    expect(component.form.controls.password.touched).toBe(true);
  });
});
