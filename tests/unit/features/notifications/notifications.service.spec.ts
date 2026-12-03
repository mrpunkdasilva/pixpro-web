import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SessionService } from '@core/auth';
import { WebSocketService } from '@core/notifications/websocket.service';
import { NotificationsService } from '@features/notifications/data';
import type { RealtimeNotificationEvent } from '@features/notifications/data';
import { ToastService } from '@features/shared/notifications';

const started = (eventId = 'evt-start', jobId = 'job-1'): RealtimeNotificationEvent => ({
  eventId,
  type: 'processing.started',
  version: 1,
  occurredAt: '2026-11-30T12:00:00.000Z',
  correlationId: 'corr-1',
  payload: { jobId, imageId: 'img-1', status: 'running', startedAt: '2026-11-30T12:00:00.000Z', name: 'Foto.jpg' },
});

const completed = (eventId = 'evt-done', jobId = 'job-1'): RealtimeNotificationEvent => ({
  eventId,
  type: 'processing.completed',
  version: 1,
  occurredAt: '2026-11-30T12:05:00.000Z',
  correlationId: 'corr-1',
  payload: {
    jobId,
    imageId: 'img-1',
    name: 'Foto.jpg',
    resultKeys: { processedKey: 'processed/foto.jpg', processedUrl: 'https://cdn.test/foto.jpg' },
    completedAt: '2026-11-30T12:05:00.000Z',
  },
});

const historyRecord = {
  _id: 'note-1',
  kind: 'processing.completed',
  titleKey: 'completedTitle',
  messageKey: 'completedMessage',
  params: { name: 'Historico.jpg' },
  readAt: null,
  createdAt: '2026-11-29T12:00:00.000Z',
  jobId: 'job-old',
  imageId: 'img-old',
  cursor: 'cursor-old',
};

