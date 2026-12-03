import type { AuthUser } from '@core/auth';
import type { Language } from '@core/i18n';

export type ThemePreference = 'system' | 'light' | 'dark';

export type SettingsErrorKey =
  | 'app.settings.loadError'
  | 'app.settings.profile.toast.saveError'
  | 'app.settings.profile.toast.passwordError'
  | 'app.settings.profile.toast.deleteError'
  | 'app.settings.profile.validation.invalidCurrentPassword'
  | 'app.settings.profile.validation.invalidDeletePassword'
  | 'app.settings.preferences.toast.saveError';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: AuthUser['role'];
  bio: string;
  company: string;
  timezone: string;
  createdAt: string;
}

export interface ProfileInput {
  name: string;
  email: string;
  bio: string;
  company: string;
  timezone: string;
}

export interface Preferences {
  language: Language;
  theme: ThemePreference;
  emailNotifications: boolean;
  processingNotifications: boolean;
  productUpdates: boolean;
}

export interface PasswordInput {
  currentPassword: string;
  newPassword: string;
}

export class SettingsError extends Error {
  readonly key: SettingsErrorKey;
  readonly fieldErrors: Record<string, string>;

  constructor(key: SettingsErrorKey, fieldErrors: Record<string, string> = {}) {
    super(key);
    this.name = 'SettingsError';
    this.key = key;
    this.fieldErrors = fieldErrors;
  }
}
