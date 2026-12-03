import type { AdminMetrics, AdminMetricsPeriod, AdminMetricsPeriodDays } from './admin-metrics.models';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function readPeriodDays(value: unknown): AdminMetricsPeriodDays | null {
  const days = typeof value === 'string' ? Number(value) : value;
  return days === 7 || days === 30 || days === 90 ? days : null;
}

function readDate(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value)) ? value : undefined;
}

function parsePeriod(value: unknown, root: Record<string, unknown>): AdminMetricsPeriod | null {
  const raw = isRecord(value) ? value : { days: value ?? root['periodDays'] ?? root['days'] };
  const days = readPeriodDays(raw['days'] ?? raw['period']);
  if (!days) return null;

  const from = readDate(raw['from']);
  const to = readDate(raw['to']);
  const previousFrom = readDate(raw['previousFrom']);
  const previousTo = readDate(raw['previousTo']);
  if (
    (raw['from'] !== undefined && !from) ||
    (raw['to'] !== undefined && !to) ||
    (raw['previousFrom'] !== undefined && !previousFrom) ||
    (raw['previousTo'] !== undefined && !previousTo)
  ) {
    return null;
  }

  return { days, from, to, previousFrom, previousTo };
}

export function parseAdminMetrics(value: unknown): AdminMetrics | null {
  if (!isRecord(value)) return null;

  const totalUsers = readNumber(value['totalUsers']);
  const activeUsers = readNumber(value['activeUsers']);
  const projects = readNumber(value['projects']);
  const images = readNumber(value['images']);
  const storageBytes = readNumber(value['storageBytes']);
  const jobsToday = readNumber(value['jobsToday']);
  const failureRate = readNumber(value['failureRate']);
  const averageProcessingTimeSeconds = readNumber(value['averageProcessingTimeSeconds']);
  const period = parsePeriod(value['period'], value);
  if (
    totalUsers === null ||
    activeUsers === null ||
    projects === null ||
    images === null ||
    storageBytes === null ||
    jobsToday === null ||
    failureRate === null ||
    averageProcessingTimeSeconds === null ||
    !period
  ) {
    return null;
  }

  return {
    totalUsers,
    activeUsers,
    projects,
    images,
    storageBytes,
    jobsToday,
    failureRate,
    averageProcessingTimeSeconds,
    period,
  };
}
