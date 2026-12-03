import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal, type OnDestroy } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '@core/auth';
import { NotificationsStore } from '@core/notifications/notifications.store';
import { WebSocketService } from '@core/notifications/websocket.service';
import { environment } from '@env';
import type { Paginated } from '@features/shared/data';

import type {
  AppNotification,
  NotificationInput,
  NotificationKind,
  NotificationPage,
  NotificationQuery,
  NotificationResultKeys,
} from './notification.models';

export const NOTIFICATION_HISTORY_LIMIT = 10;
export const NOTIFICATION_RECOVERY_LIMIT = 100;

@Injectable({ providedIn: 'root' })
export class NotificationsService implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly store = inject(NotificationsStore);
  private readonly socket = inject(WebSocketService);
  private readonly session = inject(SessionService);
  private readonly retention = signal<number | null>(null);

  private activeUserId: string | null = null;
  private readonly onStorage = (event: StorageEvent): void => {
    if (event.key !== 'pixpro.session') return;
    this.store.reset();
    this.retention.set(null);
    this.socket.disconnect();
    this.activeUserId = null;
  };

  readonly notifications = this.store.notifications;
  readonly unreadCount = this.store.unreadCount;
  readonly connectionError = this.socket.connectionError;
  readonly refreshTicks = computed(() => this.store.refreshTicks());
  readonly retentionDays = this.retention.asReadonly();

  constructor() {
    effect(() => {
      const userId = this.session.user()?.id ?? null;
      const token = this.session.accessToken();
      if (userId === this.activeUserId) return;

      this.activeUserId = userId;
      this.store.reset();
      this.retention.set(null);
      this.socket.disconnect();
      if (userId && token) {
        this.socket.connect();
        void this.loadHistory();
      }
    });

    effect(() => {
      const event = this.socket.messages();
      if (event) this.store.ingest(event);
    });

    effect(() => {
      if (this.socket.connected()) void this.recoverMissed();
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', this.onStorage);
    }
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', this.onStorage);
    }
  }

  /** Lista paginada/filtrada no servidor; nada é filtrado sobre as seeds locais. */
  async list(query: NotificationQuery = {}): Promise<Paginated<AppNotification>> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.max(1, Math.min(100, query.pageSize ?? NOTIFICATION_HISTORY_LIMIT));
    const params = this.listParams(query, page, pageSize);
    const response = await firstValueFrom(this.http.get<unknown>(`${environment.apiUrl}/notifications`, { params }));
    const result = normalizeHistoryPage(response, { page, pageSize });
    this.store.mergeHistory(result.items, result.unreadCount);
    this.retention.set(result.retentionDays);
    if (this.isUnfilteredFirstPage(query, page)) {
      this.persistNewestCursor(result.items);
    }
    return result;
  }

  async get(id: string): Promise<AppNotification> {
    const notification = this.store.notifications().find((item) => item.id === id);
    if (!notification) throw new Error('notification_not_found');
    return notification;
  }

  async create(input: NotificationInput): Promise<AppNotification> {
    return this.store.create(input);
  }

  async markRead(id: string): Promise<AppNotification> {
    return this.store.markRead(id);
  }

  async markUnread(id: string): Promise<AppNotification> {
    return this.store.markUnread(id);
  }

  async markAllRead(): Promise<number> {
    return this.store.markAllRead();
  }

  async remove(id: string): Promise<void> {
    this.store.remove(id);
  }

  async clearRead(): Promise<number> {
    return this.store.clearRead();
  }

  kindLabelKey(kind: NotificationKind): string {
    return `app.notifications.kind.${kind}`;
  }

  /** Carrega a primeira página após login e mantém o cursor da sessão. */
  async loadHistory(): Promise<void> {
    try {
      const response = await firstValueFrom(
        this.http.get<unknown>(`${environment.apiUrl}/notifications`, {
          params: new HttpParams().set('page', '1').set('limit', String(NOTIFICATION_HISTORY_LIMIT)),
        }),
      );
      const page = normalizeHistoryPage(response, {
        page: 1,
        pageSize: NOTIFICATION_HISTORY_LIMIT,
      });
      this.store.mergeHistory(page.items, page.unreadCount);
      this.retention.set(page.retentionDays);
      this.persistNewestCursor(page.items);
    } catch {
      // Histórico indisponível não impede o badge/toast em tempo real.
    }
  }

  private async recoverMissed(): Promise<void> {
    const cursor = this.readStoredCursor();
    if (!cursor) return;
    try {
      const response = await firstValueFrom(
        this.http.get<unknown>(`${environment.apiUrl}/notifications`, {
          params: new HttpParams().set('since', cursor).set('limit', String(NOTIFICATION_RECOVERY_LIMIT)),
        }),
      );
      const page = normalizeHistoryPage(response, {
        page: 1,
        pageSize: NOTIFICATION_RECOVERY_LIMIT,
      });
      this.store.mergeHistory(page.items, page.unreadCount);
      this.retention.set(page.retentionDays);
      this.persistNewestCursor(page.items);
    } catch {
      // A próxima reconexão tenta novamente a partir do mesmo cursor.
    }
  }

  private listParams(query: NotificationQuery, page: number, pageSize: number): HttpParams {
    let params = new HttpParams().set('page', String(page)).set('limit', String(pageSize));
    const kind = query.kind ?? 'all';
    if (kind !== 'all') params = params.set('kind', kind.replace(/-/g, '.'));
    if (query.unreadOnly) params = params.set('unreadOnly', 'true');
    const search = query.search?.trim();
    if (search) params = params.set('search', search);
    return params;
  }

  private isUnfilteredFirstPage(query: NotificationQuery, page: number): boolean {
    return page === 1 && (query.kind ?? 'all') === 'all' && !query.unreadOnly && !query.search?.trim();
  }

  private cursorKey(): string | null {
    return this.activeUserId ? `pixpro.notifications.cursor.${this.activeUserId}` : null;
  }

  private readStoredCursor(): string | null {
    const key = this.cursorKey();
    if (!key || typeof window === 'undefined') return null;
    return window.localStorage.getItem(key);
  }

  private persistNewestCursor(items: AppNotification[]): void {
    const key = this.cursorKey();
    if (!key || typeof window === 'undefined') return;
    const newest = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).find((item) => item.cursor);
    if (newest?.cursor) window.localStorage.setItem(key, newest.cursor);
  }
}

