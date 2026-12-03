export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PageQuery {
  page?: number;
  pageSize?: number;
}

export const MOCK_LATENCY_MS = 180;

let sequence = 0;

export function wait(ms = MOCK_LATENCY_MS): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function uid(prefix: string): string {
  sequence += 1;
  return `${prefix}-${Date.now().toString(36)}-${sequence}`;
}

export function daysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString();
}

export function paginate<T>(items: T[], query: PageQuery = {}): Paginated<T> {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 10));
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    total: items.length,
    page,
    pageSize,
  };
}

export function normalizeSearch(value?: string): string {
  return (value ?? '').trim().toLowerCase();
}

export function includesText(value: string | null | undefined, search: string): boolean {
  if (!search) {
    return true;
  }
  return (value ?? '').toLowerCase().includes(search);
}
