import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal, type EnvironmentProviders, type Provider, type WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';

import { SessionService } from '@core/auth';
import { WebSocketService } from '@core/notifications/websocket.service';
import { NotificationsService } from '@features/notifications/data';
import type { RealtimeNotificationEvent } from '@features/notifications/data';
import { AppShellComponent } from '@features/projects/ui/app-shell';
import { ToastHostComponent, ToastService } from '@features/shared/notifications';

const TRANSLATIONS = {
  common: { appName: 'PixPro' },
  nav: { projects: 'Projetos', openMenu: 'Abrir menu', closeMenu: 'Fechar menu' },
  app: {
    projects: { navAria: 'Navegação principal' },
    notifications: { toast: { started: 'Processamento iniciado para {{name}}.' } },
  },
};

let messages: WritableSignal<RealtimeNotificationEvent | null>;
let socketStub: {
  messages: WritableSignal<RealtimeNotificationEvent | null>;
  connected: WritableSignal<boolean>;
  connectionError: WritableSignal<boolean>;
  connect: jest.Mock;
  disconnect: jest.Mock;
  clearError: jest.Mock;
};

type StubUser = { id: string; email: string; name: string; role: 'user' | 'admin' };
const currentUser = signal<StubUser | null>({
  id: 'u-1',
  email: 'user@pixpro.app',
  name: 'Maria Silva',
  role: 'user',
});
const currentToken = signal<string | null>('access-token');
const sessionStub: {
  user: WritableSignal<StubUser | null>;
  accessToken: WritableSignal<string | null>;
  hasRole: (role: string) => boolean;
} = {
  user: currentUser,
  accessToken: currentToken,
  hasRole: jest.fn((role: string) => currentUser()?.role === role),
};

const startedEvent: RealtimeNotificationEvent = {
  eventId: 'evt-start-shell',
  type: 'processing.started',
  version: 1,
  occurredAt: '2026-11-30T12:00:00.000Z',
  payload: { jobId: 'job-shell', imageId: 'img-shell', status: 'running', name: 'Foto.jpg' },
};

const baseProviders = (): Array<Provider | EnvironmentProviders> => [
  provideHttpClient(),
  provideHttpClientTesting(),
  provideRouter([]),
  provideTranslateService({ fallbackLang: 'pt-BR' }),
  { provide: SessionService, useValue: sessionStub },
  { provide: WebSocketService, useValue: socketStub },
];

describe('AppShellComponent', () => {
  let fixture: ComponentFixture<AppShellComponent>;
  let component: AppShellComponent;

  beforeEach(async () => {
    jest.useFakeTimers();
    localStorage.clear();
    messages = signal<RealtimeNotificationEvent | null>(null);
    socketStub = {
      messages,
      connected: signal(false),
      connectionError: signal(false),
      connect: jest.fn(),
      disconnect: jest.fn(),
      clearError: jest.fn(),
    };
    sessionStub.user.set({ id: 'u-1', email: 'user@pixpro.app', name: 'Maria Silva', role: 'user' });
    sessionStub.accessToken.set('access-token');

    await TestBed.configureTestingModule({
      imports: [AppShellComponent],
      providers: baseProviders(),
    }).compileComponents();

    TestBed.inject(TranslateService).setTranslation('pt-BR', TRANSLATIONS);

    fixture = TestBed.createComponent(AppShellComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    localStorage.clear();
  });

  it('renders the navbar with the session user and navigation', () => {
    expect(fixture.nativeElement.textContent).toContain('Projetos');
    expect(fixture.nativeElement.textContent).toContain('Maria Silva');
    expect(fixture.nativeElement.querySelector('ds-avatar')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('router-outlet')).toBeTruthy();
  });

  it('builds initials from the user name', () => {
    expect(component.initials('Maria Silva')).toBe('MS');
    expect(component.initials('  ')).toBe('');
  });

  it('toggles the mobile navigation menu', () => {
    const toggle = fixture.nativeElement.querySelector('[aria-controls="app-mobile-nav"]') as HTMLButtonElement;

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.nativeElement.querySelector('#app-mobile-nav')).toBeNull();

    toggle.click();
    fixture.detectChanges();

    expect(component.menuOpen()).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelector('#app-mobile-nav')).toBeTruthy();

    toggle.click();
    fixture.detectChanges();

    expect(component.menuOpen()).toBe(false);
    expect(fixture.nativeElement.querySelector('#app-mobile-nav')).toBeNull();
  });

  it('closes the mobile menu on escape', () => {
    component.menuOpen.set(true);
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(component.menuOpen()).toBe(false);
  });

  it('increments the badge and shows a toast when processing starts', () => {
    const notifications = TestBed.inject(NotificationsService);
    expect(notifications.unreadCount()).toBe(0);

    messages.set(startedEvent);
    fixture.detectChanges();

    expect(notifications.unreadCount()).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('1');
    expect(fixture.nativeElement.textContent).toContain('Processamento iniciado para Foto.jpg.');
  });
});

describe('AppShellComponent (anonymous)', () => {
  beforeEach(async () => {
    localStorage.clear();
    messages = signal<RealtimeNotificationEvent | null>(null);
    socketStub = {
      messages,
      connected: signal(false),
      connectionError: signal(false),
      connect: jest.fn(),
      disconnect: jest.fn(),
      clearError: jest.fn(),
    };
    sessionStub.user.set(null);
    sessionStub.accessToken.set(null);

    await TestBed.configureTestingModule({
      imports: [AppShellComponent],
      providers: baseProviders(),
    }).compileComponents();

    TestBed.inject(TranslateService).setTranslation('pt-BR', TRANSLATIONS);
  });

  it('hides the user badge when there is no session', () => {
    const fixture = TestBed.createComponent(AppShellComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('ds-avatar')).toBeNull();
  });
});

describe('ToastHostComponent', () => {
  let fixture: ComponentFixture<ToastHostComponent>;
  let toast: ToastService;

  beforeEach(async () => {
    jest.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [ToastHostComponent],
      providers: [provideRouter([]), provideTranslateService({ fallbackLang: 'pt-BR' })],
    }).compileComponents();

    toast = TestBed.inject(ToastService);
    fixture = TestBed.createComponent(ToastHostComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders and dismisses toast messages', () => {
    toast.success('app.projects.toast.created');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('app.projects.toast.created');

    jest.advanceTimersByTime(4500);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('app.projects.toast.created');
  });
});
