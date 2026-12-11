// Pure helpers for the native Kelyani agenda (no network, no database), shared by
// the WhatsApp AI runtime. They compute free slots from opening hours, existing
// appointments and blocked periods, and format them for the AI prompt.

export type WeeklyHours = Record<string, Array<[string, string]>>;

export type AgendaSettings = {
  enabled: boolean;
  timezone: string;
  weekly_hours: WeeklyHours;
  slot_step_minutes: number;
  min_notice_minutes: number;
  max_days_ahead: number;
  ai_booking_enabled: boolean;
  ai_booking_mode: 'request' | 'confirm';
};

export type AgendaService = {
  id: string;
  name: string;
  duration_minutes: number;
  buffer_minutes: number;
  price_mad: number | string | null;
  description?: string | null;
};

export type AgendaResource = { id: string; name: string };
export type BusyPeriod = { resource_id: string | null; starts_at: string; ends_at: string };
export type FreeSlot = { start: Date; end: Date; resourceId: string; localDate: string; localTime: string };

export type BookingRequest = { service: string; date: string; time: string; customer_name: string; party_size?: number };

/** Largest table the assistant books on its own; bigger groups go to the team. */
export const MAX_AI_PARTY_SIZE = 10;

/** Businesses that book tables for several people rather than individual appointments. */
export function isTableBusiness(businessType: unknown): boolean {
  return /restaurant|\bcaf[eé](?![a-zà-ÿ])|salon de th[eé]|\bbar\b|brasserie|pizzeria|snack/i.test(String(businessType ?? ''));
}

export const DEFAULT_AGENDA_SETTINGS: AgendaSettings = {
  enabled: false,
  // Morocco = GMT all year since 20 Sept 2026; see the agenda migration.
  timezone: 'UTC',
  weekly_hours: {},
  slot_step_minutes: 30,
  min_notice_minutes: 120,
  max_days_ahead: 30,
  ai_booking_enabled: false,
  ai_booking_mode: 'request',
};

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_SHORT = ['', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];

function toMinutes(hm: string): number | null {
  const m = TIME_RE.exec(hm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Local calendar parts of an instant in a time zone. */
export function localParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute'), second: get('second') };
}

function offsetMinutes(date: Date, timeZone: string): number {
  const p = localParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** Converts a local wall-clock time in `timeZone` to an instant. */
export function zonedToUtc(year: number, month: number, day: number, minutesOfDay: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day, 0, minutesOfDay);
  const first = offsetMinutes(new Date(guess), timeZone);
  let instant = guess - first * 60000;
  const second = offsetMinutes(new Date(instant), timeZone);
  if (second !== first) instant = guess - second * 60000;
  return new Date(instant);
}

function isoWeekday(year: number, month: number, day: number): number {
  const d = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return d === 0 ? 7 : d;
}

export function normalizeWeeklyHours(raw: unknown): WeeklyHours {
  const out: WeeklyHours = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (let day = 1; day <= 7; day += 1) {
    const ranges = (raw as Record<string, unknown>)[String(day)];
    if (!Array.isArray(ranges)) continue;
    const valid: Array<[string, string]> = [];
    for (const r of ranges.slice(0, 4)) {
      if (!Array.isArray(r) || r.length !== 2) continue;
      const [a, b] = [String(r[0]), String(r[1])];
      const start = toMinutes(a);
      const end = toMinutes(b);
      if (start !== null && end !== null && end > start) valid.push([a, b]);
    }
    if (valid.length) out[String(day)] = valid;
  }
  return out;
}

export function normalizeAgendaSettings(row: Record<string, unknown> | null | undefined): AgendaSettings {
  if (!row) return { ...DEFAULT_AGENDA_SETTINGS };
  const tz = String(row.timezone ?? '') || DEFAULT_AGENDA_SETTINGS.timezone;
  let timezone = DEFAULT_AGENDA_SETTINGS.timezone;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); timezone = tz; } catch { /* keep default */ }
  const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback;
  };
  return {
    enabled: row.enabled === true,
    timezone,
    weekly_hours: normalizeWeeklyHours(row.weekly_hours),
    slot_step_minutes: clampInt(row.slot_step_minutes, 5, 60, 30),
    min_notice_minutes: clampInt(row.min_notice_minutes, 0, 10080, 120),
    max_days_ahead: clampInt(row.max_days_ahead, 1, 180, 30),
    ai_booking_enabled: row.ai_booking_enabled === true,
    ai_booking_mode: row.ai_booking_mode === 'confirm' ? 'confirm' : 'request',
  };
}

/**
 * Free start times for one service over `days` local days starting today.
 * A slot is free when one active resource has no overlapping appointment or
 * block for [start, start + duration + buffer). Each slot names the first free resource.
 */
