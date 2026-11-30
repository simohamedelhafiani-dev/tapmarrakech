// Shared checks for public sign-up forms (loyalty card, merchant account).

/**
 * Normalizes a phone number the way the database does (normalize_loyalty_phone),
 * so "06 12 34 56 78", "+212 612345678", "00212612345678" and "612345678" all
 * become "+212612345678". Returns '' when nothing usable was typed.
 */
export function normalizePhone(raw: string): string {
  let v = raw.trim().replace(/[^0-9+]/g, '');
  if (!v) return '';
  if (v.startsWith('00')) v = `+${v.slice(2)}`;
  if (v.startsWith('+')) return `+${v.slice(1).replace(/\+/g, '')}`;
  if (v.startsWith('0') && v.length === 10) return `+212${v.slice(1)}`;
  if (/^[5-7]\d{8}$/.test(v)) return `+212${v}`;
  return `+${v}`;
}

/** Empty string when the phone is valid, otherwise a short message for the customer. */
export function phoneError(raw: string): string {
  if (!raw.trim()) return 'Indiquez votre numéro de téléphone.';
  const v = normalizePhone(raw);
  const digits = raw.replace(/[^0-9+]/g, '');
  if (v.startsWith('+212') || (digits.startsWith('0') && !digits.startsWith('00'))) {
    return /^\+212[5-7]\d{8}$/.test(v) ? '' : 'Numéro marocain incomplet. Exemple : 06 12 34 56 78';
  }
  return /^\+[1-9]\d{7,14}$/.test(v) ? '' : 'Numéro invalide. Exemple : 06 12 34 56 78 ou +33 6 12 34 56 78';
}

/** Readable display: +212 6 12 34 56 78 for Moroccan numbers, otherwise unchanged. */
export function formatPhoneForDisplay(raw: string): string {
  const v = normalizePhone(raw);
  const m = /^\+212([5-7])(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(v);
  return m ? `+212 ${m[1]} ${m[2]} ${m[3]} ${m[4]} ${m[5]}` : raw;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(raw: string): boolean {
  return EMAIL_RE.test(raw.trim());
}

const COMMON_DOMAINS = ['gmail.com', 'hotmail.com', 'hotmail.fr', 'outlook.com', 'outlook.fr', 'yahoo.com', 'yahoo.fr', 'icloud.com', 'live.com', 'live.fr', 'menara.ma'];

function distance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}

/** Suggests a corrected address for common typos (gmial.com, hotmail.con…), or ''. */
export function suggestEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  const at = email.lastIndexOf('@');
  if (at < 1) return '';
  const domain = email.slice(at + 1);
  if (!domain || COMMON_DOMAINS.includes(domain)) return '';
  let best = '';
  let bestScore = 3;
  for (const candidate of COMMON_DOMAINS) {
    const score = distance(domain, candidate);
    if (score > 0 && score < bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best ? `${email.slice(0, at)}@${best}` : '';
}

export type PasswordCheck = { label: string; ok: boolean };

export function passwordChecks(password: string): PasswordCheck[] {
  return [
    { label: '8 caractères minimum', ok: password.length >= 8 },
    { label: 'Une lettre et un chiffre', ok: /[A-Za-zÀ-ÿ]/.test(password) && /\d/.test(password) },
  ];
}

/** Capitalizes each word of a name: "fatima ezzahra" → "Fatima Ezzahra". */
export function tidyName(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/(^|[\s'-])(\p{L})/gu, (_, sep: string, letter: string) => sep + letter.toUpperCase());
}
