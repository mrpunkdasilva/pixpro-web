import type { AdminAuditAction, AdminAuditEntry, AdminAuditPage } from './admin-audit.models';

export interface AdminAuditApiEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  targetType?: string;
  metadata?: Record<string, unknown>;
  details: string;
  occurredAt?: string;
  createdAt: string;
}

export interface AdminAuditApiPage {
  items: AdminAuditApiEntry[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
}

const SENSITIVE_KEY = /(password|token|secret|api|key|authorization|cookie|csrf)/i;
const TOKEN_VALUE = /\b(?:bearer\s+)?(?:eyj[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}|[a-z0-9_-]{32,})\b/gi;
const SECRET_ASSIGNMENT = /(password|token|secret|authorization|cookie|csrf)\s*[=:]\s*[^\s;,]+/gi;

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

export function maskAuditText(value: string): string {
  return value
    .replace(SECRET_ASSIGNMENT, (_match, key: string) => `${key}=[REDACTED]`)
    .replace(TOKEN_VALUE, '[REDACTED]');
}

export function sanitizeAuditMetadata(value: unknown, depth = 0): Record<string, unknown> {
  if (!isRecord(value) || depth > 4) return {};

  const result: Record<string, unknown> = {};
  let entries = 0;
  for (const [key, raw] of Object.entries(value)) {
    if (entries >= 20) break;
    entries += 1;
    if (SENSITIVE_KEY.test(key)) {
      result[key] = '[REDACTED]';
    } else if (typeof raw === 'string') {
      result[key] = maskAuditText(raw);
    } else if (Array.isArray(raw)) {
      result[key] = raw
        .slice(0, 20)
        .map((item) => (typeof item === 'string' ? maskAuditText(item) : sanitizeAuditMetadata(item, depth + 1)));
    } else if (isRecord(raw)) {
      result[key] = sanitizeAuditMetadata(raw, depth + 1);
    } else if (typeof raw === 'number' || typeof raw === 'boolean' || raw === null) {
      result[key] = raw;
    } else {
      result[key] = '[REDACTED]';
    }
  }
  return result;
}

export function parseAdminAuditEntry(value: unknown): AdminAuditEntry | null {
  if (!isRecord(value)) return null;

  const id = readText(value['id']);
  const actor = readText(value['actor']);
  const action = readText(value['action']);
  const target = readText(value['target']);
  const details = readText(value['details']);
  const createdAt = readIsoDate(value['createdAt']);
  const occurredAt = readIsoDate(value['occurredAt']) ?? createdAt;
  if (!id || !actor || !action || !target || !details || !createdAt || !occurredAt) return null;

  return {
    id,
    actor: maskAuditText(actor),
    action: action as AdminAuditAction,
    target: maskAuditText(target),
    targetType: readText(value['targetType']) ?? 'resource',
    metadata: sanitizeAuditMetadata(value['metadata']),
    details: maskAuditText(details),
    occurredAt,
    createdAt,
  };
}

export function parseAdminAuditPage(value: unknown): AdminAuditPage | null {
  if (!isRecord(value) || !Array.isArray(value['items'])) return null;

  const totalItems = readCount(value['totalItems']);
  const totalPages = readCount(value['totalPages']);
  const currentPage = readCount(value['currentPage']);
  if (totalItems === null || totalPages === null || currentPage === null || currentPage < 1) {
    return null;
  }

  const items: AdminAuditEntry[] = [];
  for (const raw of value['items']) {
    const entry = parseAdminAuditEntry(raw);
    if (!entry) return null;
    items.push(entry);
  }

  return { items, totalItems, totalPages: Math.max(1, totalPages), currentPage };
}

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildAdminAuditCsv(items: AdminAuditEntry[]): string {
  const lines = ['when,actor,action,target,targetType,details'];
  for (const item of items) {
    lines.push(
      [
        csvCell(item.occurredAt),
        csvCell(item.actor),
        csvCell(item.action),
        csvCell(item.target),
        csvCell(item.targetType),
        csvCell(item.details),
      ].join(','),
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}
