import {
  computeFreeSlots,
  formatAvailability,
  isTableBusiness,
  matchSlot,
  normalizeAgendaPhone,
  normalizeAgendaSettings,
  parseBookingRequest,
  spreadSlots,
  zonedToUtc,
} from './agenda.ts';
import { buildSystemPrompt, buildUserPrompt, parseAiDecision } from './whatsapp-ai.ts';

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

const settings = normalizeAgendaSettings({
  enabled: true,
  // UTC keeps the tests independent of the runtime's tz database (Morocco moved
  // back to GMT on 20 September 2026; older tzdata still says UTC+1).
  timezone: 'UTC',
  // Tuesday 10:00-13:00 and 14:00-18:00, Wednesday 10:00-12:00, other days closed.
  weekly_hours: { '2': [['10:00', '13:00'], ['14:00', '18:00']], '3': [['10:00', '12:00']], '9': [['01:00', '02:00']] },
  slot_step_minutes: 30,
  min_notice_minutes: 60,
  max_days_ahead: 30,
  ai_booking_enabled: true,
  ai_booking_mode: 'request',
});
// Tuesday 1 December 2026, 09:30 local.
const now = new Date('2026-12-01T09:30:00Z');
const massage = { id: 's1', name: 'Massage', duration_minutes: 60, buffer_minutes: 0, price_mad: 400 };
const resources = [{ id: 'r1', name: 'Cabine 1' }, { id: 'r2', name: 'Cabine 2' }];

Deno.test('normalizes settings and ignores invalid weekdays', () => {
  assert(!('9' in settings.weekly_hours), 'invalid weekday dropped');
  assert(settings.weekly_hours['2'].length === 2, 'two ranges kept');
  assert(normalizeAgendaSettings({ timezone: 'Not/AZone' }).timezone === 'UTC', 'bad timezone falls back');
  assert(normalizeAgendaSettings(null).enabled === false, 'missing row means disabled');
});

Deno.test('converts local wall-clock time to UTC', () => {
  assert(zonedToUtc(2026, 12, 1, 10 * 60, 'UTC').toISOString() === '2026-12-01T10:00:00.000Z', 'UTC');
  assert(zonedToUtc(2026, 12, 1, 10 * 60, 'Europe/Paris').toISOString() === '2026-12-01T09:00:00.000Z', 'Paris winter time');
  assert(zonedToUtc(2026, 7, 1, 10 * 60, 'Europe/Paris').toISOString() === '2026-07-01T08:00:00.000Z', 'Paris summer time');
});

Deno.test('computes free slots with notice, closing time and two resources', () => {
  const slots = computeFreeSlots({ settings, service: massage, resources, busy: [], now, days: 2 });
  const tuesday = slots.filter((s) => s.localDate === '2026-12-01').map((s) => s.localTime);
  // 60 min notice from 09:30 -> first start 10:30; last morning start 12:00; afternoon 14:00-17:00.
  assert(tuesday[0] === '10:30', `first slot respects notice (${tuesday[0]})`);
  assert(tuesday.includes('12:00') && !tuesday.includes('12:30'), 'service must end before closing');
  assert(tuesday.includes('14:00') && tuesday.includes('17:00') && !tuesday.includes('17:30'), 'afternoon range');
  assert(slots.some((s) => s.localDate === '2026-12-02' && s.localTime === '11:00'), 'wednesday slot');
  assert(!slots.some((s) => s.localDate === '2026-12-02' && s.localTime === '11:30'), 'wednesday closes at 12:00');
});

Deno.test('busy periods block one resource, then both', () => {
  const oneBusy = [{ resource_id: 'r1', starts_at: '2026-12-01T14:00:00Z', ends_at: '2026-12-01T15:00:00Z' }]; // 14:00-15:00 local
  const slotsA = computeFreeSlots({ settings, service: massage, resources, busy: oneBusy, now, days: 1 });
  assert(matchSlot(slotsA, { date: '2026-12-01', time: '14:00' })?.resourceId === 'r2', 'falls back to second resource');
  const bothBusy = [...oneBusy, { resource_id: 'r2', starts_at: '2026-12-01T14:30:00Z', ends_at: '2026-12-01T15:30:00Z' }];
  const slotsB = computeFreeSlots({ settings, service: massage, resources, busy: bothBusy, now, days: 1 });
  assert(!matchSlot(slotsB, { date: '2026-12-01', time: '14:00' }), 'no resource free at 14:00');
  assert(matchSlot(slotsB, { date: '2026-12-01', time: '15:00' })?.resourceId === 'r1', 'free again once the first resource is released');
  const closed = [{ resource_id: null, starts_at: '2026-12-01T00:00:00Z', ends_at: '2026-12-02T00:00:00Z' }];
  assert(computeFreeSlots({ settings, service: massage, resources, busy: closed, now, days: 1 }).length === 0, 'establishment-wide block');
});

