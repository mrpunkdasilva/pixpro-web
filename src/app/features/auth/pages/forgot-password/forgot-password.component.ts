import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionService } from '@core/auth';
import { AuthLayoutComponent } from '@features/auth/layout';
import {
  AlertComponent,
  ButtonComponent,
  CardComponent,
  FormComponent,
  HeadingComponent,
  InlineComponent,
  InputComponent,
  LinkComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    AuthLayoutComponent,
    InlineComponent,
    StackComponent,
    CardComponent,
    HeadingComponent,
    TextComponent,
    FormComponent,
    InputComponent,
    ButtonComponent,
    AlertComponent,
    LinkComponent,
  ],
  templateUrl: './forgot-password.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForgotPasswordComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly session = inject(SessionService);

  readonly pending = signal(false);
  readonly success = signal(false);
  readonly errorKey = signal<string | null>(null);
  readonly submittedEmail = signal('');

  readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
  });

  fieldError(name: 'email'): string {
    const control = this.form.controls[name];
    if (!control.touched || !control.errors) {
      return '';
    }
    if (control.errors['required']) {
      return 'auth.validation.required';
    }
    if (control.errors['email']) {
      return 'auth.validation.email';
    }
    return '';
  }

  async submit(): Promise<void> {
    if (this.pending()) return;
    this.errorKey.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.pending.set(true);
    try {
      const { email } = this.form.getRawValue();
      await this.session.requestPasswordReset(email);
      this.submittedEmail.set(email);
      this.success.set(true);
    } catch (error) {
      this.errorKey.set(
        error instanceof HttpErrorResponse && error.status === 429 ? 'auth.errors.rateLimited' : 'auth.errors.generic',
      );
    } finally {
      this.pending.set(false);
    }
  }
}
