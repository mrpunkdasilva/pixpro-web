import { Injectable, computed, inject, signal } from '@angular/core';

import { uid } from '@features/shared/data';
import { ToastService } from '../../features/shared/notifications/toast.service';
import type {
  AppNotification,
  NotificationEnvelope,
  NotificationInput,
  NotificationKind,
  NotificationResultKeys,
  RealtimeNotificationEvent,
} from '../../features/notifications/data/notification.models';

/** Estado único das notificações: histórico REST + eventos em tempo real. */
@Injectable({ providedIn: 'root' })
export class NotificationsStore {
  private readonly toast = inject(ToastService);
  private readonly state = signal<AppNotification[]>([]);
  private readonly seenKeys = signal<Set<string>>(new Set());
  private readonly seenEvents = signal<Set<string>>(new Set());
  private readonly refreshState = signal<Record<string, number>>({});
  private readonly unreadTotal = signal<number | null>(null);

  readonly notifications = this.state.asReadonly();
  readonly refreshTicks = this.refreshState.asReadonly();
  readonly unreadCount = computed(() => {
    const local = this.state().filter((item) => !item.read).length;
    const server = this.unreadTotal();
    return server === null ? local : Math.max(server, local);
  });
  readonly lastCursor = computed(() => {
    const newest = [...this.state()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return newest?.cursor ?? null;
  });

  reset(): void {
    this.state.set([]);
    this.seenKeys.set(new Set());
    this.seenEvents.set(new Set());
    this.refreshState.set({});
    this.unreadTotal.set(null);
  }

  mergeHistory(items: AppNotification[], unreadCount?: number | null): void {
    const seenEvents = new Set(this.seenEvents());
    const seenKeys = new Set(this.seenKeys());
    const additions: AppNotification[] = [];
    for (const item of items) {
      const eventKey = item.eventId ?? item.id;
      const kindKey = dedupeKey(item.kind, item.jobId);
      if (seenEvents.has(eventKey)) continue;
      if (!item.eventId && kindKey && seenKeys.has(kindKey)) continue;
      seenEvents.add(eventKey);
      if (kindKey) seenKeys.add(kindKey);
      additions.push(item);
    }
    if (additions.length) {
      this.state.update((current) => this.upsert(current, additions));
      this.seenEvents.set(seenEvents);
      this.seenKeys.set(seenKeys);
    }
    if (typeof unreadCount === 'number') this.unreadTotal.set(unreadCount);
  }

  ingest(event: RealtimeNotificationEvent): AppNotification | null {
    const notification = mapEvent(event);
    if (!notification || this.seenEvents().has(event.eventId)) return null;

    this.seenEvents.set(new Set(this.seenEvents()).add(event.eventId));
    this.state.update((current) => this.upsert(current, [notification]));
    this.unreadTotal.update((total) => (total === null ? null : total + 1));

    const key = dedupeKey(notification.kind, notification.jobId);
    const isNew = key ? !this.seenKeys().has(key) : true;
    if (key && isNew) this.seenKeys.set(new Set(this.seenKeys()).add(key));
    if (!isNew) return notification;

    const params = notification.params;
    if (notification.kind === 'processing-started') {
      this.toast.info('app.notifications.toast.started', params, {
        dedupeKey: `notification-started:${notification.jobId}`,
      });
    } else if (notification.kind === 'processing-completed') {
      this.toast.success('app.notifications.toast.completed', params, {
        dedupeKey: `notification-completed:${notification.jobId}`,
        action: {
          labelKey: 'app.notifications.toast.viewJob',
          link: notification.imageId
            ? ['/images', notification.imageId, 'result']
            : ['/processing', notification.jobId ?? ''],
        },
      });
      this.bumpRefresh(notification.jobId);
    } else if (notification.kind === 'processing-failed') {
      this.toast.danger('app.notifications.toast.failed', params, {
        dedupeKey: `notification-failed:${notification.jobId}`,
      });
      this.bumpRefresh(notification.jobId);
    }
    return notification;
  }

  create(input: NotificationInput): AppNotification {
    const notification: AppNotification = {
      id: uid('notification'),
      kind: input.kind,
      titleKey: input.titleKey,
      messageKey: input.messageKey,
      params: input.params ?? {},
      read: false,
      createdAt: new Date().toISOString(),
      jobId: input.jobId ?? null,
      imageId: input.imageId ?? null,
      correlationId: null,
      cursor: null,
      eventId: null,
      startedAt: null,
      completedAt: null,
      resultKeys: null,
    };
    this.state.update((items) => this.upsert(items, [notification]));
    this.unreadTotal.update((total) => (total === null ? null : total + 1));
    return notification;
  }

  markRead(id: string): AppNotification {
    const current = this.find(id);
    const updated = this.patch(id, (item) => ({ ...item, read: true }));
    if (!current.read) this.unreadTotal.update((total) => (total === null ? null : Math.max(0, total - 1)));
    return updated;
  }

  markUnread(id: string): AppNotification {
    const current = this.find(id);
    const updated = this.patch(id, (item) => ({ ...item, read: false }));
    if (current.read) this.unreadTotal.update((total) => (total === null ? null : total + 1));
    return updated;
  }

  markAllRead(): number {
    let changed = 0;
    this.state.update((items) =>
      items.map((item) => {
        if (item.read) return item;
        changed += 1;
        return { ...item, read: true };
      }),
    );
    if (changed > 0) this.unreadTotal.update((total) => (total === null ? null : Math.max(0, total - changed)));
    return changed;
  }

  remove(id: string): void {
    const current = this.find(id);
    this.state.update((items) => items.filter((item) => item.id !== id));
    if (!current.read) this.unreadTotal.update((total) => (total === null ? null : Math.max(0, total - 1)));
  }

  clearRead(): number {
    const before = this.state().length;
    this.state.update((items) => items.filter((item) => !item.read));
    return before - this.state().length;
  }

  private find(id: string): AppNotification {
    const item = this.state().find((candidate) => candidate.id === id);
    if (!item) throw new Error('notification_not_found');
    return item;
  }

  private bumpRefresh(jobId: string | null): void {
    if (!jobId) return;
    this.refreshState.update((current) => ({ ...current, [jobId]: (current[jobId] ?? 0) + 1 }));
  }

  private patch(id: string, updater: (item: AppNotification) => AppNotification): AppNotification {
    let updated: AppNotification | null = null;
    this.state.update((items) =>
      items.map((item) => {
        if (item.id !== id) return item;
        updated = updater(item);
        return updated;
      }),
    );
    if (!updated) throw new Error('notification_not_found');
    return updated;
  }

  private upsert(current: AppNotification[], additions: AppNotification[]): AppNotification[] {
    const next = [...current];
    for (const addition of additions) {
      const index = next.findIndex((item) => item.id === addition.id);
      if (index >= 0) {
        next[index] = { ...addition, read: next[index].read || addition.read };
      } else {
        next.push(addition);
      }
    }
    return next.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

function dedupeKey(kind: NotificationKind, jobId: string | null): string | null {
  return jobId ? `${kind}:${jobId}` : null;
}

function mapEvent(event: RealtimeNotificationEvent): AppNotification | null {
  const kind = normalizeKind(event.type);
  if (!kind) return null;
  const payload = (event.payload ?? {}) as Record<string, unknown>;
  const jobId = asString(payload['jobId']);
  const imageId = asString(payload['imageId']);
  const name = asString(payload['name']) ?? imageId ?? jobId ?? '';
  const isStarted = kind === 'processing-started';
  const isCompleted = kind === 'processing-completed';

  return {
    id: `event-${event.eventId}`,
    kind,
    titleKey: `app.notifications.items.${isStarted ? 'startedTitle' : isCompleted ? 'completedTitle' : 'failedTitle'}`,
    messageKey: `app.notifications.items.${isStarted ? 'startedMessage' : isCompleted ? 'completedMessage' : 'failedMessage'}`,
    params: { name, reason: asString(payload['reason']) ?? '' },
    read: false,
    createdAt: event.occurredAt,
    jobId,
    imageId,
    correlationId: event.correlationId ?? asString(payload['correlationId']),
    cursor: event.eventId,
    eventId: event.eventId,
    startedAt: isStarted ? (asString(payload['startedAt']) ?? event.occurredAt) : null,
    completedAt: isCompleted ? (asString(payload['completedAt']) ?? event.occurredAt) : null,
    resultKeys: isCompleted ? asResultKeys(payload['resultKeys']) : null,
  };
}

function normalizeKind(type: string): NotificationKind | null {
  const normalized = type.replace(/\./g, '-');
  if (
    normalized === 'processing-started' ||
    normalized === 'processing-completed' ||
    normalized === 'processing-failed'
  ) {
    return normalized;
  }
  return null;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asResultKeys(value: unknown): NotificationResultKeys | null {
  if (!value || typeof value !== 'object') return null;
  const keys = value as Record<string, unknown>;
  return {
    processedKey: asString(keys['processedKey']) ?? undefined,
    processedUrl: asString(keys['processedUrl']) ?? undefined,
    detections: keys['detections'],
  };
}

export type { NotificationEnvelope };
