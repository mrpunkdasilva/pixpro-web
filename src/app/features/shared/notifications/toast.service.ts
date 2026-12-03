import { Injectable, signal } from '@angular/core';

import type { ToastVariant } from '@shared/ui';

export interface ToastAction {
  labelKey: string;
  link: string[];
}

export interface ToastOptions {
  dedupeKey?: string;
  action?: ToastAction;
}

export interface ToastMessage {
  id: number;
  variant: ToastVariant;
  messageKey: string;
  params?: Record<string, unknown>;
  dedupeKey?: string;
  action?: ToastAction;
}

const AUTO_DISMISS_MS = 4500;
const MAX_VISIBLE_TOASTS = 4;

@Injectable({ providedIn: 'root' })
export class ToastService {
  private sequence = 0;
  private readonly messagesState = signal<ToastMessage[]>([]);

  readonly messages = this.messagesState.asReadonly();

  show(variant: ToastVariant, messageKey: string, params?: Record<string, unknown>, options: ToastOptions = {}): void {
    if (options.dedupeKey && this.messagesState().some((message) => message.dedupeKey === options.dedupeKey)) {
      return;
    }

    this.sequence += 1;
    const message: ToastMessage = {
      id: this.sequence,
      variant,
      messageKey,
      params,
      dedupeKey: options.dedupeKey,
      action: options.action,
    };
    this.messagesState.update((messages) => [...messages, message].slice(-MAX_VISIBLE_TOASTS));
    setTimeout(() => this.dismiss(message.id), AUTO_DISMISS_MS);
  }

  success(messageKey: string, params?: Record<string, unknown>, options?: ToastOptions): void {
    this.show('success', messageKey, params, options);
  }

  info(messageKey: string, params?: Record<string, unknown>, options?: ToastOptions): void {
    this.show('info', messageKey, params, options);
  }

  warning(messageKey: string, params?: Record<string, unknown>, options?: ToastOptions): void {
    this.show('warning', messageKey, params, options);
  }

  danger(messageKey: string, params?: Record<string, unknown>, options?: ToastOptions): void {
    this.show('danger', messageKey, params, options);
  }

  dismiss(id: number): void {
    this.messagesState.update((messages) => messages.filter((message) => message.id !== id));
  }
}
