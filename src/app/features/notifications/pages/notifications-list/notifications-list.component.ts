import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { merge } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

import { ToastService } from '@features/shared/notifications';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ContainerComponent,
  HeadingComponent,
  InlineComponent,
  InputComponent,
  LinkComponent,
  MainComponent,
  PaginationComponent,
  SelectComponent,
  SkeletonComponent,
  StackComponent,
  SwitchComponent,
  TextComponent,
} from '@shared/ui';
import type { BadgeVariant } from '@shared/ui';

import type { AppNotification, NotificationKind } from '../../data';
import { NotificationsService } from '../../data';

type KindFilter = NotificationKind | 'all';

@Component({
  selector: 'app-notifications-list',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    DatePipe,
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ContainerComponent,
    HeadingComponent,
    InlineComponent,
    InputComponent,
    LinkComponent,
    MainComponent,
    PaginationComponent,
    SelectComponent,
    SkeletonComponent,
    StackComponent,
    SwitchComponent,
    TextComponent,
  ],
  templateUrl: './notifications-list.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsListComponent {
  private readonly notificationsService = inject(NotificationsService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly pageSize = 8;
  readonly kinds: KindFilter[] = ['all', 'processing-started', 'processing-completed'];
  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly kindControl = new FormControl<KindFilter>('all', { nonNullable: true });
  readonly unreadControl = new FormControl(false, { nonNullable: true });

  readonly loading = signal(true);
  readonly error = signal(false);
  readonly items = signal<AppNotification[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize)));
  readonly unreadCount = this.notificationsService.unreadCount;
  readonly retentionDays = computed(() => this.notificationsService.retentionDays?.() ?? null);
  readonly busyId = signal<string | null>(null);
  readonly clearing = signal(false);
  readonly hasFilters = computed(
    () => this.searchControl.value.trim().length > 0 || this.kindControl.value !== 'all' || this.unreadControl.value,
  );

  constructor() {
    merge(
      this.searchControl.valueChanges.pipe(debounceTime(300), distinctUntilChanged()),
      this.kindControl.valueChanges,
      this.unreadControl.valueChanges,
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        void this.load(1);
      });
    void this.load();
  }

  async load(page = this.page()): Promise<void> {
    this.loading.set(true);
    this.error.set(false);
    try {
      const result = await this.notificationsService.list({
        search: this.searchControl.value,
        kind: this.kindControl.value,
        unreadOnly: this.unreadControl.value,
        page,
        pageSize: this.pageSize,
      });
      this.items.set(result.items);
      this.total.set(result.total);
      this.page.set(result.page);
    } catch {
      this.error.set(true);
      this.items.set([]);
      this.total.set(0);
    } finally {
      this.loading.set(false);
    }
  }

  changePage(page: number): void {
    void this.load(page);
  }

  retryLoad(): void {
    void this.load();
  }

  clearFilters(): void {
    this.searchControl.setValue('');
    this.kindControl.setValue('all');
    this.unreadControl.setValue(false);
  }

  async toggleRead(item: AppNotification): Promise<void> {
    if (this.busyId() !== null) {
      return;
    }
    this.busyId.set(item.id);
    try {
      if (item.read) {
        await this.notificationsService.markUnread(item.id);
      } else {
        await this.notificationsService.markRead(item.id);
      }
      await this.load();
    } catch {
      this.toast.danger('app.notifications.toast.updateError');
    } finally {
      this.busyId.set(null);
    }
  }

  async markAllRead(): Promise<void> {
    if (this.clearing()) {
      return;
    }
    this.clearing.set(true);
    try {
      await this.notificationsService.markAllRead();
      this.toast.success('app.notifications.toast.allRead');
      await this.load();
    } catch {
      this.toast.danger('app.notifications.toast.updateError');
    } finally {
      this.clearing.set(false);
    }
  }

  async clearRead(): Promise<void> {
    if (this.clearing()) {
      return;
    }
    this.clearing.set(true);
    try {
      await this.notificationsService.clearRead();
      this.toast.success('app.notifications.toast.cleared');
      await this.load(1);
    } catch {
      this.toast.danger('app.notifications.toast.updateError');
    } finally {
      this.clearing.set(false);
    }
  }

  async remove(item: AppNotification): Promise<void> {
    if (this.busyId() !== null) {
      return;
    }
    this.busyId.set(item.id);
    try {
      await this.notificationsService.remove(item.id);
      this.toast.success('app.notifications.toast.deleted');
      const nextPage = this.items().length === 1 && this.page() > 1 ? this.page() - 1 : this.page();
      await this.load(nextPage);
    } catch {
      this.toast.danger('app.notifications.toast.deleteError');
    } finally {
      this.busyId.set(null);
    }
  }

  kindVariant(kind: NotificationKind): BadgeVariant {
    switch (kind) {
      case 'processing-completed':
        return 'success';
      case 'processing-failed':
        return 'danger';
      case 'processing-started':
        return 'info';
      default:
        return 'neutral';
    }
  }

  kindKey(kind: NotificationKind): string {
    return `app.notifications.kind.${kind}`;
  }

  cardClasses(item: AppNotification): string {
    const base = 'relative overflow-hidden rounded-lg border p-4 shadow-sm transition-colors sm:p-5';
    return item.read
      ? `${base} border-[color:var(--color-border)] bg-surface`
      : `${base} border-[color-mix(in_srgb,var(--brand-indigo)_35%,var(--color-border))] bg-[color-mix(in_srgb,var(--brand-indigo)_6%,var(--color-surface))] shadow-md`;
  }

  accentClasses(item: AppNotification): string {
    return item.read ? 'absolute inset-y-0 left-0 w-1 bg-transparent' : 'absolute inset-y-0 left-0 w-1 bg-brand-indigo';
  }

  iconClasses(item: AppNotification): string {
    const base = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full';
    switch (item.kind) {
      case 'processing-completed':
        return `${base} bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-[color:var(--success)]`;
      case 'processing-failed':
        return `${base} bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[color:var(--danger)]`;
      case 'processing-started':
        return `${base} bg-[color-mix(in_srgb,var(--info)_12%,transparent)] text-[color:var(--info)]`;
      default:
        return `${base} bg-[color-mix(in_srgb,var(--color-text-muted)_20%,transparent)] text-[color:var(--color-text-muted)]`;
    }
  }

  actionLink(item: AppNotification): string | null {
    if (item.kind === 'processing-completed' && item.imageId) {
      return `/images/${item.imageId}/result`;
    }
    if (item.jobId) {
      return `/processing/${item.jobId}`;
    }
    if (item.imageId) {
      return `/images/${item.imageId}`;
    }
    return null;
  }
}
