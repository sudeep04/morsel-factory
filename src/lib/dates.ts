/**
 * All date logic operates on "yyyy-mm-dd" strings in the user's timezone.
 * Entries store a precomputed loggedDate, so aggregates never need tz math.
 */

/** Calendar date of an instant in the given IANA timezone, as "yyyy-mm-dd". */
export function dateIn(tz: string, at: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(at);
}

/** Today's calendar date in the given IANA timezone, as "yyyy-mm-dd". */
export function todayIn(tz: string): string {
  return dateIn(tz, new Date());
}

function toUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00Z`);
}

function fmt(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(dateStr: string, days: number): string {
  const d = toUtcDate(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return fmt(d);
}

/** Monday of the week containing the given date string. */
export function mondayOf(dateStr: string): string {
  const d = toUtcDate(dateStr);
  const sinceMonday = (d.getUTCDay() + 6) % 7;
  return addDays(dateStr, -sinceMonday);
}

/** Whole weeks between two Mondays (a - b). */
export function weeksBetween(mondayA: string, mondayB: string): number {
  return Math.round(
    (toUtcDate(mondayA).getTime() - toUtcDate(mondayB).getTime()) / (7 * 86400000),
  );
}

export interface WeekRange {
  start: string; // Monday
  end: string; // Sunday
  days: string[]; // 7 date strings, Mon..Sun
}

/** Monday-start week in the user's tz. offsetWeeks: 0 = this week, -1 = last week. */
export function weekRange(tz: string, offsetWeeks = 0): WeekRange {
  const today = todayIn(tz);
  const d = toUtcDate(today);
  const dow = d.getUTCDay(); // 0 = Sunday
  const sinceMonday = (dow + 6) % 7;
  const start = addDays(today, -sinceMonday + offsetWeeks * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return { start, end: days[6], days };
}

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function dayLabel(index: number): string {
  return DAY_LABELS[index];
}

/** "2026-07-11" -> "Jul 11" */
export function shortDate(dateStr: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(toUtcDate(dateStr));
}

/** Friendly header date: "Friday, July 11" for a tz's current day. */
export function friendlyToday(tz: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(new Date());
}

/** Current hour-of-day (0-23) in the given IANA timezone. */
export function hourIn(tz: string): number {
  return Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "numeric",
      hourCycle: "h23",
    }).format(new Date()),
  );
}

/** Time of a timestamp in the user's tz: "1:42 PM" */
export function timeIn(tz: string, at: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour: "numeric",
    minute: "2-digit",
  }).format(at);
}
