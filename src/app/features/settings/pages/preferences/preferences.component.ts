import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

import { SUPPORTED_LANGUAGES } from '@core/i18n';
import { ToastService } from '@features/shared/notifications';
import {
  AlertComponent,
  ButtonComponent,
  CardComponent,
  ContainerComponent,
  FormComponent,
  HeadingComponent,
  InlineComponent,
  LinkComponent,
  MainComponent,
  SelectComponent,
  SkeletonComponent,
  StackComponent,
  SwitchComponent,
  TextComponent,
} from '@shared/ui';

import { SettingsError, SettingsService, type Preferences, type ThemePreference } from '../../data';

@Component({
  selector: 'app-preferences',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    AlertComponent,
    ButtonComponent,
    CardComponent,
    ContainerComponent,
    FormComponent,
    HeadingComponent,
    InlineComponent,
    LinkComponent,
    MainComponent,
    SelectComponent,
    SkeletonComponent,
    StackComponent,
    SwitchComponent,
    TextComponent,
  ],
  templateUrl: './preferences.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PreferencesComponent {
  private readonly settings = inject(SettingsService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly languages = SUPPORTED_LANGUAGES;
  readonly themes: ThemePreference[] = ['system', 'light', 'dark'];
  readonly loading = this.settings.preferencesLoading;
  readonly preferencesLoadError = this.settings.preferencesLoadError;
  readonly saving = signal(false);
  readonly saveErrorKey = signal<string | null>(null);
  readonly serverFieldErrors = signal<Record<string, string>>({});

  readonly form = this.fb.group({
    language: [this.settings.preferences().language],
    theme: [this.settings.preferences().theme],
    emailNotifications: [this.settings.preferences().emailNotifications],
    processingNotifications: [this.settings.preferences().processingNotifications],
    productUpdates: [this.settings.preferences().productUpdates],
  });

  constructor() {
    effect(() => {
      if (!this.loading()) {
        this.form.patchValue(this.settings.preferences(), { emitEvent: false });
      }
    });
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.serverFieldErrors.set({});
      this.saveErrorKey.set(null);
    });
  }

  retry(): void {
    if (this.loading()) {
      return;
    }
    void this.settings.loadPreferences();
  }

  fieldError(name: keyof Preferences): string {
    return this.serverFieldErrors()[name] ?? '';
  }

  async save(): Promise<void> {
    if (this.saving()) {
      return;
    }
    this.saving.set(true);
    this.serverFieldErrors.set({});
    this.saveErrorKey.set(null);
    try {
      await this.settings.updatePreferences(this.form.getRawValue());
      this.toast.success('app.settings.preferences.toast.saved');
    } catch (error) {
      this.saveErrorKey.set(error instanceof SettingsError ? error.key : 'app.settings.preferences.toast.saveError');
      if (error instanceof SettingsError) {
        this.serverFieldErrors.set(error.fieldErrors);
      }
      this.toast.danger('app.settings.preferences.toast.saveError');
    } finally {
      this.saving.set(false);
    }
  }

  reset(): void {
    this.form.reset(this.settings.preferences());
    this.serverFieldErrors.set({});
    this.saveErrorKey.set(null);
  }
}
