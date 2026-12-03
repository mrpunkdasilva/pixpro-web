export type AdminAuditAction =
  | 'admin.user.deactivated'
  | 'admin.user.deleted'
  | 'admin.user.password_reset_requested'
  | 'admin.user.reactivated'
  | 'admin.user.role_changed'
  | 'auth.login_failed'
  | 'auth.login_succeeded'
  | 'auth.logout'
  | 'image.deleted'
  | 'image.downloaded'
  | 'project.deleted'
  | 'user.deleted';

export interface AdminAuditEntry {
  id: string;
  actor: string;
  action: AdminAuditAction;
  target: string;
  targetType: string;
  metadata: Record<string, unknown>;
  details: string;
  occurredAt: string;
  createdAt: string;
}

export interface AdminAuditQuery {
  actor?: string;
  action?: AdminAuditAction | 'all';
  target?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface AdminAuditPage {
  items: AdminAuditEntry[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
}

export type AdminAuditError = 'admin_audit_access_denied' | 'admin_audit_invalid_range' | 'admin_audit_unavailable';
