import type { PageQuery, Paginated } from '@features/shared/data';

export type NotificationKind = 'processing-started' | 'processing-completed' | 'processing-failed' | 'system';

export interface NotificationResultKeys {
  processedKey?: string;
  processedUrl?: string;
  detections?: unknown;
}

export interface ProcessingStartedPayload {
  jobId: string;
  imageId: string;
  status: string;
  startedAt?: string;
  correlationId?: string;
  name?: string;
}

export interface ProcessingCompletedPayload {
  jobId: string;
  imageId: string;
  resultKeys?: NotificationResultKeys;
  completedAt?: string;
  correlationId?: string;
  name?: string;
}

export type NotificationPayload = ProcessingStartedPayload | ProcessingCompletedPayload | Record<string, unknown>;

export interface NotificationEnvelope<T = NotificationPayload> {
  eventId: string;
  type: string;
  version: number;
  occurredAt: string;
  correlationId?: string;
  payload: T;
}

export type RealtimeNotificationEvent = NotificationEnvelope<NotificationPayload>;

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  titleKey: string;
  messageKey: string;
  params: Record<string, unknown>;
  read: boolean;
  createdAt: string;
  jobId: string | null;
  imageId: string | null;
  correlationId: string | null;
  cursor: string | null;
  eventId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  resultKeys: NotificationResultKeys | null;
}

export interface NotificationQuery extends PageQuery {
  search?: string;
  unreadOnly?: boolean;
  kind?: NotificationKind | 'all';
}

export interface NotificationPage extends Paginated<AppNotification> {
  retentionDays: number | null;
  unreadCount: number | null;
}

export interface NotificationInput {
  kind: NotificationKind;
  titleKey: string;
  messageKey: string;
  params?: Record<string, unknown>;
  jobId?: string | null;
  imageId?: string | null;
}
