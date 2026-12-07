/* © 2026 Ello858 — Everything Discord Bot. Source-available under the EDBL; attribution required. */
export const STATS_PERIODS = ['daily', 'weekly', 'monthly', 'alltime'] as const;
export type StatsPeriod = (typeof STATS_PERIODS)[number];

export const PERIOD_LABELS: Record<StatsPeriod, string> = {
  daily: 'Today',
  weekly: 'This week',
  monthly: 'This month',
  alltime: 'All time',
};

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function zonedParts(date: Date, timeZone: string): ZonedParts {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts: Record<string, number> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return {
    year: parts.year ?? 1970,
    month: parts.month ?? 1,
    day: parts.day ?? 1,
    hour: parts.hour ?? 0,
    minute: parts.minute ?? 0,
    second: parts.second ?? 0,
  };
}

/** Offset (ms) of the zone's wall clock versus UTC at that instant. */
function zoneOffsetMs(date: Date, timeZone: string): number {
  try {
    const p = zonedParts(date, timeZone);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
    return asUtc - Math.floor(date.getTime() / 1000) * 1000;
  } catch {
    return 0;
  }
}

/** Timestamp (ms) at which the current logical period began. */
export function startOfPeriod(period: StatsPeriod, timeZone = 'UTC', now = new Date()): number {
  if (period === 'alltime') return 0;
  const safeZone = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const parts = zonedParts(now, safeZone);
  const wallMidnight = Date.UTC(parts.year, parts.month - 1, parts.day);
  let start = wallMidnight - zoneOffsetMs(now, safeZone);

  if (period === 'weekly') {
    // ISO-style weeks starting Monday.
    const weekday = new Date(wallMidnight).getUTCDay(); // 0 = Sunday
    const sinceMonday = (weekday + 6) % 7;
    start -= sinceMonday * 86_400_000;
  } else if (period === 'monthly') {
    const wallMonthStart = Date.UTC(parts.year, parts.month - 1, 1);
    start = wallMonthStart - zoneOffsetMs(now, safeZone);
  }
  return start;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function formatWindow(period: StatsPeriod, timeZone = 'UTC'): string {
  if (period === 'alltime') return 'all recorded history';
  const start = new Date(startOfPeriod(period, timeZone));
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: isValidTimeZone(timeZone) ? timeZone : 'UTC',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return `${formatter.format(start)} onward (${timeZone})`;
}
