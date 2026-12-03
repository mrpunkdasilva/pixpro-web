import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';

import { SessionService } from '@core/auth';
import { LanguageService } from '@core/i18n';
import { SettingsService, type Preferences, type SettingsError, type UserProfile } from '@features/settings/data';

const profile: UserProfile = {
  id: 'u-1',
  name: 'Maria Silva',
  email: 'user@pixpro.app',
  role: 'admin',
  bio: 'Bio',
  company: 'Studio',
  timezone: 'America/Sao_Paulo',
  createdAt: '2026-01-01T10:00:00.000Z',
};

const apiPreferences: Preferences = {
  language: 'en',
  theme: 'dark',
  emailNotifications: true,
  processingNotifications: true,
  productUpdates: false,
};

const profileInput = {
  name: '  Maria Souza  ',
  email: '  maria@pixpro.app ',
  bio: '  Bio nova  ',
  company: '  Novo Studio  ',
  timezone: 'Europe/Lisbon',
};

const unauthorized = { status: 401, statusText: 'Unauthorized' };

describe('SettingsService', () => {
  let http: HttpTestingController;
  let session: SessionService;
  let language: LanguageService;
  let clearSession: jest.SpyInstance;
  let logout: jest.SpyInstance;

  const create = (): SettingsService => TestBed.inject(SettingsService);
  const flushInitial = async (): Promise<void> => {
    http.expectOne('/api/users/me').flush(profile);
    http.expectOne('/api/users/me/preferences').flush(apiPreferences);
    await Promise.resolve();
    await Promise.resolve();
  };

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    localStorage.setItem('pixpro.lang', 'pt-BR');
    localStorage.setItem(
      'pixpro.session',
      JSON.stringify({
        user: { id: 'u-1', email: 'user@pixpro.app', name: 'Maria Silva', role: 'admin' },
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
      }),
    );

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTranslateService({ fallbackLang: 'pt-BR' })],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionService);
    language = TestBed.inject(LanguageService);
    clearSession = jest.spyOn(session, 'clearSession');
    logout = jest.spyOn(session, 'logout');
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  it('loads the profile and preferences from the API and applies the persisted language', async () => {
    const setLanguage = jest.spyOn(language, 'setLanguage');
    const service = create();
    await flushInitial();

    expect(service.loading()).toBe(false);
    expect(service.preferencesLoading()).toBe(false);
    expect(service.profileLoadError()).toBeNull();
    expect(service.preferencesLoadError()).toBeNull();
    expect(service.profile()).toEqual(profile);
    expect(service.preferences()).toEqual(apiPreferences);
    expect(setLanguage).toHaveBeenCalledWith('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('patches the trimmed profile and updates the session without losing the role', async () => {
    const service = create();
    await flushInitial();
    const updated: UserProfile = {
      ...profile,
      name: 'Maria Souza',
      email: 'maria@pixpro.app',
      bio: 'Bio nova',
      company: 'Novo Studio',
      timezone: 'Europe/Lisbon',
    };
    const promise = service.updateProfile(profileInput);
    const request = http.expectOne('/api/users/me');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      name: 'Maria Souza',
      email: 'maria@pixpro.app',
      bio: 'Bio nova',
      company: 'Novo Studio',
      timezone: 'Europe/Lisbon',
    });
    request.flush(updated);

    await expect(promise).resolves.toEqual(updated);
    expect(service.profile()).toEqual(updated);
    expect(session.user()).toEqual({
      id: 'u-1',
      name: 'Maria Souza',
      email: 'maria@pixpro.app',
      role: 'admin',
    });
  });

  it('posts the exact password change body and clears the session without logout', async () => {
    const service = create();
    await flushInitial();
    const promise = service.changePassword({ currentPassword: 'SenhaAtual123', newPassword: 'SenhaNova123' });
    const request = http.expectOne('/api/users/me/change-password');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ currentPassword: 'SenhaAtual123', newPassword: 'SenhaNova123' });
    request.flush(null, { status: 204, statusText: 'No Content' });

    await expect(promise).resolves.toBeUndefined();
    expect(clearSession).toHaveBeenCalledTimes(1);
    expect(logout).not.toHaveBeenCalled();
    http.expectNone('/api/auth/logout');
    expect(service.profile()).toBeNull();
    expect(service.preferences()).toEqual({ ...apiPreferences, theme: 'system', productUpdates: false });
    expect(service.loading()).toBe(false);
    expect(service.preferencesLoading()).toBe(false);
    expect(service.profileLoadError()).toBeNull();
    expect(service.preferencesLoadError()).toBeNull();
  });

  it('deletes the account with the password body and clears the session locally', async () => {
    const service = create();
    await flushInitial();
    const promise = service.deleteAccount('SenhaAtual123');
    const request = http.expectOne('/api/users/me');
    expect(request.request.method).toBe('DELETE');
    expect(request.request.body).toEqual({ password: 'SenhaAtual123' });
    request.flush(null, { status: 204, statusText: 'No Content' });

    await expect(promise).resolves.toBeUndefined();
    expect(service.profile()).toBeNull();
    expect(clearSession).toHaveBeenCalledTimes(1);
    expect(logout).not.toHaveBeenCalled();
    http.expectNone('/api/auth/logout');
    expect(service.preferences()).toEqual({ ...apiPreferences, theme: 'system', productUpdates: false });
    expect(service.loading()).toBe(false);
    expect(service.preferencesLoading()).toBe(false);
    expect(service.profileLoadError()).toBeNull();
    expect(service.preferencesLoadError()).toBeNull();
  });

  it('patches preferences through the API and applies the returned language', async () => {
    const service = create();
    await flushInitial();
    const setLanguage = jest.spyOn(language, 'setLanguage');
    const target: Preferences = {
      language: 'pt-BR',
      theme: 'light',
      emailNotifications: false,
      processingNotifications: true,
      productUpdates: true,
    };
    const promise = service.updatePreferences(target);
    const request = http.expectOne('/api/users/me/preferences');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual(target);
    request.flush(target);

    await expect(promise).resolves.toEqual(target);
    expect(service.preferences()).toEqual(target);
    expect(setLanguage).toHaveBeenCalledWith('pt-BR');
  });

  it('maps a 409 email conflict to an email field error', async () => {
    const service = create();
    await flushInitial();
    const outcome = service.updateProfile(profileInput).then(
      () => null,
      (error: SettingsError) => error,
    );
    http
      .expectOne('/api/users/me')
      .flush({ code: 'email_taken', message: 'Email already in use.' }, { status: 409, statusText: 'Conflict' });

    await expect(outcome).resolves.toMatchObject({
      key: 'app.settings.profile.toast.saveError',
      fieldErrors: { email: 'app.settings.profile.validation.emailTaken' },
    });
    expect(service.profile()).toEqual(profile);
  });

  it('maps the two expected 401 codes to dedicated keys', async () => {
    const service = create();
    await flushInitial();

    const passwordOutcome = service
      .changePassword({ currentPassword: 'SenhaErrada123', newPassword: 'SenhaNova123' })
      .then(
        () => null,
        (error: SettingsError) => error,
      );
    http
      .expectOne('/api/users/me/change-password')
      .flush({ code: 'invalid_current_password', message: 'Credenciais inválidas.' }, unauthorized);
    await expect(passwordOutcome).resolves.toMatchObject({
      key: 'app.settings.profile.validation.invalidCurrentPassword',
      fieldErrors: { currentPassword: 'app.settings.profile.validation.invalidCurrentPassword' },
    });

    const deleteOutcome = service.deleteAccount('SenhaErrada123').then(
      () => null,
      (error: SettingsError) => error,
    );
    http.expectOne('/api/users/me').flush({ code: 'invalid_password', message: 'Senha inválida.' }, unauthorized);
    await expect(deleteOutcome).resolves.toMatchObject({
      key: 'app.settings.profile.validation.invalidDeletePassword',
      fieldErrors: {
        password: 'app.settings.profile.validation.invalidDeletePassword',
        deletePassword: 'app.settings.profile.validation.invalidDeletePassword',
      },
    });
    expect(clearSession).not.toHaveBeenCalled();
    expect(service.profile()).toEqual(profile);
  });

  it('maps validation errors in both API shapes to field errors', async () => {
    const service = create();
    await flushInitial();

    const preferenceOutcome = service
      .updatePreferences({ ...apiPreferences, language: 'invalid' as Preferences['language'] })
      .then(
        () => null,
        (error: SettingsError) => error,
      );
    http
      .expectOne('/api/users/me/preferences')
      .flush(
        { errors: [{ field: 'language', reason: 'invalid' }] },
        { status: 422, statusText: 'Unprocessable Entity' },
      );
    await expect(preferenceOutcome).resolves.toMatchObject({
      key: 'app.settings.preferences.toast.saveError',
      fieldErrors: { language: 'app.settings.preferences.validation.language' },
    });

    const profileOutcome = service.updateProfile(profileInput).then(
      () => null,
      (error: SettingsError) => error,
    );
    http.expectOne('/api/users/me').flush(
      {
        message: [
          { field: 'name', messages: ['name should not be empty'] },
          { field: 'email', messages: ['email must be an email'] },
        ],
      },
      { status: 400, statusText: 'Bad Request' },
    );
    await expect(profileOutcome).resolves.toMatchObject({
      key: 'app.settings.profile.toast.saveError',
      fieldErrors: {
        name: 'app.settings.profile.validation.nameInvalid',
        email: 'app.settings.profile.validation.emailInvalid',
      },
    });
  });

  it('localizes known profile reasons and keeps unknown reasons raw', async () => {
    const service = create();
    await flushInitial();
    const outcome = service.updateProfile(profileInput).then(
      () => null,
      (error: SettingsError) => error,
    );
    http.expectOne('/api/users/me').flush(
      {
        errors: [
          { field: 'name', reason: 'not_empty' },
          { field: 'email', reason: 'invalid_format' },
          { field: 'bio', reason: 'too_long' },
          { field: 'company', reason: 'too_long' },
          { field: 'timezone', reason: 'unsupported' },
          { field: 'currentPassword', reason: 'mismatch' },
          { field: 'newPassword', reason: 'weak' },
          { field: 'customField', reason: 'raw server reason' },
        ],
      },
      { status: 422, statusText: 'Unprocessable Entity' },
    );

    await expect(outcome).resolves.toMatchObject({
      fieldErrors: {
        name: 'app.settings.profile.validation.nameInvalid',
        email: 'app.settings.profile.validation.emailInvalid',
        bio: 'app.settings.profile.validation.bioInvalid',
        company: 'app.settings.profile.validation.companyInvalid',
        timezone: 'app.settings.profile.validation.timezoneInvalid',
        currentPassword: 'app.settings.profile.validation.invalidCurrentPassword',
        newPassword: 'app.settings.profile.validation.newPasswordInvalid',
        customField: 'raw server reason',
      },
    });
  });

  it('exposes a profile load error and recovers on retry', async () => {
    const service = create();
    http.expectOne('/api/users/me/preferences').flush(apiPreferences);
    http.expectOne('/api/users/me').flush(null, { status: 500, statusText: 'Server Error' });
    await Promise.resolve();
    await Promise.resolve();
    expect(service.profileLoadError()).toBe('app.settings.loadError');
    expect(service.preferencesLoadError()).toBeNull();
    expect(service.loading()).toBe(false);

    const retry = service.load();
    http.expectOne('/api/users/me').flush(profile);
    await retry;

    expect(service.profileLoadError()).toBeNull();
    expect(service.profile()).toEqual(profile);
  });

  it('exposes a preferences load error without masking the profile state', async () => {
    const service = create();
    http.expectOne('/api/users/me').flush(profile);
    http.expectOne('/api/users/me/preferences').flush(null, { status: 500, statusText: 'Server Error' });
    await Promise.resolve();
    await Promise.resolve();
    expect(service.preferencesLoadError()).toBe('app.settings.loadError');
    expect(service.profileLoadError()).toBeNull();
    expect(service.preferencesLoading()).toBe(false);
    expect(service.profile()).toEqual(profile);

    const retry = service.loadPreferences();
    http.expectOne('/api/users/me/preferences').flush(apiPreferences);
    await retry;

    expect(service.preferencesLoadError()).toBeNull();
    expect(service.preferences()).toEqual(apiPreferences);
  });

  it('ignores a stale profile load after the session revision changes', async () => {
    const service = create();
    const request = http.expectOne('/api/users/me');
    http.expectOne('/api/users/me/preferences').flush(apiPreferences);
    session.clearSession();
    request.flush(profile);

    await Promise.resolve();
    await Promise.resolve();
    expect(service.profile()).toBeNull();
    expect(service.profileLoadError()).toBeNull();
  });

  it('ignores a stale profile load error after the session revision changes', async () => {
    const service = create();
    const request = http.expectOne('/api/users/me');
    http.expectOne('/api/users/me/preferences').flush(apiPreferences);
    session.clearSession();
    request.flush(null, { status: 500, statusText: 'Server Error' });

    await Promise.resolve();
    await Promise.resolve();
    expect(service.profileLoadError()).toBeNull();
  });

  it('ignores a stale profile update after the session revision changes', async () => {
    const service = create();
    await flushInitial();
    const updated: UserProfile = { ...profile, name: 'Outra Conta' };
    const promise = service.updateProfile(profileInput);
    const request = http.expectOne('/api/users/me');
    session.clearSession();
    request.flush(updated);

    await expect(promise).resolves.toEqual(updated);
    expect(service.profile()).toEqual(profile);
    expect(session.user()).toBeNull();
  });

  it('does not clear state or a newer session for stale password and deletion responses', async () => {
    const service = create();
    await flushInitial();

    const password = service.changePassword({ currentPassword: 'SenhaAtual123', newPassword: 'SenhaNova123' });
    const passwordRequest = http.expectOne('/api/users/me/change-password');
    session.clearSession();
    passwordRequest.flush(null, { status: 204, statusText: 'No Content' });
    await password;

    expect(clearSession).toHaveBeenCalledTimes(1);
    expect(service.profile()).toEqual(profile);

    const deletion = service.deleteAccount('SenhaAtual123');
    const deleteRequest = http.expectOne('/api/users/me');
    session.clearSession();
    deleteRequest.flush(null, { status: 204, statusText: 'No Content' });
    await deletion;

    expect(clearSession).toHaveBeenCalledTimes(2);
    expect(service.profile()).toEqual(profile);
  });
});
