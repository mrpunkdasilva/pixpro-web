import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { SessionService } from '@core/auth';
import { SettingsError, type Preferences, type UserProfile } from '@features/settings/data';
import { SettingsService } from '@features/settings/data';
import { PreferencesComponent } from '@features/settings/pages/preferences';
import { ProfileComponent } from '@features/settings/pages/profile';
import { ToastService } from '@features/shared/notifications';

const profile: UserProfile = {
  id: 'u-1',
  name: 'Maria Silva',
  email: 'user@pixpro.app',
  role: 'user',
  bio: 'Bio',
  company: 'PixPro Studio',
  timezone: 'America/Sao_Paulo',
  createdAt: '2026-01-01T10:00:00.000Z',
};

const preferences: Preferences = {
  language: 'pt-BR',
  theme: 'system',
  emailNotifications: true,
  processingNotifications: true,
  productUpdates: false,
};

const profileSignal = signal<UserProfile | null>(profile);
const preferencesSignal = signal<Preferences>(preferences);

const settingsStub = {
  profile: profileSignal,
  preferences: preferencesSignal,
  loading: signal(false),
  preferencesLoading: signal(false),
  profileLoadError: signal<string | null>(null),
  preferencesLoadError: signal<string | null>(null),
  load: jest.fn(),
  loadPreferences: jest.fn(),
  updateProfile: jest.fn(),
  changePassword: jest.fn(),
  updatePreferences: jest.fn(),
  deleteAccount: jest.fn(),
};

const sessionStub = {
  logout: jest.fn(),
};

const toastStub = {
  success: jest.fn(),
  info: jest.fn(),
  warning: jest.fn(),
  danger: jest.fn(),
  show: jest.fn(),
  dismiss: jest.fn(),
  messages: jest.fn(() => []),
};

const render = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  fixture.detectChanges();
  await Promise.resolve();
  await Promise.resolve();
  fixture.detectChanges();
};

function deferred<T>(value: T): { promise: Promise<T>; resolve: () => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((setter) => {
    resolve = setter;
  });
  return { promise, resolve: () => resolve(value) };
}

const validPasswordForm = (component: ProfileComponent): void => {
  component.passwordForm.setValue({
    currentPassword: 'SenhaAtual123',
    newPassword: 'SenhaNova123',
    confirmPassword: 'SenhaNova123',
  });
};

