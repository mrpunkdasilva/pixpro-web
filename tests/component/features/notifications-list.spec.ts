import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';

import { NotificationsListComponent } from '@features/notifications/pages/notifications-list';
import type { AppNotification } from '@features/notifications/data';
import { NotificationsService } from '@features/notifications/data';
import { ToastService } from '@features/shared/notifications';

const notification = (overrides: Partial<AppNotification> = {}): AppNotification => ({
  id: 'notification-1',
  kind: 'processing-completed',
  titleKey: 'app.notifications.items.completedTitle',
  messageKey: 'app.notifications.items.completedMessage',
  params: { name: 'Foto.jpg' },
  read: false,
  createdAt: '2026-01-01T10:00:00.000Z',
  jobId: 'job-1',
  imageId: 'img-1',
  correlationId: null,
  cursor: null,
  eventId: null,
  startedAt: null,
  completedAt: null,
  resultKeys: null,
  ...overrides,
});

const notificationsStub = {
  list: jest.fn(),
  markRead: jest.fn(),
  markUnread: jest.fn(),
  markAllRead: jest.fn(),
  clearRead: jest.fn(),
  remove: jest.fn(),
  unreadCount: signal(2),
  retentionDays: signal(30),
};

const toastStub = {
  success: jest.fn(),
  info: jest.fn(),
  warning: jest.fn(),
  danger: jest.fn(),
  show: jest.fn(),
  dismiss: jest.fn(),
  messages: jest.fn(() => []),
};

const render = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  fixture.detectChanges();
  await Promise.resolve();
  await Promise.resolve();
  fixture.detectChanges();
};

