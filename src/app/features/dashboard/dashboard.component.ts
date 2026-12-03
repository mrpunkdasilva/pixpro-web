import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '@core/auth';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ContainerComponent,
  FormComponent,
  HeadingComponent,
  InlineComponent,
  InputComponent,
  LinkComponent,
  MainComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';
import { UsersApi } from './users-api.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    TranslatePipe,
    ReactiveFormsModule,
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ContainerComponent,
    FormComponent,
    HeadingComponent,
    InlineComponent,
    InputComponent,
    LinkComponent,
    MainComponent,
    StackComponent,
    TextComponent,
  ],
  templateUrl: './dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent {
  readonly session = inject(SessionService);
  private readonly api = inject(UsersApi);
  private readonly router = inject(Router);
  readonly saving = signal(false);
  readonly leaving = signal(false);
  readonly loading = signal(false);
  readonly saved = signal(false);
  readonly error = signal(false);
  readonly form = new FormGroup({
    name: new FormControl(this.session.user()?.name ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(150)],
    }),
  });

  constructor() {
    void this.loadProfile();
  }

  async loadProfile(): Promise<void> {
    const user = this.session.user();
    if (!user || this.loading()) return;
    this.loading.set(true);
    this.error.set(false);
    try {
      const profile = await firstValueFrom(this.api.get(user.id));
      if (this.session.user()?.id === user.id) {
        this.form.controls.name.setValue(profile.name);
        this.session.updateName(profile.name);
      }
    } catch (error) {
      // O perfil do login está disponível antes da projeção de um cadastro recente.
      this.error.set(!(error instanceof HttpErrorResponse && error.status === 404));
    } finally {
      this.loading.set(false);
    }
  }

  async save(): Promise<void> {
    const user = this.session.user();
    const name = this.form.controls.name.value.trim();
    if (!user || !name || this.form.invalid || this.loading() || this.saving()) return;
    this.saving.set(true);
    this.error.set(false);
    this.saved.set(false);
    try {
      const profile = await firstValueFrom(this.api.update(user.id, { name }));
      if (this.session.user()?.id === user.id) {
        this.session.updateName(profile.name);
        this.saved.set(true);
      }
    } catch {
      this.error.set(true);
    } finally {
      this.saving.set(false);
    }
  }

  async logout(): Promise<void> {
    if (this.leaving()) return;
    this.leaving.set(true);
    try {
      await this.session.logout();
      await this.router.navigateByUrl('/login');
    } catch {
      await this.router.navigate(['/login'], { queryParams: { logoutFailed: true } });
    } finally {
      this.leaving.set(false);
    }
  }
}
