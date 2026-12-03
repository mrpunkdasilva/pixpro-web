import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { environment } from '@env';
import { SessionService } from '@core/auth';
import { LanguageService } from '@core/i18n';
import { firstValueFrom } from 'rxjs';

import type { PasswordInput, Preferences, ProfileInput, SettingsErrorKey, UserProfile } from './settings.models';
import { SettingsError } from './settings.models';

const DEFAULT_PREFERENCES: Preferences = {
  language: 'pt-BR',
  theme: 'system',
  emailNotifications: true,
  processingNotifications: true,
  productUpdates: false,
};

const PROFILE_REASON_KEYS: Record<string, string> = {
  name: 'app.settings.profile.validation.nameInvalid',
  email: 'app.settings.profile.validation.emailInvalid',
  bio: 'app.settings.profile.validation.bioInvalid',
  company: 'app.settings.profile.validation.companyInvalid',
  timezone: 'app.settings.profile.validation.timezoneInvalid',
  currentPassword: 'app.settings.profile.validation.invalidCurrentPassword',
  newPassword: 'app.settings.profile.validation.newPasswordInvalid',
};

@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);
  private readonly language = inject(LanguageService);
  private readonly base = `${environment.apiUrl}/users/me`;
  private readonly profileState = signal<UserProfile | null>(null);
  private readonly preferencesState = signal<Preferences>(this.defaultPreferences());
  private readonly loadingState = signal(true);
  private readonly preferencesLoadingState = signal(true);
  private readonly profileLoadErrorState = signal<SettingsErrorKey | null>(null);
  private readonly preferencesLoadErrorState = signal<SettingsErrorKey | null>(null);

  readonly profile = this.profileState.asReadonly();
  readonly preferences = this.preferencesState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly preferencesLoading = this.preferencesLoadingState.asReadonly();
  readonly profileLoadError = this.profileLoadErrorState.asReadonly();
  readonly preferencesLoadError = this.preferencesLoadErrorState.asReadonly();

  constructor() {
    void this.load();
    void this.loadPreferences();
  }

  async load(): Promise<void> {
    const revision = this.session.revision;
    this.loadingState.set(true);
    this.profileLoadErrorState.set(null);
    try {
      const profile = await firstValueFrom(this.http.get<UserProfile>(this.base));
      if (revision === this.session.revision) {
        this.profileState.set(profile);
      }
    } catch (error) {
      if (revision === this.session.revision) {
        this.profileLoadErrorState.set(this.toError(error, 'app.settings.loadError').key);
      }
    } finally {
      if (revision === this.session.revision) {
        this.loadingState.set(false);
      }
    }
  }

  async loadPreferences(): Promise<void> {
    const revision = this.session.revision;
    this.preferencesLoadingState.set(true);
    this.preferencesLoadErrorState.set(null);
    try {
      const preferences = await firstValueFrom(this.http.get<Preferences>(`${this.base}/preferences`));
      if (revision === this.session.revision) {
        this.preferencesState.set(preferences);
        this.language.setLanguage(preferences.language);
      }
    } catch (error) {
      if (revision === this.session.revision) {
        this.preferencesLoadErrorState.set(this.toError(error, 'app.settings.loadError').key);
      }
    } finally {
      if (revision === this.session.revision) {
        this.preferencesLoadingState.set(false);
      }
    }
  }

  async updateProfile(input: ProfileInput): Promise<UserProfile> {
    const body = {
      name: input.name.trim(),
      email: input.email.trim(),
      bio: input.bio.trim(),
      company: input.company.trim(),
      timezone: input.timezone,
    };
    const revision = this.session.revision;
    try {
      const profile = await firstValueFrom(this.http.patch<UserProfile>(this.base, body));
      if (revision === this.session.revision) {
        this.profileState.set(profile);
        this.session.updateUser({ name: profile.name, email: profile.email });
      }
      return profile;
    } catch (error) {
      throw this.toError(error, 'app.settings.profile.toast.saveError');
    }
  }

  async changePassword(input: PasswordInput): Promise<void> {
    const revision = this.session.revision;
    try {
      await firstValueFrom(
        this.http.post<void>(`${this.base}/change-password`, {
          currentPassword: input.currentPassword,
          newPassword: input.newPassword,
        }),
      );
      if (revision === this.session.revision) {
        this.clearState();
        this.session.clearSession();
      }
    } catch (error) {
      throw this.toError(error, 'app.settings.profile.toast.passwordError');
    }
  }

  async updatePreferences(input: Preferences): Promise<Preferences> {
    const revision = this.session.revision;
    try {
      const preferences = await firstValueFrom(this.http.patch<Preferences>(`${this.base}/preferences`, input));
      if (revision === this.session.revision) {
        this.preferencesState.set(preferences);
        this.language.setLanguage(preferences.language);
      }
      return preferences;
    } catch (error) {
      throw this.toError(error, 'app.settings.preferences.toast.saveError');
    }
  }

  async deleteAccount(password: string): Promise<void> {
    const revision = this.session.revision;
    try {
      await firstValueFrom(this.http.request<void>('DELETE', this.base, { body: { password } }));
      if (revision === this.session.revision) {
        this.clearState();
        this.session.clearSession();
      }
    } catch (error) {
      throw this.toError(error, 'app.settings.profile.toast.deleteError');
    }
  }

  private defaultPreferences(): Preferences {
    return { ...DEFAULT_PREFERENCES, language: this.language.current() };
  }

  private clearState(): void {
    this.profileState.set(null);
    this.preferencesState.set(this.defaultPreferences());
    this.loadingState.set(false);
    this.preferencesLoadingState.set(false);
    this.profileLoadErrorState.set(null);
    this.preferencesLoadErrorState.set(null);
  }

  private toError(error: unknown, key: SettingsErrorKey): SettingsError {
    if (error instanceof HttpErrorResponse) {
      const code = error.error?.['code'];
      if (error.status === 409 && code === 'email_taken') {
        return new SettingsError(key, { email: 'app.settings.profile.validation.emailTaken' });
      }
      if (error.status === 401 && code === 'invalid_current_password') {
        const field = 'app.settings.profile.validation.invalidCurrentPassword';
        return new SettingsError('app.settings.profile.validation.invalidCurrentPassword', {
          currentPassword: field,
        });
      }
      if (error.status === 401 && code === 'invalid_password') {
        const field = 'app.settings.profile.validation.invalidDeletePassword';
        return new SettingsError('app.settings.profile.validation.invalidDeletePassword', {
          password: field,
          deletePassword: field,
        });
      }
      if (error.status >= 400 && error.status < 500) {
        return new SettingsError(key, this.parseFieldErrors(error.error));
      }
    }
    return new SettingsError(key);
  }

  private parseFieldErrors(payload: unknown): Record<string, string> {
    const result: Record<string, string> = {};
    if (!isRecord(payload)) {
      return result;
    }
    const explicit = payload['errors'];
    if (Array.isArray(explicit)) {
      for (const entry of explicit) {
        if (!isRecord(entry) || typeof entry['field'] !== 'string' || typeof entry['reason'] !== 'string') {
          continue;
        }
        result[entry['field']] = this.normalizeReason(entry['field'], entry['reason']);
      }
    }
    const messages = payload['message'];
    if (Array.isArray(messages)) {
      for (const entry of messages) {
        if (!isRecord(entry) || typeof entry['field'] !== 'string' || !Array.isArray(entry['messages'])) {
          continue;
        }
        const reason = entry['messages'].find((value: unknown): value is string => typeof value === 'string');
        if (reason) {
          result[entry['field']] = this.normalizeReason(entry['field'], reason);
        }
      }
    }
    return result;
  }

  private normalizeReason(field: string, reason: string): string {
    if (reason.startsWith('app.') || reason === 'email_taken') {
      return reason === 'email_taken' ? 'app.settings.profile.validation.emailTaken' : reason;
    }
    if (field === 'language') return 'app.settings.preferences.validation.language';
    if (field === 'theme') return 'app.settings.preferences.validation.theme';
    if (field === 'emailNotifications') return 'app.settings.preferences.validation.emailNotifications';
    if (field === 'processingNotifications') return 'app.settings.preferences.validation.processingNotifications';
    if (field === 'productUpdates') return 'app.settings.preferences.validation.productUpdates';
    return PROFILE_REASON_KEYS[field] ?? reason;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