describe('NotificationsListComponent', () => {
  let fixture: ComponentFixture<NotificationsListComponent>;
  let component: NotificationsListComponent;

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    notificationsStub.list.mockResolvedValue({
      items: [notification(), notification({ id: 'notification-2', read: true })],
      total: 10,
      page: 1,
      pageSize: 8,
      retentionDays: 30,
      unreadCount: 2,
    });
    notificationsStub.markRead.mockResolvedValue(notification({ read: true }));
    notificationsStub.markUnread.mockResolvedValue(notification());
    notificationsStub.markAllRead.mockResolvedValue(3);
    notificationsStub.clearRead.mockResolvedValue(4);
    notificationsStub.remove.mockResolvedValue(undefined);

    await TestBed.configureTestingModule({
      imports: [NotificationsListComponent],
      providers: [
        provideRouter([]),
        provideTranslateService({ fallbackLang: 'pt-BR' }),
        { provide: NotificationsService, useValue: notificationsStub },
        { provide: ToastService, useValue: toastStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(NotificationsListComponent);
    component = fixture.componentInstance;
    await render(fixture);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('loads notifications and renders them', () => {
    expect(notificationsStub.list).toHaveBeenCalledWith({
      search: '',
      kind: 'all',
      unreadOnly: false,
      page: 1,
      pageSize: 8,
    });
    expect(fixture.nativeElement.textContent).toContain('app.notifications.items.completedTitle');
    expect(fixture.nativeElement.querySelector('ds-pagination')).toBeTruthy();
  });

  it('handles load errors, pagination and filters', async () => {
    notificationsStub.list.mockRejectedValueOnce(new Error('boom'));
    await component.load();
    fixture.detectChanges();
    expect(component.error()).toBe(true);
    expect(fixture.nativeElement.querySelector('ds-alert')).toBeTruthy();

    const loadSpy = jest.spyOn(component, 'load');
    component.retryLoad();
    component.changePage(2);
    expect(loadSpy).toHaveBeenCalledTimes(2);

    component.searchControl.setValue('storage');
    await jest.advanceTimersByTimeAsync(300);
    expect(notificationsStub.list).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'storage' }));

    component.kindControl.setValue('processing-completed');
    expect(notificationsStub.list).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'processing-completed' }));

    component.unreadControl.setValue(true);
    component.clearFilters();
    expect(component.searchControl.value).toBe('');
    expect(component.kindControl.value).toBe('all');
    expect(component.unreadControl.value).toBe(false);
    expect(component.hasFilters()).toBe(false);
  });

  it('toggles read state and reports failures', async () => {
    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    await component.toggleRead(notification({ read: true }));
    expect(notificationsStub.markUnread).toHaveBeenCalledWith('notification-1');
    expect(loadSpy).toHaveBeenCalled();

    await component.toggleRead(notification({ read: false }));
    expect(notificationsStub.markRead).toHaveBeenCalledWith('notification-1');

    notificationsStub.markRead.mockRejectedValueOnce(new Error('boom'));
    await component.toggleRead(notification({ read: false }));
    expect(toastStub.danger).toHaveBeenCalledWith('app.notifications.toast.updateError');

    component.busyId.set('notification-1');
    const calls = notificationsStub.markRead.mock.calls.length;
    await component.toggleRead(notification({ read: false }));
    expect(notificationsStub.markRead).toHaveBeenCalledTimes(calls);
  });

  it('marks all as read and clears read notifications', async () => {
    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    await component.markAllRead();
    expect(notificationsStub.markAllRead).toHaveBeenCalled();
    expect(toastStub.success).toHaveBeenCalledWith('app.notifications.toast.allRead');
    expect(loadSpy).toHaveBeenCalled();

    await component.clearRead();
    expect(notificationsStub.clearRead).toHaveBeenCalled();
    expect(toastStub.success).toHaveBeenCalledWith('app.notifications.toast.cleared');
    expect(loadSpy).toHaveBeenLastCalledWith(1);

    notificationsStub.markAllRead.mockRejectedValueOnce(new Error('boom'));
    await component.markAllRead();
    expect(toastStub.danger).toHaveBeenCalledWith('app.notifications.toast.updateError');

    notificationsStub.clearRead.mockRejectedValueOnce(new Error('boom'));
    await component.clearRead();
    expect(toastStub.danger).toHaveBeenCalledWith('app.notifications.toast.updateError');

    component.clearing.set(true);
    const calls = notificationsStub.markAllRead.mock.calls.length;
    await component.markAllRead();
    await component.clearRead();
    expect(notificationsStub.markAllRead).toHaveBeenCalledTimes(calls);
  });

  it('removes notifications and adjusts the page', async () => {
    const loadSpy = jest.spyOn(component, 'load').mockResolvedValue(undefined);
    component.page.set(2);
    component.items.set([notification()]);

    await component.remove(notification());
    expect(notificationsStub.remove).toHaveBeenCalledWith('notification-1');
    expect(toastStub.success).toHaveBeenCalledWith('app.notifications.toast.deleted');
    expect(loadSpy).toHaveBeenCalledWith(1);

    notificationsStub.remove.mockRejectedValueOnce(new Error('boom'));
    await component.remove(notification());
    expect(toastStub.danger).toHaveBeenCalledWith('app.notifications.toast.deleteError');

    component.busyId.set('notification-1');
    const calls = notificationsStub.remove.mock.calls.length;
    await component.remove(notification());
    expect(notificationsStub.remove).toHaveBeenCalledTimes(calls);
  });

  it('maps kinds and action links', () => {
    expect(component.kindVariant('processing-completed')).toBe('success');
    expect(component.kindVariant('processing-failed')).toBe('danger');
    expect(component.kindVariant('processing-started')).toBe('info');
    expect(component.kindVariant('system')).toBe('neutral');
    expect(component.kindKey('system')).toBe('app.notifications.kind.system');

    expect(component.actionLink(notification())).toBe('/images/img-1/result');
    expect(component.actionLink(notification({ imageId: null }))).toBe('/processing/job-1');
    expect(component.actionLink(notification({ jobId: null }))).toBe('/images/img-1/result');
    expect(component.actionLink(notification({ kind: 'processing-started', jobId: null }))).toBe('/images/img-1');
    expect(component.actionLink(notification({ jobId: null, imageId: null }))).toBeNull();
  });
});
