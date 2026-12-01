// Time-zone helpers for the agenda page. The establishment's agenda time zone
// (agenda_settings.timezone) is used for display and input, whatever the
// device's own zone is. Mirrors supabase/functions/_shared/agenda.ts.

export const DEFAULT_AGENDA_TIMEZONE = 'UTC';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function localParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute'), second: get('second') };
}

function offsetMinutes(date: Date, timeZone: string) {
  const p = localParts(date, timeZone);
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** "2026-12-01" + "14:30" in `timeZone` -> instant. */
export function localToDate(dateStr: string, timeStr: string, timeZone: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const t = /^(\d{2}):(\d{2})$/.exec(timeStr);
  if (!d || !t) return null;
  const guess = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]));
  const first = offsetMinutes(new Date(guess), timeZone);
  let instant = guess - first * 60000;
  const second = offsetMinutes(new Date(instant), timeZone);
  if (second !== first) instant = guess - second * 60000;
  return new Date(instant);
}

/** Local "YYYY-MM-DD" of an instant. */
export function toLocalDate(date: Date, timeZone: string) {
  const p = localParts(date, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Local "HH:MM" of an instant. */
export function toLocalTime(date: Date, timeZone: string) {
  const p = localParts(date, timeZone);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Adds days to a "YYYY-MM-DD" calendar date. */
export function addDays(dateStr: string, days: number) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
}

/** Monday of the week containing a "YYYY-MM-DD" date. */
export function startOfWeek(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return addDays(dateStr, weekday === 0 ? -6 : 1 - weekday);
}

export function formatDayLabel(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(Date.UTC(y, m - 1, d)));
}
