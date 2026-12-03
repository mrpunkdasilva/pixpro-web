import { Injectable, InjectionToken, inject, signal, type OnDestroy } from '@angular/core';

import { SessionService } from '@core/auth';
import { environment } from '@env';

import type { RealtimeNotificationEvent } from '../../features/notifications/data/notification.models';

export type WebSocketFactory = (url: string, protocols?: string | string[]) => WebSocket;

export const WEBSOCKET_FACTORY = new InjectionToken<WebSocketFactory>('WEBSOCKET_FACTORY', {
  providedIn: 'root',
  factory: () => (url, protocols) => new WebSocket(url, protocols),
});

const MAX_BACKOFF_MS = 30_000;

/** WebSocket cru autenticado no canal do usuário; falhas nunca derrubam a UI. */
@Injectable({ providedIn: 'root' })
export class WebSocketService implements OnDestroy {
  private readonly session = inject(SessionService);
  private readonly factory = inject(WEBSOCKET_FACTORY);

  private socket: WebSocket | null = null;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private attempt = 0;
  private disposed = false;
  private connectedUserId: string | null = null;

  readonly connected = signal(false);
  readonly connectionError = signal(false);
  readonly messages = signal<RealtimeNotificationEvent | null>(null);

  connect(): void {
    if (this.disposed) return;
    const token = this.session.accessToken();
    const userId = this.session.user()?.id ?? null;
    if (!token || !userId) return;

    this.disconnectSocket();
    this.connectedUserId = userId;

    let socket: WebSocket;
    try {
      // O navegador envia "Sec-WebSocket-Protocol: bearer, <jwt>".
      socket = this.factory(environment.wsUrl, ['bearer', token]);
    } catch {
      this.connectionError.set(true);
      this.scheduleReconnect();
      return;
    }

    this.socket = socket;
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.attempt = 0;
      this.connectionError.set(false);
      this.connected.set(true);
    };
    socket.onmessage = (event: MessageEvent<string>) => {
      if (this.socket !== socket) return;
      const parsed = parseEvent(event.data);
      if (parsed) this.messages.set(parsed);
    };
    socket.onerror = () => {
      if (this.socket !== socket) return;
      this.connectionError.set(true);
      this.connected.set(false);
    };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      this.connected.set(false);
      this.scheduleReconnect();
    };
  }

  disconnect(): void {
    this.connectedUserId = null;
    this.disconnectSocket();
    this.connected.set(false);
    this.connectionError.set(false);
  }

  clearError(): void {
    this.connectionError.set(false);
  }

  ngOnDestroy(): void {
    this.disposed = true;
    this.disconnect();
  }

  private disconnectSocket(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    const socket = this.socket;
    this.socket = null;
    if (!socket) return;
    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
    try {
      socket.close();
    } catch {
      // O socket pode já estar fechado.
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer || !this.connectedUserId) return;
    const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** this.attempt);
    this.attempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      if (this.connectedUserId) this.connect();
    }, delay);
  }
}

function parseEvent(raw: unknown): RealtimeNotificationEvent | null {
  if (typeof raw !== 'string') return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const event = value as Partial<RealtimeNotificationEvent>;
    if (
      typeof event.eventId !== 'string' ||
      typeof event.type !== 'string' ||
      !event.type.startsWith('processing.') ||
      typeof event.occurredAt !== 'string' ||
      !event.payload ||
      typeof event.payload !== 'object'
    ) {
      return null;
    }
    return event as RealtimeNotificationEvent;
  } catch {
    return null;
  }
}
