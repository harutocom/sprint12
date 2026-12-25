export const DAY_LABELS = ["月", "火", "水", "木", "金", "土", "日"] as const;

/**
 * Returns current date in Asia/Tokyo as YYYY-MM-DD.
 */
export function getJstToday(): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * Returns current hour (0..23) in Asia/Tokyo.
 */
export function getJstHour(): number {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tokyo",
    hour: "numeric",
    hour12: false,
  }).format(new Date());
  return Number(formatted) % 24;
}

/**
 * Parse YYYY-MM-DD into a UTC Date at midnight to avoid local TZ shift during arithmetic.
 */
function parseYmdUtc(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function formatYmdUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(ymd: string, days: number): string {
  const d = parseYmdUtc(ymd);
  d.setUTCDate(d.getUTCDate() + days);
  return formatYmdUtc(d);
}

/**
 * Add months to a YYYY-MM-DD string, clamping day to the last day of target month.
 */
export function addMonths(ymd: string, months: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const targetMonthIndex = m - 1 + months;
  const targetYear = y + Math.floor(targetMonthIndex / 12);
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, lastDay);
  return formatYmdUtc(new Date(Date.UTC(targetYear, targetMonth, clampedDay)));
}

/**
 * Shift a (YYYY-MM-DD, hour 0..23) pair by deltaHours.
 */
export function shiftJstDateHour(
  ymd: string,
  hour: number,
  deltaHours: number,
): { date: string; hour: number } {
  const d = parseYmdUtc(ymd);
  d.setUTCHours(hour + deltaHours, 0, 0, 0);
  return {
    date: formatYmdUtc(d),
    hour: d.getUTCHours(),
  };
}

/**
 * Returns 0=Mon .. 6=Sun for a YYYY-MM-DD string.
 */
export function getDayOfWeek(ymd: string): number {
  const jsDay = parseYmdUtc(ymd).getUTCDay(); // 0=Sun..6=Sat
  return (jsDay + 6) % 7;
}

/**
 * Returns the Monday (YYYY-MM-DD) of the week containing `ymd`.
 */
export function getMondayOfWeek(ymd: string): string {
  const dow = getDayOfWeek(ymd);
  return addDays(ymd, -dow);
}

/**
 * Returns the 7 dates (Mon..Sun) for weekNumber (1..12) based on cycle startDate.
 */
export function getWeekDates(startDate: string, weekNumber: number): string[] {
  const week1Monday = getMondayOfWeek(startDate);
  const monday = addDays(week1Monday, (weekNumber - 1) * 7);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/**
 * Format YYYY-MM-DD as M/D (曜).
 */
export function formatShortDate(ymd: string): string {
  const [, m, d] = ymd.split("-").map(Number);
  const dow = getDayOfWeek(ymd);
  return `${m}/${d} (${DAY_LABELS[dow]})`;
}

/**
 * Returns the signed day difference (toYmd - fromYmd) using UTC midnight.
 */
export function diffDays(fromYmd: string, toYmd: string): number {
  const ms = parseYmdUtc(toYmd).getTime() - parseYmdUtc(fromYmd).getTime();
  return Math.round(ms / 86_400_000);
}

/**
 * Returns the current week number (1..12) from cycle startDate and today.
 * Week boundaries follow Monday..Sunday containing startDate.
 */
export function getCurrentWeekNumber(startDate: string, today: string): number {
  const week1Monday = getMondayOfWeek(startDate);
  const todayMonday = getMondayOfWeek(today);
  const weeksElapsed = Math.floor(diffDays(week1Monday, todayMonday) / 7);
  return Math.min(12, Math.max(1, weeksElapsed + 1));
}

/**
 * Returns the 1-based day count from cycle startDate to today.
 */
export function getCycleDayNumber(startDate: string, today: string): number {
  return diffDays(startDate, today) + 1;
}

/**
 * Compute execution score percentage (0..100).
 */
export function computeScore(completed: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((completed / total) * 100);
}
