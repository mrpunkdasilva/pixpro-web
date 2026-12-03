import type {
  ManagedAuditEntry,
  ManagedAuditPage,
  ManagedRole,
  ManagedStatus,
  ManagedUser,
  ManagedUsersPage,
} from './admin-users.models';

export interface AdminUserApiResponse {
  id: string;
  name: string;
  email: string;
  roles: string[];
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUsersApiPage {
  items: AdminUserApiResponse[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
}

export interface AdminUserAuditApiResponse {
  id: string;
  actor: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}

export interface AdminUserAuditApiPage {
  items: AdminUserAuditApiResponse[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function readIsoDate(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value)) ? value : null;
}

function readCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

function toApiRole(value: ManagedRole): string {
  return value === 'admin' ? 'ADMIN' : 'USER';
}

function toApiStatus(value: ManagedStatus): string {
  return value === 'suspended' ? 'INACTIVE' : 'ACTIVE';
}

export function parseManagedUser(value: unknown): ManagedUser | null {
  if (!isRecord(value)) return null;

  const id = readText(value['id']);
  const name = readText(value['name']);
  const email = readText(value['email']);
  const createdAt = readIsoDate(value['createdAt']);
  const updatedAt = readIsoDate(value['updatedAt']);
  if (!id || !name || !email || !createdAt || !updatedAt) return null;

  const rawRoles = value['roles'];
  const roles = Array.isArray(rawRoles) ? rawRoles : [];
  const role: ManagedRole | null = roles.includes('ADMIN') ? 'admin' : roles.includes('USER') ? 'user' : null;
  const status: ManagedStatus | null =
    value['status'] === 'ACTIVE' ? 'active' : value['status'] === 'INACTIVE' ? 'suspended' : null;
  if (!role || !status) return null;

  return { id, name, email, role, status, createdAt, updatedAt };
}

export function parseManagedUsersPage(value: unknown): ManagedUsersPage | null {
  if (!isRecord(value) || !Array.isArray(value['items'])) return null;

  const totalItems = readCount(value['totalItems']);
  const totalPages = readCount(value['totalPages']);
  const currentPage = readCount(value['currentPage']);
  if (totalItems === null || totalPages === null || currentPage === null || currentPage < 1) return null;

  const items: ManagedUser[] = [];
  for (const raw of value['items']) {
    const user = parseManagedUser(raw);
    if (!user) return null;
    items.push(user);
  }

  return { items, totalItems, totalPages: Math.max(1, totalPages), currentPage };
}

export function parseManagedAuditEntry(value: unknown): ManagedAuditEntry | null {
  if (!isRecord(value)) return null;

  const id = readText(value['id']);
  const actor = readText(value['actor']);
  const action = readText(value['action']);
  const target = readText(value['target']);
  const details = readText(value['details']);
  const createdAt = readIsoDate(value['createdAt']);
  if (!id || !actor || !action || !target || !details || !createdAt) return null;

  return { id, actor, action, target, details, createdAt };
}

export function parseManagedAuditPage(value: unknown): ManagedAuditPage | null {
  if (!isRecord(value) || !Array.isArray(value['items'])) return null;

  const totalItems = readCount(value['totalItems']);
  const totalPages = readCount(value['totalPages']);
  const currentPage = readCount(value['currentPage']);
  if (totalItems === null || totalPages === null || currentPage === null || currentPage < 1) return null;

  const items: ManagedAuditEntry[] = [];
  for (const raw of value['items']) {
    const entry = parseManagedAuditEntry(raw);
    if (!entry) return null;
    items.push(entry);
  }

  return { items, totalItems, totalPages: Math.max(1, totalPages), currentPage };
}

export function toManagedRolePayload(role: ManagedRole): string {
  return toApiRole(role);
}

export function toManagedStatusPayload(status: ManagedStatus): string {
  return toApiStatus(status);
}
