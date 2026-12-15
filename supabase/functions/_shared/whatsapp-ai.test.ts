import { buildKnowledge, buildUserPrompt, cleanDocumentName, formatDocuments, formatOpeningHours, HANDOFF_FALLBACK, MAX_AI_DOCUMENTS_TOTAL_CHARS, normalizeDocumentText, parseAiDecision, wantsHuman } from './whatsapp-ai.ts';

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

const source = {
  establishment: { name: 'Kissko', business_type: 'Restaurant', address: '12 rue X', city: 'Marrakech', phone: '+212600000000', opening_hours: {} },
  categories: [{ id: 'c1', name: 'Tacos' }],
  items: [
    { category_id: 'c1', name: 'Tacos poulet', price: 45 },
    { category_id: null, name: 'Jus', price: '15.5' },
  ],
  promotions: [{ name: 'Menu midi', promo_price: 59, normal_price: 75, end_at: null }],
  loyalty: { enabled: true, program_type: 'points', points_per_currency: 1, currency: 'MAD' },
  rewards: [{ name: 'Boisson offerte', points_required: 100 }],
};

Deno.test('builds the knowledge fiche from establishment data', () => {
  const { text, hasHours, itemCount } = buildKnowledge(source);
  assert(text.includes('# Kissko'), 'name');
  assert(text.includes('Tacos poulet — 45 MAD'), 'menu item with price');
  assert(text.includes('### Autres') && text.includes('Jus — 15.50 MAD'), 'uncategorised item');
  assert(text.includes('Menu midi : 59 MAD au lieu de 75 MAD'), 'promotion');
  assert(text.includes('Boisson offerte : 100 points'), 'loyalty reward');
  assert(!hasHours, 'empty hours object means no hours');
  assert(itemCount === 2, 'item count');
});

Deno.test('formats opening hours in several shapes', () => {
  assert(formatOpeningHours({ monday: { open: '12:00', close: '23:00' }, sunday: { closed: true } }).includes('Lundi : 12:00–23:00'), 'object');
  assert(formatOpeningHours({ sunday: { closed: true } }).includes('Dimanche : Fermé'), 'closed');
  assert(formatOpeningHours({}) === '', 'empty');
  assert(formatOpeningHours(null) === '', 'null');
});

Deno.test('detects explicit requests for a human', () => {
  assert(wantsHuman('Je veux parler à un humain'), 'fr');
  assert(wantsHuman('can I talk to an agent please'), 'en');
  assert(!wantsHuman('Vous êtes ouverts ce soir ?'), 'normal question');
});

Deno.test('parses model output and falls back to a safe hand-off', () => {
  const ok = parseAiDecision('{"reply":"Oui, ouvert jusqu\'à 23h.","handoff":false,"reason":null}');
  assert(ok.reply === "Oui, ouvert jusqu'à 23h." && !ok.handoff && ok.reason === null, 'valid json');
  const wrapped = parseAiDecision('```json\n{"reply":"Je transmets.","handoff":true,"reason":"privatisation"}\n```');
  assert(wrapped.handoff && wrapped.reason === 'privatisation', 'fenced json');
  const bad = parseAiDecision('not json');
  assert(bad.handoff && bad.reply === HANDOFF_FALLBACK, 'fallback');
});

Deno.test('user prompt keeps only the last 12 messages', () => {
  const history = Array.from({ length: 20 }, (_, i) => ({ direction: 'inbound' as const, body: `m${i}` }));
  const prompt = buildUserPrompt('FICHE', '', history);
  assert(!prompt.includes('Client : m7\n') && prompt.includes('Client : m19'), 'history window');
});

Deno.test('reference documents are cleaned, named and capped before reaching the prompt', () => {
  assert(normalizeDocumentText('Coupe\u0000  homme\r\n\r\n\r\n\r\nBrushing\t 80 MAD ') === 'Coupe homme\n\nBrushing 80 MAD', 'text is normalized');
  assert(cleanDocumentName('C:\\Users\\moi\\Tarifs 2026.pdf') === 'Tarifs 2026.pdf', 'folder part is dropped');
  const big = 'x'.repeat(MAX_AI_DOCUMENTS_TOTAL_CHARS);
  const out = formatDocuments([{ file_name: 'a.txt', content: big }, { file_name: 'b.txt', content: 'jamais lu' }]);
  assert(out.startsWith('--- a.txt ---\n'), 'document is titled by its name');
  assert(!out.includes('jamais lu'), 'total size is capped');
  assert(formatDocuments([{ file_name: 'vide.txt', content: '  ' }]) === '', 'empty documents are skipped');
});

Deno.test('documents appear in the prompt only when the establishment gave some', () => {
  const withDocs = buildUserPrompt('# Salon', '', [{ direction: 'inbound', body: 'Prix ?' }], '', '--- tarifs.txt ---\nCoupe 100 MAD');
  assert(withDocs.includes('=== DOCUMENTS') && withDocs.includes('Coupe 100 MAD'), 'documents section present');
  const without = buildUserPrompt('# Salon', '', [{ direction: 'inbound', body: 'Prix ?' }]);
  assert(!without.includes('=== DOCUMENTS'), 'no empty documents section');
});