export function computeFreeSlots(input: {
  settings: AgendaSettings;
  service: Pick<AgendaService, 'duration_minutes' | 'buffer_minutes'>;
  resources: AgendaResource[];
  busy: BusyPeriod[];
  now: Date;
  days: number;
}): FreeSlot[] {
  const { settings, service, resources, busy, now } = input;
  if (!resources.length) return [];
  const tz = settings.timezone;
  const duration = Math.max(5, Math.round(Number(service.duration_minutes) || 0));
  const buffer = Math.max(0, Math.round(Number(service.buffer_minutes) || 0));
  const step = Math.max(5, settings.slot_step_minutes);
  const earliest = now.getTime() + settings.min_notice_minutes * 60000;
  const latest = now.getTime() + settings.max_days_ahead * 86400000;
  const days = Math.min(Math.max(1, input.days), settings.max_days_ahead + 1);

  const periods = busy
    .map((b) => ({ resource: b.resource_id, start: Date.parse(b.starts_at), end: Date.parse(b.ends_at) }))
    .filter((b) => Number.isFinite(b.start) && Number.isFinite(b.end) && b.end > b.start);

  const today = localParts(now, tz);
  const slots: FreeSlot[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const cal = new Date(Date.UTC(today.year, today.month - 1, today.day + offset));
    const [y, m, d] = [cal.getUTCFullYear(), cal.getUTCMonth() + 1, cal.getUTCDate()];
    const ranges = settings.weekly_hours[String(isoWeekday(y, m, d))] ?? [];
    for (const [open, close] of ranges) {
      const openMin = toMinutes(open);
      const closeMin = toMinutes(close);
      if (openMin === null || closeMin === null) continue;
      for (let t = openMin; t + duration <= closeMin; t += step) {
        const start = zonedToUtc(y, m, d, t, tz);
        const s = start.getTime();
        if (s < earliest || s > latest) continue;
        const end = s + duration * 60000;
        const occupiedUntil = end + buffer * 60000;
        const resource = resources.find((r) => !periods.some((p) =>
          (p.resource === null || p.resource === r.id) && p.start < occupiedUntil && p.end > s));
        if (!resource) continue;
        slots.push({ start, end: new Date(end), resourceId: resource.id, localDate: `${y}-${pad(m)}-${pad(d)}`, localTime: `${pad(Math.floor(t / 60))}:${pad(t % 60)}` });
      }
    }
  }
  return slots;
}

/** Picks at most `max` slots spread across the list (keeps first and last). */
export function spreadSlots<T>(list: T[], max: number): T[] {
  if (list.length <= max) return list;
  const out: T[] = [];
  for (let i = 0; i < max; i += 1) out.push(list[Math.round((i * (list.length - 1)) / (max - 1))]);
  return out;
}

function clean(value: unknown, max = 200): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\s+/g, ' ').trim().slice(0, max);
}

export function formatLocalDay(localDate: string): string {
  const m = DATE_RE.exec(localDate);
  if (!m) return localDate;
  return `${DAY_SHORT[isoWeekday(Number(m[1]), Number(m[2]), Number(m[3]))]} ${m[3]}/${m[2]}`;
}

/** Availability block for the AI prompt. Services are referenced as S1, S2… */
export function formatAvailability(
  services: AgendaService[],
  slotsByService: Map<string, FreeSlot[]>,
  options: { maxPerDay?: number; nowLabel: string },
): string {
  const maxPerDay = options.maxPerDay ?? 8;
  const out: string[] = [`Maintenant : ${options.nowLabel}. Heures locales de l'établissement.`];
  services.forEach((service, index) => {
    const price = Number(service.price_mad);
    const priceText = service.price_mad !== null && service.price_mad !== '' && Number.isFinite(price) ? `, ${Number.isInteger(price) ? price : price.toFixed(2)} MAD` : '';
    out.push('', `S${index + 1} · ${clean(service.name, 120)} (${service.duration_minutes} min${priceText})`);
    if (service.description) out.push(`  ${clean(service.description, 200)}`);
    const byDay = new Map<string, string[]>();
    for (const slot of slotsByService.get(service.id) ?? []) {
      const list = byDay.get(slot.localDate) ?? [];
      if (!list.includes(slot.localTime)) list.push(slot.localTime);
      byDay.set(slot.localDate, list);
    }
    if (!byDay.size) { out.push('  - aucun créneau libre sur la période'); return; }
    for (const [day, times] of byDay) {
      out.push(`  - ${formatLocalDay(day)} (${day}) : ${spreadSlots(times, maxPerDay).join(', ')}${times.length > maxPerDay ? ' (autres horaires possibles entre ces heures)' : ''}`);
    }
  });
  return out.join('\n');
}

/** Validates the booking object returned by the model. */
export function parseBookingRequest(raw: unknown): BookingRequest | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const service = clean(r.service, 8).toUpperCase();
  const date = clean(r.date, 10);
  const time = clean(r.time, 5);
  const customerName = clean(r.customer_name, 120);
  if (!/^S\d{1,2}$/.test(service) || !DATE_RE.test(date) || !TIME_RE.test(time) || !customerName) return null;
  const booking: BookingRequest = { service, date, time, customer_name: customerName };
  const partySize = Number(r.party_size);
  if (Number.isInteger(partySize) && partySize > 0) booking.party_size = partySize;
  return booking;
}

/** Finds the free slot matching a booking request (same local date and time). */
export function matchSlot(slots: FreeSlot[], booking: Pick<BookingRequest, 'date' | 'time'>): FreeSlot | null {
  return slots.find((s) => s.localDate === booking.date && s.localTime === booking.time) ?? null;
}

/** Customer phone as stored in agenda_appointments (digits with optional +). */
export function normalizeAgendaPhone(phone: unknown): string | null {
  const digits = String(phone ?? '').replace(/[^\d+]/g, '');
  const normalized = digits.startsWith('+') ? `+${digits.slice(1).replace(/\+/g, '')}` : digits.replace(/\+/g, '');
  return /^\+?\d{6,20}$/.test(normalized) ? (normalized.startsWith('+') ? normalized : `+${normalized}`) : null;
}
