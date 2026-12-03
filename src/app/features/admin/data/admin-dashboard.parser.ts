import {
  ADMIN_DASHBOARD_RATE_KEYS,
  type AdminDashboardComparison,
  type AdminDashboardDelta,
  type AdminDashboardMetricKey,
  type AdminDashboardMetrics,
  type AdminDashboardPeriod,
} from './admin-dashboard.models';

const METRIC_KEYS: AdminDashboardMetricKey[] = [
  'users',
  'projects',
  'images',
  'jobs',
  'storageBytes',
  'errorRate',
  'jobFailureRate',
];

const COUNT_KEYS: AdminDashboardMetricKey[] = ['users', 'projects', 'images', 'jobs', 'storageBytes'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readNonNegativeNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function readIsoDate(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value)) ? value : null;
}

function clampRate(value: number): number {
  return Math.min(value, 100);
}

export function toAdminDashboardDelta(current: number, previous: number): AdminDashboardDelta {
  const delta = current - previous;

  return {
    delta,
    deltaPercent: previous === 0 ? null : (delta / previous) * 100,
    direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat',
  };
}

export function parseAdminDashboardResponse(value: unknown): AdminDashboardMetrics | null {
  if (!isRecord(value) || !isRecord(value['period'])) return null;

  const rawPeriod = value['period'];
  const days = rawPeriod['days'];
  if (days !== 7 && days !== 30 && days !== 90) return null;

  const from = readIsoDate(rawPeriod['from']);
  const to = readIsoDate(rawPeriod['to']);
  const previousFrom = readIsoDate(rawPeriod['previousFrom']);
  const previousTo = readIsoDate(rawPeriod['previousTo']);
  if (from === null || to === null || previousFrom === null || previousTo === null) return null;

  const cards: AdminDashboardComparison[] = [];
  for (const key of METRIC_KEYS) {
    const rawValue = value[key];
    if (!isRecord(rawValue)) return null;

    const rawCurrent = readNonNegativeNumber(rawValue['current']);
    const rawPrevious = readNonNegativeNumber(rawValue['previous']);
    if (rawCurrent === null || rawPrevious === null) return null;

    const current = ADMIN_DASHBOARD_RATE_KEYS.has(key) ? clampRate(rawCurrent) : rawCurrent;
    const previous = ADMIN_DASHBOARD_RATE_KEYS.has(key) ? clampRate(rawPrevious) : rawPrevious;

    cards.push({ key, current, previous, ...toAdminDashboardDelta(current, previous) });
  }

  if (
    COUNT_KEYS.every(
      (key) =>
        cards.find((card) => card.key === key)?.current === 0 && cards.find((card) => card.key === key)?.previous === 0,
    )
  ) {
    return null;
  }

  const period: AdminDashboardPeriod = { days, from, to, previousFrom, previousTo };
  return { period, cards };
}