export function normalizeHistoryPage(
  response: unknown,
  defaults: { page: number; pageSize: number } = { page: 1, pageSize: NOTIFICATION_HISTORY_LIMIT },
): NotificationPage {
  const raw = response && typeof response === 'object' ? (response as Record<string, unknown>) : {};
  const rawItems = Array.isArray(response) ? response : (raw['items'] ?? raw['notifications'] ?? []);
  const items = Array.isArray(rawItems)
    ? rawItems.map(normalizeHistoryItem).filter((item): item is AppNotification => item !== null)
    : [];

  return {
    items,
    total: numberValue(raw['total']) ?? numberValue(raw['totalItems']) ?? items.length,
    page: numberValue(raw['page']) ?? numberValue(raw['currentPage']) ?? defaults.page,
    pageSize: numberValue(raw['limit']) ?? numberValue(raw['pageSize']) ?? defaults.pageSize,
    retentionDays: numberValue(raw['retentionDays']),
    unreadCount: numberValue(raw['unreadCount']),
  };
}

export function normalizeHistory(response: unknown): AppNotification[] {
  return normalizeHistoryPage(response).items;
}

function normalizeHistoryItem(value: unknown): AppNotification | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const id = stringValue(raw['id']) ?? stringValue(raw['_id']);
  const rawKind = stringValue(raw['kind']);
  if (!id || !rawKind) return null;
  const kind = normalizeKind(rawKind);
  if (!kind) return null;
  const params = isRecord(raw['params']) ? raw['params'] : {};
  const basename = itemBasename(kind);

  return {
    id,
    kind,
    titleKey: keyWithItemsPrefix(stringValue(raw['titleKey']), `${basename}Title`),
    messageKey: keyWithItemsPrefix(stringValue(raw['messageKey']), `${basename}Message`),
    params,
    read: raw['read'] === true || (raw['readAt'] !== null && raw['readAt'] !== undefined && raw['readAt'] !== ''),
    createdAt: stringValue(raw['createdAt']) ?? new Date().toISOString(),
    jobId: stringValue(raw['jobId']),
    imageId: stringValue(raw['imageId']),
    correlationId: stringValue(raw['correlationId']),
    cursor: stringValue(raw['cursor']) ?? stringValue(raw['eventId']),
    eventId: stringValue(raw['eventId']),
    startedAt: stringValue(raw['startedAt']),
    completedAt: stringValue(raw['completedAt']),
    resultKeys: normalizeResultKeys(raw['resultKeys']),
  };
}

function normalizeKind(value: string): NotificationKind | null {
  const kind = value.replace(/\./g, '-');
  if (
    kind === 'processing-started' ||
    kind === 'processing-completed' ||
    kind === 'processing-failed' ||
    kind === 'system'
  ) {
    return kind;
  }
  return null;
}

function itemBasename(kind: NotificationKind): string {
  if (kind === 'processing-completed') return 'completed';
  if (kind === 'processing-failed') return 'failed';
  if (kind === 'system') return 'system';
  return 'started';
}

function keyWithItemsPrefix(value: string | null, fallback: string): string {
  const key = value ?? fallback;
  return key.startsWith('app.notifications.') ? key : `app.notifications.items.${key}`;
}

function normalizeResultKeys(value: unknown): NotificationResultKeys | null {
  if (!isRecord(value)) return null;
  return {
    processedKey: stringValue(value['processedKey']) ?? undefined,
    processedUrl: stringValue(value['processedUrl']) ?? undefined,
    detections: value['detections'],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function numberValue(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
