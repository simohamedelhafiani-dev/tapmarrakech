export type ImportedContact = {
  phone: string;
  full_name: string | null;
  last_delivery_date: string | null;
  deliveries_count: number;
  notes: string | null;
};

export type ImportResult = { contacts: ImportedContact[]; rejected: number; rows: number };

const HEADERS = {
  phone: ['telephone', 'tel', 'phone', 'numero', 'numero de telephone', 'gsm', 'whatsapp', 'mobile', 'portable'],
  name: ['nom', 'name', 'client', 'nom complet', 'nom et prenom', 'prenom'],
  date: ['date', 'date de livraison', 'derniere livraison', 'livraison', 'date livraison'],
  count: ['nombre de livraisons', 'livraisons', 'nb livraisons', 'commandes', 'nombre de commandes'],
  notes: ['note', 'notes', 'remarque', 'commentaire', 'adresse', 'produit'],
} as const;

const plain = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[_-]+/g, ' ').trim();

/** International form (+212…) of a phone number, or null when it cannot be one. */
export function normalizePhone(value: unknown): string | null {
  let text = String(value ?? '').trim().replace(/[\s.\-()/]/g, '');
  if (text.startsWith('00')) text = `+${text.slice(2)}`;
  if (/^0[5-7]\d{8}$/.test(text)) text = `+212${text.slice(1)}`;
  // Excel drops the leading zero of numbers stored as numbers.
  else if (/^[5-7]\d{8}$/.test(text)) text = `+212${text}`;
  else if (/^212[5-7]\d{8}$/.test(text)) text = `+${text}`;
  text = text.replace(/^\+2120(?=[5-7])/, '+212');
  return /^\+[1-9]\d{7,14}$/.test(text) ? text : null;
}

/** yyyy-mm-dd from an Excel date or a dd/mm/yyyy or yyyy-mm-dd text. */
export function normalizeDate(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  const text = String(value ?? '').trim();
  const fr = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  const [y, m, d] = fr ? [+fr[3], +fr[2], +fr[1]] : iso ? [+iso[1], +iso[2], +iso[3]] : [0, 0, 0];
  const date = new Date(Date.UTC(y, m - 1, d));
  return y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.toISOString().slice(0, 10) : null;
}

export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const first = clean.split(/\r?\n/, 1)[0] ?? '';
  const separator = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];
    if (quoted) {
      if (char === '"' && clean[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === separator) { row.push(cell); cell = ''; }
    else if (char === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (char !== '\r') cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** First row = column titles. Several rows with one number become one client with several deliveries. */
export function readContacts(table: unknown[][]): ImportResult {
  const titles = (table[0] ?? []).map(plain);
  const column = (names: readonly string[]) => titles.findIndex((title) => names.includes(title));
  const at = {
    phone: column(HEADERS.phone), name: column(HEADERS.name), date: column(HEADERS.date),
    count: column(HEADERS.count), notes: column(HEADERS.notes),
  };
  if (at.phone < 0) throw new Error('Colonne « Téléphone » introuvable sur la première ligne du fichier.');

  const byPhone = new Map<string, ImportedContact>();
  let rejected = 0;
  let rows = 0;
  for (const row of table.slice(1)) {
    if (!row.some((cell) => String(cell ?? '').trim())) continue;
    rows += 1;
    const phone = normalizePhone(row[at.phone]);
    if (!phone) { rejected += 1; continue; }
    const name = at.name >= 0 ? String(row[at.name] ?? '').trim().slice(0, 120) : '';
    const notes = at.notes >= 0 ? String(row[at.notes] ?? '').trim().slice(0, 500) : '';
    const date = at.date >= 0 ? normalizeDate(row[at.date]) : null;
    const stated = at.count >= 0 ? Math.floor(Number(row[at.count])) : NaN;
    const count = Number.isFinite(stated) && stated >= 0 ? Math.min(stated, 100000) : date ? 1 : 0;
    const known = byPhone.get(phone);
    if (!known) {
      byPhone.set(phone, { phone, full_name: name || null, last_delivery_date: date, deliveries_count: count, notes: notes || null });
      continue;
    }
    known.full_name ||= name || null;
    known.notes ||= notes || null;
    if (date && (!known.last_delivery_date || date > known.last_delivery_date)) known.last_delivery_date = date;
    known.deliveries_count += count;
  }
  return { contacts: [...byPhone.values()], rejected, rows };
}

export async function readContactFile(file: File): Promise<ImportResult> {
  if (file.size > 5_000_000) throw new Error('Fichier trop lourd (5 Mo maximum).');
  if (/\.(csv|txt)$/i.test(file.name)) return readContacts(parseCsv(await file.text()));
  if (!/\.xlsx$/i.test(file.name)) throw new Error('Choisissez un fichier Excel (.xlsx) ou CSV. Un ancien .xls doit être enregistré en .xlsx.');
  const { default: readXlsxFile } = await import('read-excel-file');
  return readContacts(await readXlsxFile(file));
}
