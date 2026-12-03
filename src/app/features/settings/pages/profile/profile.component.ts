import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  type AbstractControl,
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionService } from '@core/auth';
import { ToastService } from '@features/shared/notifications';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ContainerComponent,
  DialogComponent,
  FormComponent,
  HeadingComponent,
  InlineComponent,
  InputComponent,
  LinkComponent,
  MainComponent,
  SelectComponent,
  SkeletonComponent,
  StackComponent,
  TextComponent,
  TextareaComponent,
} from '@shared/ui';

import { SettingsError, SettingsService } from '../../data';

const TIMEZONES = [
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Lisbon',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
  'Asia/Tokyo',
];

function passwordsMatch(group: AbstractControl): Record<string, boolean> | null {
  const next = group.get('newPassword')?.value as string | undefined;
  const confirm = group.get('confirmPassword')?.value as string | undefined;
  return next === confirm ? null : { mismatch: true };
}

function passwordPattern(group: AbstractControl): Record<string, boolean> | null {
  const next = group.get('newPassword')?.value as string | undefined;
  return !next || (/[A-Za-z]/.test(next) && /\d/.test(next)) ? null : { pattern: true };
}

function passwordReuse(group: AbstractControl): Record<string, boolean> | null {
  const next = group.get('newPassword')?.value as string | undefined;
  const current = group.get('currentPassword')?.value as string | undefined;
  return next && current && next === current ? { reuse: true } : null;
}

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ContainerComponent,
    DialogComponent,
    FormComponent,
    HeadingComponent,
    InlineComponent,
    InputComponent,
    LinkComponent,
    MainComponent,
    SelectComponent,
    SkeletonComponent,
    StackComponent,
    TextComponent,
    TextareaComponent,
  ],
  templateUrl: './profile.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfileComponent {
  private readonly settings = inject(SettingsService);
  private readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly profile = this.settings.profile;
  readonly loading = this.settings.loading;
  readonly profileLoadError = this.settings.profileLoadError;
  readonly timezones = TIMEZONES;
  readonly saving = signal(false);
  readonly passwordSaving = signal(false);
  readonly deleteOpen = signal(false);
  readonly deleting = signal(false);
  readonly saveErrorKey = signal<string | null>(null);
  readonly serverFieldErrors = signal<Record<string, string>>({});
  readonly passwordErrorKey = signal<string | null>(null);
  readonly passwordFieldErrors = signal<Record<string, string>>({});
  readonly deleteErrorKey = signal<string | null>(null);
  readonly deleteFieldError = signal<string | null>(null);
  readonly deletePassword = new FormControl('', { nonNullable: true, validators: [Validators.required] });

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    email: ['', [Validators.required, Validators.email]],
    bio: ['', [Validators.maxLength(240)]],
    company: ['', [Validators.maxLength(120)]],
    timezone: ['America/Sao_Paulo'],
  });

  readonly passwordForm = this.fb.group(
    {
      currentPassword: ['', [Validators.required]],
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: [passwordsMatch, passwordPattern, passwordReuse] },
  );

  constructor() {
    effect(() => {
      const profile = this.profile();
      if (profile) {
        this.form.reset({
          name: profile.name,
          email: profile.email,
          bio: profile.bio,
          company: profile.company,
          timezone: profile.timezone,
        });
      }
    });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.serverFieldErrors.set({});
      this.saveErrorKey.set(null);
    });
    this.passwordForm.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.passwordFieldErrors.set({});
      this.passwordErrorKey.set(null);
    });
    this.deletePassword.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.deleteFieldError.set(null);
      this.deleteErrorKey.set(null);
    });
  }

  retry(): void {
    if (this.loading()) {
      return;
    }
    void this.settings.load();
  }

  fieldError(name: 'name' | 'email' | 'bio' | 'company'): string {
    const server = this.serverFieldErrors()[name];
    if (server) {
      return server;
    }
    const control = this.form.controls[name];
    if (!control.touched || !control.errors) {
      return '';
    }
    if (control.errors['required']) {
      return name === 'name'
        ? 'app.settings.profile.validation.nameRequired'
        : 'app.settings.profile.validation.emailRequired';
    }
    if (control.errors['email']) {
      return 'app.settings.profile.validation.emailInvalid';
    }
    if (!control.errors['maxlength']) {
      return '';
    }
    if (name === 'name') return 'app.settings.profile.validation.nameMax';
    if (name === 'bio') return 'app.settings.profile.validation.bioMax';
    if (name === 'company') return 'app.settings.profile.validation.companyMax';
    return '';
  }

  async saveProfile(): Promise<void> {
    if (this.saving()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.serverFieldErrors.set({});
    this.saveErrorKey.set(null);
    try {
      await this.settings.updateProfile(this.form.getRawValue());
      this.toast.success('app.settings.profile.toast.saved');
    } catch (error) {
      this.saveErrorKey.set(error instanceof SettingsError ? error.key : 'app.settings.profile.toast.saveError');
      if (error instanceof SettingsError) {
        this.serverFieldErrors.set(error.fieldErrors);
      }
      this.toast.danger('app.settings.profile.toast.saveError');
    } finally {
      this.saving.set(false);
    }
  }

  passwordError(name: 'currentPassword' | 'newPassword' | 'confirmPassword'): string {
    const server = this.passwordFieldErrors()[name];
    if (server) {
      return server;
    }
    const control = this.passwordForm.controls[name];
    const groupError =
      name === 'newPassword' && (this.passwordForm.errors?.['pattern'] || this.passwordForm.errors?.['reuse']);
    if (
      !control.touched ||
      (!control.errors && !groupError && !(name === 'confirmPassword' && this.passwordForm.errors?.['mismatch']))
    ) {
      return '';
    }
    if (name === 'confirmPassword' && this.passwordForm.errors?.['mismatch']) {
      return 'app.settings.profile.validation.passwordMismatch';
    }
    if (control.errors?.['required']) {
      return 'app.settings.profile.validation.passwordRequired';
    }
    if (name === 'newPassword') {
      if (control.errors?.['minlength']) {
        return 'app.settings.profile.validation.passwordMin';
      }
      if (this.passwordForm.errors?.['reuse']) {
        return 'app.settings.profile.validation.passwordReuse';
      }
      if (this.passwordForm.errors?.['pattern']) {
        return 'app.settings.profile.validation.passwordPattern';
      }
    }
    return '';
  }

  async changePassword(): Promise<void> {
    if (this.passwordSaving()) {
      return;
    }
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    this.passwordSaving.set(true);
    this.passwordFieldErrors.set({});
    this.passwordErrorKey.set(null);
    try {
      const value = this.passwordForm.getRawValue();
      await this.settings.changePassword({
        currentPassword: value.currentPassword,
        newPassword: value.newPassword,
      });
      this.toast.success('app.settings.profile.toast.passwordChanged');
      this.passwordForm.reset({ currentPassword: '', newPassword: '', confirmPassword: '' });
      await this.router.navigateByUrl('/login');
    } catch (error) {
      this.passwordErrorKey.set(
        error instanceof SettingsError ? error.key : 'app.settings.profile.toast.passwordError',
      );
      if (error instanceof SettingsError) {
        this.passwordFieldErrors.set(error.fieldErrors);
      }
      this.toast.danger('app.settings.profile.toast.passwordError');
    } finally {
      this.passwordSaving.set(false);
    }
  }

  async logout(): Promise<void> {
    try {
      await this.session.logout();
      await this.router.navigateByUrl('/login');
    } catch {
      await this.router.navigate(['/login'], { queryParams: { logoutFailed: true } });
    }
  }

  askDelete(): void {
    this.deletePassword.reset('');
    this.deleteFieldError.set(null);
    this.deleteErrorKey.set(null);
    this.deleteOpen.set(true);
  }

  cancelDelete(): void {
    if (this.deleting()) {
      return;
    }
    this.deleteOpen.set(false);
  }

  deletePasswordError(): string {
    const server = this.deleteFieldError();
    if (server) {
      return server;
    }
    return this.deletePassword.touched && this.deletePassword.invalid
      ? 'app.settings.profile.validation.passwordRequired'
      : '';
  }

  async confirmDelete(): Promise<void> {
    if (this.deleting()) {
      return;
    }
    if (this.deletePassword.invalid) {
      this.deletePassword.markAsTouched();
      return;
    }
    this.deleting.set(true);
    this.deleteFieldError.set(null);
    this.deleteErrorKey.set(null);
    try {
      await this.settings.deleteAccount(this.deletePassword.value);
      this.toast.success('app.settings.profile.toast.deleted');
      this.deleteOpen.set(false);
      await this.router.navigateByUrl('/');
    } catch (error) {
      this.deleteErrorKey.set(error instanceof SettingsError ? error.key : 'app.settings.profile.toast.deleteError');
      if (error instanceof SettingsError) {
        this.deleteFieldError.set(error.fieldErrors['deletePassword'] ?? error.fieldErrors['password'] ?? null);
      }
      this.toast.danger('app.settings.profile.toast.deleteError');
    } finally {
      this.deleting.set(false);
    }
  }
}
