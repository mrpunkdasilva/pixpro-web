import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionService } from '@core/auth';
import { AuthLayoutComponent } from '@features/auth/layout';
import {
  AlertComponent,
  ButtonComponent,
  CardComponent,
  CheckboxComponent,
  FormComponent,
  HeadingComponent,
  InlineComponent,
  InputComponent,
  LinkComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';

@Component({
  selector: 'app-register',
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
    CheckboxComponent,
    ButtonComponent,
    AlertComponent,
    LinkComponent,
  ],
  templateUrl: './register.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegisterComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  readonly pending = signal(false);
  readonly errorKey = signal<string | null>(null);

  readonly form = this.fb.group(
    {
      name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
      password: ['', [Validators.required, Validators.minLength(8), Validators.pattern(/^(?=.*\p{L})(?=.*\d).+$/u)]],
      confirm: ['', Validators.required],
      terms: [false, Validators.requiredTrue],
    },
    { validators: (form) => (form.get('password')?.value === form.get('confirm')?.value ? null : { mismatch: true }) },
  );

  fieldError(name: 'name' | 'email' | 'password' | 'confirm' | 'terms'): string {
    const control = this.form.controls[name];
    if (name === 'confirm' && control.touched && control.value && this.form.hasError('mismatch')) {
      return 'auth.validation.passwordMismatch';
    }
    if (!control.touched || !control.errors) {
      return '';
    }
    if (name === 'terms' && control.errors['required']) {
      return 'auth.validation.terms';
    }
    if (control.errors['required']) {
      return 'auth.validation.required';
    }
    if (control.errors['email']) {
      return 'auth.validation.email';
    }
    if (control.errors['maxlength']) return 'auth.validation.maxLength';
    if (control.errors['pattern']) return 'auth.validation.passwordPattern';
    if (control.errors['minlength']) {
      return name === 'name' ? 'auth.validation.minLength2' : 'auth.validation.minLength8';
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
      const { name, email, password } = this.form.getRawValue();
      await this.session.register({ name, email, password });
      await this.router.navigate(['/login'], { queryParams: { registered: true } });
    } catch (error) {
      this.errorKey.set(
        error instanceof HttpErrorResponse && error.status === 409
          ? 'auth.register.emailTaken'
          : error instanceof HttpErrorResponse && error.status === 429
            ? 'auth.errors.rateLimited'
            : 'auth.errors.generic',
      );
    } finally {
      this.pending.set(false);
    }
  }
}
