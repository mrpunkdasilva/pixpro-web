export type ManagedRole = 'user' | 'admin';
export type ManagedStatus = 'active' | 'suspended';

export interface ManagedUser {
  id: string;
  name: string;
  email: string;
  role: ManagedRole;
  status: ManagedStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ManagedUserQuery {
  search?: string;
  role?: ManagedRole | 'all';
  status?: ManagedStatus | 'all';
  page?: number;
  limit?: number;
}

export interface ManagedUsersPage {
  items: ManagedUser[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
}

export interface ManagedAuditEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}

export interface ManagedAuditPage {
  items: ManagedAuditEntry[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
}

export type ManagedUserError =
  | 'admin_users_access_denied'
  | 'admin_users_unavailable'
  | 'admin_users_not_found'
  | 'admin_users_self_action'
  | 'admin_users_self_deactivation';