describe('ProfileComponent', () => {
  let fixture: ComponentFixture<ProfileComponent>;
  let component: ProfileComponent;

  beforeEach(async () => {
    jest.clearAllMocks();
    profileSignal.set(profile);
    settingsStub.loading.set(false);
    settingsStub.profileLoadError.set(null);
    settingsStub.load.mockResolvedValue(undefined);
    settingsStub.updateProfile.mockResolvedValue(profile);
    settingsStub.changePassword.mockResolvedValue(undefined);
    settingsStub.deleteAccount.mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [ProfileComponent],
      providers: [
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
        { provide: SettingsService, useValue: settingsStub },
        { provide: SessionService, useValue: sessionStub },
        { provide: ToastService, useValue: toastStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProfileComponent);
    component = fixture.componentInstance;
    await render(fixture);
  });

  it('initializes the form from the profile', () => {
    expect(component.form.getRawValue()).toEqual({
      name: 'Maria Silva',
      email: 'user@pixpro.app',
      bio: 'Bio',
      company: 'PixPro Studio',
      timezone: 'America/Sao_Paulo',
    });
    expect(component.form.controls.name.value).toBe('Maria Silva');
  });

  it('shows the profile load error with a retry action', () => {
    profileSignal.set(null);
    settingsStub.profileLoadError.set('app.settings.loadError');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeTruthy();
    const retry = fixture.nativeElement.querySelector('ds-alert button');
    expect(retry).toBeTruthy();
    retry.click();
    expect(settingsStub.load).toHaveBeenCalledTimes(1);
  });

  it('does not retry the profile while it is loading', () => {
    profileSignal.set(null);
    settingsStub.profileLoadError.set('app.settings.loadError');
    fixture.detectChanges();
    settingsStub.loading.set(true);

    fixture.nativeElement.querySelector('ds-alert button').click();
    expect(settingsStub.load).not.toHaveBeenCalled();
  });

  it('handles profiles without a session', async () => {
    profileSignal.set(null);
    const guestFixture = TestBed.createComponent(ProfileComponent);
    await render(guestFixture);
    expect(guestFixture.componentInstance.form.controls.name.value).toBe('');
  });

  it('returns field validation keys without mapping email to companyMax', () => {
    expect(component.fieldError('name')).toBe('');

    component.form.controls.name.markAsTouched();
    component.form.controls.name.setValue('');
    expect(component.fieldError('name')).toBe('app.settings.profile.validation.nameRequired');

    component.form.controls.name.setValue('x'.repeat(121));
    expect(component.fieldError('name')).toBe('app.settings.profile.validation.nameMax');

    component.form.controls.email.markAsTouched();
    component.form.controls.email.setValue('');
    expect(component.fieldError('email')).toBe('app.settings.profile.validation.emailRequired');

    component.form.controls.email.setValue('invalid');
    expect(component.fieldError('email')).toBe('app.settings.profile.validation.emailInvalid');

    component.form.controls.bio.markAsTouched();
    component.form.controls.bio.setValue('x'.repeat(241));
    expect(component.fieldError('bio')).toBe('app.settings.profile.validation.bioMax');

    component.form.controls.company.markAsTouched();
    component.form.controls.company.setValue('x'.repeat(121));
    expect(component.fieldError('company')).toBe('app.settings.profile.validation.companyMax');
  });

  it('saves the profile, guards in-flight submissions and shows server field errors', async () => {
    component.form.controls.name.setValue('');
    await component.saveProfile();
    expect(component.form.controls.name.touched).toBe(true);
    expect(settingsStub.updateProfile).not.toHaveBeenCalled();

    component.form.controls.name.setValue('Maria Souza');
    const pending = deferred(profile);
    settingsStub.updateProfile.mockReturnValueOnce(pending.promise);
    const saving = component.saveProfile();
    expect(component.saving()).toBe(true);
    await component.saveProfile();
    expect(settingsStub.updateProfile).toHaveBeenCalledTimes(1);
    pending.resolve();
    await saving;
    expect(component.saving()).toBe(false);
    expect(toastStub.success).toHaveBeenCalledWith('app.settings.profile.toast.saved');

    settingsStub.updateProfile.mockRejectedValueOnce(
      new SettingsError('app.settings.profile.toast.saveError', {
        email: 'app.settings.profile.validation.emailTaken',
      }),
    );
    await component.saveProfile();
    expect(component.fieldError('email')).toBe('app.settings.profile.validation.emailTaken');
    expect(component.saveErrorKey()).toBe('app.settings.profile.toast.saveError');
    expect(toastStub.danger).toHaveBeenCalledWith('app.settings.profile.toast.saveError');
  });

  it('returns password validation keys for pattern, reuse and mismatch', () => {
    expect(component.passwordError('currentPassword')).toBe('');

    component.passwordForm.controls.currentPassword.markAsTouched();
    component.passwordForm.controls.currentPassword.setValue('');
    expect(component.passwordError('currentPassword')).toBe('app.settings.profile.validation.passwordRequired');

    component.passwordForm.controls.newPassword.markAsTouched();
    component.passwordForm.controls.newPassword.setValue('short');
    component.passwordForm.controls.confirmPassword.setValue('short');
    expect(component.passwordError('newPassword')).toBe('app.settings.profile.validation.passwordMin');

    component.passwordForm.controls.newPassword.setValue('abcdefgh');
    component.passwordForm.controls.confirmPassword.setValue('abcdefgh');
    expect(component.passwordError('newPassword')).toBe('app.settings.profile.validation.passwordPattern');

    component.passwordForm.controls.currentPassword.setValue('SenhaAtual123');
    component.passwordForm.controls.newPassword.setValue('SenhaAtual123');
    component.passwordForm.controls.confirmPassword.setValue('SenhaAtual123');
    expect(component.passwordError('newPassword')).toBe('app.settings.profile.validation.passwordReuse');

    component.passwordForm.controls.confirmPassword.markAsTouched();
    component.passwordForm.controls.confirmPassword.setValue('different');
    expect(component.passwordError('confirmPassword')).toBe('app.settings.profile.validation.passwordMismatch');
  });

  it('changes the password, navigates to login and guards in-flight submissions', async () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await component.changePassword();
    expect(component.passwordForm.controls.currentPassword.touched).toBe(true);
    expect(settingsStub.changePassword).not.toHaveBeenCalled();

    validPasswordForm(component);
    const pending = deferred<void>(undefined);
    settingsStub.changePassword.mockReturnValueOnce(pending.promise);
    const changing = component.changePassword();
    expect(component.passwordSaving()).toBe(true);
    await component.changePassword();
    expect(settingsStub.changePassword).toHaveBeenCalledTimes(1);
    pending.resolve();
    await changing;
    expect(toastStub.success).toHaveBeenCalledWith('app.settings.profile.toast.passwordChanged');
    expect(navigate).toHaveBeenCalledWith('/login');

    validPasswordForm(component);
    settingsStub.changePassword.mockRejectedValueOnce(
      new SettingsError('app.settings.profile.validation.invalidCurrentPassword', {
        currentPassword: 'app.settings.profile.validation.invalidCurrentPassword',
      }),
    );
    await component.changePassword();
    expect(component.passwordError('currentPassword')).toBe('app.settings.profile.validation.invalidCurrentPassword');
    expect(component.passwordErrorKey()).toBe('app.settings.profile.validation.invalidCurrentPassword');
    expect(toastStub.danger).toHaveBeenCalledWith('app.settings.profile.toast.passwordError');
  });

  it('logs out and navigates to the login page', async () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    await component.logout();

    expect(sessionStub.logout).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('/login');
  });

  it('confirms deletion, cancels while pending and redirects to the landing page', async () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    component.askDelete();
    expect(component.deleteOpen()).toBe(true);

    await component.confirmDelete();
    expect(component.deletePassword.touched).toBe(true);
    expect(settingsStub.deleteAccount).not.toHaveBeenCalled();

    component.deletePassword.setValue('SenhaAtual123');
    const pending = deferred<void>(undefined);
    settingsStub.deleteAccount.mockReturnValueOnce(pending.promise);
    const deleting = component.confirmDelete();
    expect(component.deleting()).toBe(true);
    component.cancelDelete();
    expect(component.deleteOpen()).toBe(true);
    pending.resolve();
    await deleting;
    expect(toastStub.success).toHaveBeenCalledWith('app.settings.profile.toast.deleted');
    expect(navigate).toHaveBeenCalledWith('/');
    expect(component.deleteOpen()).toBe(false);
  });

  it('shows the 401 delete password error and cancels freely when idle', async () => {
    component.askDelete();
    component.deletePassword.setValue('SenhaErrada123');
    settingsStub.deleteAccount.mockRejectedValueOnce(
      new SettingsError('app.settings.profile.validation.invalidDeletePassword', {
        password: 'app.settings.profile.validation.invalidDeletePassword',
      }),
    );

    await component.confirmDelete();

    expect(component.deletePasswordError()).toBe('app.settings.profile.validation.invalidDeletePassword');
    expect(component.deleteErrorKey()).toBe('app.settings.profile.validation.invalidDeletePassword');
    expect(toastStub.danger).toHaveBeenCalledWith('app.settings.profile.toast.deleteError');

    component.cancelDelete();
    expect(component.deleteOpen()).toBe(false);
  });

  it('ignores stale password field errors for the delete confirmation', () => {
    component.askDelete();
    component.deletePassword.setValue('SenhaAtual123');
    component.passwordFieldErrors.set({ deletePassword: 'app.settings.profile.validation.invalidDeletePassword' });
    component.deleteFieldError.set(null);

    expect(component.deletePasswordError()).toBe('');
  });

  it('wires accessible descriptions and autocomplete to the controls', async () => {
    settingsStub.updateProfile.mockRejectedValueOnce(
      new SettingsError('app.settings.profile.toast.saveError', {
        email: 'app.settings.profile.validation.emailTaken',
      }),
    );
    await component.saveProfile();
    fixture.detectChanges();

    const email = fixture.nativeElement.querySelector('#profile-email');
    expect(email.getAttribute('aria-describedby')).toBe('profile-email-error');
    expect(email.getAttribute('autocomplete')).toBe('email');
    expect(fixture.nativeElement.querySelector('#profile-email-error')).toBeTruthy();

    component.askDelete();
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('[role="dialog"]');
    expect(dialog.getAttribute('aria-labelledby')).toBe('delete-account-title');
    expect(fixture.nativeElement.querySelector('#delete-account-title')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#delete-password').getAttribute('autocomplete')).toBe(
      'current-password',
    );
  });

  it('wires the textarea error id to aria-describedby', async () => {
    settingsStub.updateProfile.mockRejectedValueOnce(
      new SettingsError('app.settings.profile.toast.saveError', {
        bio: 'app.settings.profile.validation.bioInvalid',
      }),
    );
    await component.saveProfile();
    fixture.detectChanges();

    const bio = fixture.nativeElement.querySelector('textarea#profile-bio');
    expect(bio.getAttribute('aria-describedby')).toBe('profile-bio-error');
    expect(fixture.nativeElement.querySelector('#profile-bio-error')).toBeTruthy();
  });
});

