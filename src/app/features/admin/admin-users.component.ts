import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '@core/auth';
import {
  AlertComponent,
  ButtonComponent,
  CardComponent,
  ContainerComponent,
  FormComponent,
  HeadingComponent,
  InlineComponent,
  InputComponent,
  LinkComponent,
  MainComponent,
  SelectComponent,
  StackComponent,
  TextComponent,
} from '@shared/ui';
import { UsersApi, type UserRecord, type UserStatus } from '../dashboard/users-api.service';

type CreateField = 'name' | 'email' | 'password';

@Component({
  selector: 'app-admin-users',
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
    InputComponent,
    LinkComponent,
    MainComponent,
    SelectComponent,
    StackComponent,
    TextComponent,
  ],
  templateUrl: './admin-users.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminUsersComponent {
  private readonly api = inject(UsersApi);
  private readonly session = inject(SessionService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly items = signal<UserRecord[]>([]);
  readonly page = signal(1);
  readonly total = signal(0);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.api.pageSize)));
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly errorKey = signal('');
  readonly noticeKey = signal('');
  readonly editor = signal<'create' | UserRecord | null>(null);
  readonly removing = signal<UserRecord | null>(null);
  readonly createForm = this.fb.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(150)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    password: ['', [Validators.required, Validators.maxLength(1024)]],
    status: this.fb.control<UserStatus>('ACTIVE'),
  });
  readonly editForm = this.fb.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(150)]],
    status: this.fb.control<UserStatus>('ACTIVE'),
  });

  constructor() {
    void this.load(1);
  }

  async load(page = this.page()): Promise<void> {
    if (this.loading() || this.saving()) return;
    this.loading.set(true);
    this.errorKey.set('');
    try {
      const result = await firstValueFrom(this.api.list(page));
      this.page.set(page);
      this.items.set(result.items);
      this.total.set(result.totalItems);
    } catch {
      this.errorKey.set('app.users.loadError');
    } finally {
      this.loading.set(false);
    }
  }

  openCreate(): void {
    this.createForm.reset();
    this.editor.set('create');
    this.removing.set(null);
  }

  openEdit(user: UserRecord): void {
    this.editForm.reset({ name: user.name, status: user.status });
    this.editor.set(user);
    this.removing.set(null);
  }

  createFieldError(field: CreateField): string {
    const { touched, errors } = this.createForm.controls[field];
    if (!touched || !errors) return '';
    if (errors['required'] || errors['pattern']) return 'auth.validation.required';
    if (errors['email']) return 'auth.validation.email';
    if (errors['maxlength']) return 'auth.validation.maxLength';
    return '';
  }

  async create(): Promise<void> {
    if (this.loading() || this.saving()) return;
    const { name, email } = this.createForm.getRawValue();
    this.createForm.patchValue({ name: name.trim(), email: email.trim() });
    if (this.createForm.invalid) {
      this.errorKey.set('');
      this.createForm.markAllAsTouched();
      return;
    }
    await this.runMutation(async () => {
      const user = await firstValueFrom(this.api.create(this.createForm.getRawValue()));
      this.total.update((value) => value + 1);
      if (this.page() === 1) this.items.update((items) => [user, ...items].slice(0, this.api.pageSize));
      this.createForm.reset();
      this.editor.set(null);
    });
  }

  async update(user: UserRecord): Promise<void> {
    if (this.editForm.invalid || this.loading()) return;
    const input = this.editForm.getRawValue();
    await this.runMutation(async () => {
      const saved = await firstValueFrom(this.api.update(user.id, { ...input, name: input.name.trim() }));
      this.items.update((items) => items.map((item) => (item.id === saved.id ? saved : item)));
      if (saved.id === this.session.user()?.id) this.session.updateName(saved.name);
      this.editor.set(null);
    });
  }

  requestRemoval(user: UserRecord): void {
    this.editor.set(null);
    this.removing.set(user);
  }

  async remove(user: UserRecord): Promise<void> {
    if (this.loading()) return;
    await this.runMutation(async () => {
      await firstValueFrom(this.api.delete(user.id));
      this.items.update((items) => items.filter((item) => item.id !== user.id));
      this.total.update((value) => Math.max(0, value - 1));
      this.removing.set(null);
    });
  }

  private async runMutation(action: () => Promise<void>): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.noticeKey.set('');
    this.errorKey.set('');
    try {
      await action();
      this.noticeKey.set('app.users.saved');
    } catch (error: unknown) {
      this.errorKey.set(
        error instanceof HttpErrorResponse && error.status === 409 ? 'auth.register.emailTaken' : 'app.users.saveError',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