describe('NotificationsService', () => {
  let service: NotificationsService;
  let http: HttpTestingController;
  let toast: ToastService;
  let infoSpy: jest.SpyInstance;
  let successSpy: jest.SpyInstance;
  let messages: WritableSignal<RealtimeNotificationEvent | null>;
  let socket: {
    messages: WritableSignal<RealtimeNotificationEvent | null>;
    connected: WritableSignal<boolean>;
    connectionError: WritableSignal<boolean>;
    connect: jest.Mock;
    disconnect: jest.Mock;
    clearError: jest.Mock;
  };

  const flushHistory = async (body: unknown = { items: [historyRecord] }): Promise<void> => {
    const request = http.expectOne((req) => req.url === '/api/notifications');
    request.flush(body as Record<string, unknown>);
    TestBed.flushEffects();
    await Promise.resolve();
    await Promise.resolve();
  };

  beforeEach(async () => {
    jest.useFakeTimers();
    window.localStorage.clear();
    messages = signal<RealtimeNotificationEvent | null>(null);
    socket = {
      messages,
      connected: signal(false),
      connectionError: signal(false),
      connect: jest.fn(),
      disconnect: jest.fn(),
      clearError: jest.fn(),
    };

    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: WebSocketService, useValue: socket },
        {
          provide: SessionService,
          useValue: {
            user: signal({ id: 'u-1', email: 'user@pixpro.app', name: 'Maria', role: 'user' }),
            accessToken: signal('access-token'),
          },
        },
      ],
    }).compileComponents();

    service = TestBed.inject(NotificationsService);
    http = TestBed.inject(HttpTestingController);
    toast = TestBed.inject(ToastService);
    infoSpy = jest.spyOn(toast, 'info');
    successSpy = jest.spyOn(toast, 'success');
    TestBed.flushEffects();
  });

  afterEach(() => {
    http.verify();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  it('loads REST history instead of seeds and opens the user socket', async () => {
    expect(service.notifications()).toHaveLength(0);
    expect(socket.connect).toHaveBeenCalledTimes(1);

    await flushHistory();

    expect(service.notifications()).toHaveLength(1);
    expect(service.notifications()[0]?.titleKey).toBe('app.notifications.items.completedTitle');
    expect(service.unreadCount()).toBe(1);
  });

  it('ingests processing.started once per job even when WS and history overlap', async () => {
    await flushHistory();

    messages.set(started());
    TestBed.flushEffects();

    expect(service.unreadCount()).toBe(2);
    expect(infoSpy).toHaveBeenCalledTimes(1);
    expect(infoSpy).toHaveBeenCalledWith(
      'app.notifications.toast.started',
      expect.objectContaining({ name: 'Foto.jpg' }),
      expect.objectContaining({ dedupeKey: 'notification-started:job-1' }),
    );

    messages.set(started());
    TestBed.flushEffects();
    expect(infoSpy).toHaveBeenCalledTimes(1);
    expect(service.unreadCount()).toBe(2);
  });

  it('maps result keys, emits the completed action and refreshes the job', async () => {
    await flushHistory();
    messages.set(completed());
    TestBed.flushEffects();

    const item = service.notifications().find((notification) => notification.jobId === 'job-1');
    expect(item?.kind).toBe('processing-completed');
    expect(item?.resultKeys?.processedUrl).toBe('https://cdn.test/foto.jpg');
    expect(service.refreshTicks()['job-1']).toBe(1);
    expect(successSpy).toHaveBeenCalledWith(
      'app.notifications.toast.completed',
      expect.objectContaining({ name: 'Foto.jpg' }),
      expect.objectContaining({
        dedupeKey: 'notification-completed:job-1',
        action: { labelKey: 'app.notifications.toast.viewJob', link: ['/images', 'img-1', 'result'] },
      }),
    );

    messages.set(completed());
    TestBed.flushEffects();
    expect(successSpy).toHaveBeenCalledTimes(1);
    expect(service.refreshTicks()['job-1']).toBe(1);
  });

  it('filters, reads and removes notifications from the live store', async () => {
    await flushHistory();

    const pending = service.list({ kind: 'processing-completed', unreadOnly: true });
    const listRequest = http.expectOne(
      (req) =>
        req.url === '/api/notifications' &&
        req.params.get('kind') === 'processing.completed' &&
        req.params.get('unreadOnly') === 'true',
    );
    listRequest.flush({
      items: [historyRecord],
      total: 1,
      page: 1,
      limit: 10,
      retentionDays: 30,
      unreadCount: 1,
    });
    const listed = await pending;
    expect(listed.total).toBe(1);
    expect(service.retentionDays()).toBe(30);

    const id = service.notifications()[0]?.id ?? '';
    await service.markRead(id);
    expect(service.unreadCount()).toBe(0);

    await service.markUnread(id);
    expect(service.unreadCount()).toBe(1);

    expect(await service.markAllRead()).toBe(1);
    expect(await service.clearRead()).toBe(1);
    expect(service.notifications()).toHaveLength(0);
  });

  it('sends pagination, search and retention fields to the list API', async () => {
    await flushHistory({ items: [], total: 0, page: 1, limit: 10, retentionDays: 30, unreadCount: 3 });

    const pending = service.list({ page: 2, pageSize: 8, search: '  foto  ', unreadOnly: true });
    const request = http.expectOne(
      (req) =>
        req.url === '/api/notifications' &&
        req.params.get('page') === '2' &&
        req.params.get('limit') === '8' &&
        req.params.get('search') === 'foto' &&
        req.params.get('unreadOnly') === 'true',
    );
    request.flush({
      items: [historyRecord],
      total: 9,
      page: 2,
      limit: 8,
      retentionDays: 30,
      unreadCount: 3,
    });

    await expect(pending).resolves.toMatchObject({ total: 9, page: 2, pageSize: 8, retentionDays: 30 });
    expect(service.retentionDays()).toBe(30);
    expect(service.unreadCount()).toBe(3);
  });

  it('recovers events after the stored cursor and suppresses duplicates', async () => {
    await flushHistory({
      items: [{ ...historyRecord, eventId: 'evt-old' }],
      total: 1,
      page: 1,
      limit: 10,
      retentionDays: 30,
      unreadCount: 1,
    });
    expect(window.localStorage.getItem('pixpro.notifications.cursor.u-1')).toBe('cursor-old');

    socket.connected.set(true);
    TestBed.flushEffects();
    const recovery = http.expectOne(
      (req) => req.url === '/api/notifications' && req.params.get('since') === 'cursor-old',
    );
    recovery.flush({
      items: [
        {
          ...historyRecord,
          _id: 'note-2',
          eventId: 'evt-new',
          jobId: 'job-new',
          createdAt: '2026-11-30T12:00:00.000Z',
          cursor: 'cursor-new',
        },
      ],
      total: 1,
      page: 1,
      limit: 100,
      retentionDays: 30,
      unreadCount: 2,
    });
    await Promise.resolve();
    await Promise.resolve();
    TestBed.flushEffects();

    expect(service.notifications()).toHaveLength(2);
    expect(service.unreadCount()).toBe(2);
    expect(window.localStorage.getItem('pixpro.notifications.cursor.u-1')).toBe('cursor-new');

    messages.set(started('evt-new', 'job-new'));
    TestBed.flushEffects();
    expect(service.notifications()).toHaveLength(2);
  });

  it('keeps the list usable when history recovery fails', () => {
    const request = http.expectOne((req) => req.url === '/api/notifications');
    request.flush('offline', { status: 503, statusText: 'Service Unavailable' });
    TestBed.flushEffects();

    messages.set(started());
    TestBed.flushEffects();

    expect(service.notifications()).toHaveLength(1);
    expect(service.unreadCount()).toBe(1);
  });
});