Deno.test('buffer time keeps a gap after the service', () => {
  const withBuffer = { ...massage, buffer_minutes: 30 };
  const busy = [{ resource_id: 'r1', starts_at: '2026-12-01T15:00:00Z', ends_at: '2026-12-01T16:00:00Z' }]; // 15:00-16:00 local
  const slots = computeFreeSlots({ settings, service: withBuffer, resources: [resources[0]], busy, now, days: 1 });
  assert(!matchSlot(slots, { date: '2026-12-01', time: '14:00' }), '14:00 + 60 + 30 overlaps 15:00');
  assert(matchSlot(slots, { date: '2026-12-01', time: '13:30' }) === null, 'outside opening ranges');
  assert(matchSlot(slots, { date: '2026-12-01', time: '16:00' }), 'free after the busy period');
});

Deno.test('formats availability for the prompt without customer data', () => {
  const slots = computeFreeSlots({ settings, service: massage, resources, busy: [], now, days: 2 });
  const text = formatAvailability([massage], new Map([['s1', slots]]), { nowLabel: 'mardi 01/12/2026 09:30', maxPerDay: 4 });
  assert(text.includes('S1 · Massage (60 min, 400 MAD)'), 'service line');
  assert(text.includes('mar. 01/12 (2026-12-01)'), 'day label with ISO date');
  assert(text.includes('10:30') && text.includes('17:00'), 'spread keeps first and last');
  assert(spreadSlots([1, 2, 3, 4, 5, 6, 7], 3).join() === '1,4,7', 'spread');
});

Deno.test('parses booking requests strictly', () => {
  assert(parseBookingRequest({ service: 's2', date: '2026-12-01', time: '14:00', customer_name: 'Sara' })?.service === 'S2', 'valid');
  assert(parseBookingRequest({ service: 'massage', date: '2026-12-01', time: '14:00', customer_name: 'Sara' }) === null, 'service ref required');
  assert(parseBookingRequest({ service: 'S1', date: '01/12/2026', time: '14:00', customer_name: 'Sara' }) === null, 'iso date required');
  assert(parseBookingRequest({ service: 'S1', date: '2026-12-01', time: '14h', customer_name: 'Sara' }) === null, 'HH:MM required');
  assert(parseBookingRequest({ service: 'S1', date: '2026-12-01', time: '14:00', customer_name: ' ' }) === null, 'name required');
});

Deno.test('AI decision carries a booking only when no hand-off', () => {
  const booking = { service: 'S1', date: '2026-12-01', time: '14:00', customer_name: 'Sara' };
  const ok = parseAiDecision(JSON.stringify({ reply: 'Demande enregistrée', handoff: false, reason: null, booking }));
  assert(ok.booking?.time === '14:00', 'booking parsed');
  const handoff = parseAiDecision(JSON.stringify({ reply: 'Je transmets', handoff: true, reason: 'x', booking }));
  assert(!handoff.booking, 'no booking on hand-off');
  const none = parseAiDecision(JSON.stringify({ reply: 'Quel jour ?', handoff: false, reason: null, booking: null }));
  assert(!none.booking, 'null booking');
});

Deno.test('prompts include agenda rules only when booking is on', () => {
  assert(!buildSystemPrompt('Spa').includes('booking'), 'no booking rules by default');
  assert(buildSystemPrompt('Spa', 'request').includes("l'équipe la confirme"), 'request mode wording');
  assert(buildSystemPrompt('Spa', 'confirm').includes('confirme le rendez-vous'), 'confirm mode wording');
  assert(buildUserPrompt('fiche', '', [], 'S1 · Massage').includes('=== AGENDA : DISPONIBILITÉS ==='), 'agenda section');
  assert(!buildUserPrompt('fiche', '', []).includes('AGENDA'), 'no agenda section by default');
});

Deno.test('normalizes customer phone numbers', () => {
  assert(normalizeAgendaPhone('212 600-000 000') === '+212600000000', 'adds plus');
  assert(normalizeAgendaPhone('+212600000000') === '+212600000000', 'keeps plus');
  assert(normalizeAgendaPhone('abc') === null, 'invalid');
});

Deno.test('restaurants book tables with a party size', () => {
  for (const type of ['Restaurant', 'Café', 'Salon de thé', 'Bar']) assert(isTableBusiness(type), `${type} books tables`);
  for (const type of ['Salon de coiffure', 'Barbier', 'Spa', '', null]) assert(!isTableBusiness(type), `${type} books appointments`);
  const base = { service: 'S1', date: '2026-12-01', time: '14:00', customer_name: 'Sara' };
  assert(parseBookingRequest({ ...base, party_size: 5 })?.party_size === 5, 'party size kept');
  assert(parseBookingRequest({ ...base, party_size: 'x' })?.party_size === undefined, 'bad party size dropped');
  assert(buildSystemPrompt('Kissko', 'confirm', true).includes('party_size'), 'table rules ask for party size');
  assert(!buildSystemPrompt('Spa', 'confirm').includes('party_size'), 'appointment rules unchanged');
});
