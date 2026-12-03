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
  selector: 'app-login',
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
  templateUrl: './login.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly pending = signal(false);
  readonly errorKey = signal<string | null>(null);

  readonly logoutFailed = this.route.snapshot.queryParamMap.has('logoutFailed');
  readonly registered = this.route.snapshot.queryParamMap.has('registered');
  private readonly requestedUrl = this.route.snapshot.queryParamMap.get('returnUrl');
  readonly returnUrl =
    this.requestedUrl?.startsWith('/') && !this.requestedUrl.startsWith('//') && !this.requestedUrl.startsWith('/\\')
      ? this.requestedUrl
      : '/dashboard';

  readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
    remember: [false],
  });

  fieldError(name: 'email' | 'password'): string {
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
      const { email, password, remember } = this.form.getRawValue();
      await this.session.login(email, password, remember);
      await this.router.navigateByUrl(this.returnUrl);
    } catch (error) {
      this.errorKey.set(
        error instanceof HttpErrorResponse && error.status === 401
          ? 'auth.login.invalidCredentials'
          : error instanceof HttpErrorResponse && error.status === 429
            ? 'auth.errors.rateLimited'
            : 'auth.errors.generic',
      );
    } finally {
      this.pending.set(false);
    }
  }
}