describe('PreferencesComponent', () => {
  let fixture: ComponentFixture<PreferencesComponent>;
  let component: PreferencesComponent;

  beforeEach(async () => {
    jest.clearAllMocks();
    preferencesSignal.set(preferences);
    settingsStub.preferencesLoading.set(false);
    settingsStub.preferencesLoadError.set(null);
    settingsStub.loadPreferences.mockResolvedValue(undefined);
    settingsStub.updatePreferences.mockResolvedValue(preferences);

    await TestBed.configureTestingModule({
      imports: [PreferencesComponent],
      providers: [
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
        { provide: SettingsService, useValue: settingsStub },
        { provide: ToastService, useValue: toastStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PreferencesComponent);
    component = fixture.componentInstance;
    await render(fixture);
  });

  it('initializes the form from the API preferences', () => {
    expect(component.form.getRawValue()).toEqual(preferences);
    expect(fixture.nativeElement.querySelector('form')).toBeTruthy();
  });

  it('shows the preferences load error with a retry action', () => {
    settingsStub.preferencesLoadError.set('app.settings.loadError');
    fixture.detectChanges();

    const retry = fixture.nativeElement.querySelector('ds-alert button');
    expect(retry).toBeTruthy();
    retry.click();
    expect(settingsStub.loadPreferences).toHaveBeenCalledTimes(1);
  });

  it('does not retry preferences while they are loading', () => {
    settingsStub.preferencesLoadError.set('app.settings.loadError');
    fixture.detectChanges();
    settingsStub.preferencesLoading.set(true);

    fixture.nativeElement.querySelector('ds-alert button').click();
    expect(settingsStub.loadPreferences).not.toHaveBeenCalled();
  });

  it('saves preferences, guards in-flight submissions and shows field errors', async () => {
    component.form.controls.theme.setValue('dark');
    const pending = deferred(preferences);
    settingsStub.updatePreferences.mockReturnValueOnce(pending.promise);
    const saving = component.save();
    expect(component.saving()).toBe(true);
    await component.save();
    expect(settingsStub.updatePreferences).toHaveBeenCalledTimes(1);
    pending.resolve();
    await saving;
    expect(toastStub.success).toHaveBeenCalledWith('app.settings.preferences.toast.saved');
    expect(component.saving()).toBe(false);

    settingsStub.updatePreferences.mockRejectedValueOnce(
      new SettingsError('app.settings.preferences.toast.saveError', {
        language: 'app.settings.preferences.validation.language',
      }),
    );
    await component.save();
    expect(component.fieldError('language')).toBe('app.settings.preferences.validation.language');
    expect(component.saveErrorKey()).toBe('app.settings.preferences.toast.saveError');
    expect(toastStub.danger).toHaveBeenCalledWith('app.settings.preferences.toast.saveError');
  });

  it('resets the form to the persisted values returned by the API', () => {
    const persisted: Preferences = {
      language: 'en',
      theme: 'light',
      emailNotifications: false,
      processingNotifications: true,
      productUpdates: true,
    };
    preferencesSignal.set(persisted);
    component.form.controls.theme.setValue('dark');
    component.form.controls.emailNotifications.setValue(true);
    component.reset();

    expect(component.form.getRawValue()).toEqual(persisted);
  });

  it('wires accessible error descriptions for field errors', async () => {
    settingsStub.updatePreferences.mockRejectedValueOnce(
      new SettingsError('app.settings.preferences.toast.saveError', {
        emailNotifications: 'app.settings.preferences.validation.emailNotifications',
      }),
    );
    await component.save();
    expect(component.fieldError('emailNotifications')).toBe('app.settings.preferences.validation.emailNotifications');
    fixture.detectChanges();

    const toggle = fixture.nativeElement.querySelector('ds-switch#preferences-email button');
    expect(toggle.getAttribute('aria-describedby')).toBe('preferences-email-error');
    expect(fixture.nativeElement.querySelector('#preferences-email-error')).toBeTruthy();
  });
});
