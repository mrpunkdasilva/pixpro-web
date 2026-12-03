import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionService } from '@core/auth';
import { AuthLayoutComponent } from '@features/auth/layout';
import {
  AlertComponent,
  ButtonComponent,
  CardComponent,
  FormComponent,
  HeadingComponent,
  InputComponent,
  LinkComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    AuthLayoutComponent,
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
  templateUrl: './reset-password.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPasswordComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly token = signal(this.route.snapshot.queryParamMap.get('token'));
  readonly pending = signal(false);
  readonly errorKey = signal<string | null>(null);

  readonly form = this.fb.group(
    {
      password: ['', [Validators.required, Validators.minLength(8), Validators.pattern(/^(?=.*\p{L})(?=.*\d).+$/u)]],
      confirm: ['', Validators.required],
    },
    { validators: (form) => (form.get('password')?.value === form.get('confirm')?.value ? null : { mismatch: true }) },
  );

  fieldError(name: 'password' | 'confirm'): string {
    const control = this.form.controls[name];
    if (name === 'confirm' && control.touched && control.value && this.form.hasError('mismatch')) {
      return 'auth.validation.passwordMismatch';
    }
    if (!control.touched || !control.errors) {
      return '';
    }
    if (control.errors['required']) {
      return 'auth.validation.required';
    }
    if (control.errors['pattern']) return 'auth.validation.passwordPattern';
    if (control.errors['minlength']) {
      return 'auth.validation.minLength8';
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
    const token = this.token();
    if (!token) {
      return;
    }
    this.pending.set(true);
    try {
      const { password } = this.form.getRawValue();
      await this.session.resetPassword(token, password);
      await this.router.navigateByUrl('/login');
    } catch (error) {
      this.errorKey.set(
        error instanceof HttpErrorResponse && error.status === 400
          ? 'auth.reset.invalidTokenBody'
          : 'auth.errors.generic',
      );
    } finally {
      this.pending.set(false);
    }
  }
}
