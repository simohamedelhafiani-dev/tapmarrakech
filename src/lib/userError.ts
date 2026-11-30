// Turns technical errors (Supabase, Postgres, network, Edge Functions, browser) into
// short messages a merchant or a customer can act on. Messages our own SQL functions
// raise in French are already written for users and are kept as they are.

export const GENERIC_ERROR = 'Une erreur est survenue. Réessayez dans un instant.';

type Rule = { test: RegExp; message: string | null };

// `message: null` means "technical, use the screen's own fallback text".
const RULES: Rule[] = [
  { test: /invalid login credentials/i, message: 'Email ou mot de passe incorrect.' },
  { test: /email not confirmed/i, message: 'Votre adresse e-mail n’est pas encore confirmée.' },
  { test: /user already registered|already been registered/i, message: 'Un compte existe déjà avec cet email.' },
  { test: /password should be at least|weak password|password is too short/i, message: 'Le mot de passe doit contenir au moins 8 caractères.' },
  { test: /failed to fetch|networkerror|network request failed|load failed|err_internet|err_network|fetch failed/i, message: 'Connexion internet instable. Vérifiez votre connexion puis réessayez.' },
  { test: /jwt expired|invalid jwt|refresh token|auth session missing|not authenticated|session.*expired|401\b/i, message: 'Votre session a expiré. Reconnectez-vous.' },
  { test: /rate limit|too many requests|\b429\b/i, message: 'Trop de tentatives. Patientez quelques minutes puis réessayez.' },
  { test: /permission denied|row-level security|\b42501\b|not allowed|forbidden|\b403\b/i, message: 'Vous n’avez pas les droits nécessaires pour cette action.' },
  { test: /duplicate key|\b23505\b|unique constraint/i, message: 'Cet élément existe déjà.' },
  { test: /foreign key|\b23503\b/i, message: 'Cet élément est lié à d’autres données et ne peut pas être modifié ainsi.' },
  { test: /null value in column|\b23502\b/i, message: 'Un champ obligatoire est manquant.' },
  { test: /check constraint|\b23514\b|invalid input syntax|\b22P02\b|value too long|\b22001\b|out of range|\b22003\b/i, message: 'Certaines informations saisies ne sont pas valides. Vérifiez le formulaire.' },
  { test: /payload too large|\b413\b|maximum allowed size|exceeded.*size|file size/i, message: 'Le fichier est trop volumineux.' },
  { test: /mime type|invalid_mime|unsupported (file|media)/i, message: 'Format de fichier non pris en charge.' },
  { test: /timeout|timed out|\b50[234]\b|gateway/i, message: 'Le serveur met trop de temps à répondre. Réessayez dans un instant.' },
  { test: /could not find the function|schema cache|\bPGRST\d+|could not choose the best candidate/i, message: null },
  { test: /edge function|non-2xx|functionshttperror|functionsfetcherror|functionsrelayerror/i, message: null },
  { test: /supabase|vercel|\bsql\b|\bjson\b|\bhttp\b|typeerror|referenceerror|syntaxerror|cannot read|undefined|is not a function|unexpected token|\bnull\b/i, message: null },
];

const FRENCH_HINT = /[àâçéèêëîïôûùüÿœ’]|\b(le|la|les|de|des|du|un|une|vos|votre|pour|avec|est|pas|ce|cette|impossible|veuillez|réessayez)\b/i;
const ENGLISH_HINT = /\b(the|is|not|failed|error|invalid|could|unable|cannot|missing|unknown|required|must|already|does|something|wrong|went|please|try|request|server|unexpected|returned|status)\b/i;

/** Friendly version of a raw error text. `fallback` is the screen's own message for the action. */
export function friendlyErrorMessage(raw: unknown, fallback?: string, code?: string): string {
  const text = String(raw ?? '').trim();
  const safeFallback = fallback?.trim() || GENERIC_ERROR;
  if (!text && !code) return safeFallback;
  const probe = code ? `${text} ${code}` : text;
  for (const rule of RULES) {
    if (rule.test.test(probe)) return rule.message ?? safeFallback;
  }
  if (!text) return safeFallback;
  // English technical sentences from libraries or the database.
  if (!FRENCH_HINT.test(text) && ENGLISH_HINT.test(text)) return safeFallback;
  return text;
}

/** Same as friendlyErrorMessage, for an Error / Supabase error object or anything thrown. */
export function friendlyError(error: unknown, fallback?: string): string {
  if (error && typeof error === 'object') {
    const candidate = error as { message?: unknown; error_description?: unknown; error?: unknown; code?: unknown };
    const message = candidate.message ?? candidate.error_description ?? candidate.error;
    // Codes raised on purpose by our SQL functions (P0001) carry a message written for users.
    const code = typeof candidate.code === 'string' && candidate.code !== 'P0001' ? candidate.code : undefined;
    return friendlyErrorMessage(typeof message === 'string' ? message : '', fallback, code);
  }
  return friendlyErrorMessage(error, fallback);
}

/**
 * For whole sentences built as "Impossible de … : <technical detail>": keeps the readable
 * part and drops the technical tail. Plain French sentences are returned unchanged.
 */
export function sanitizeUserMessage(raw: unknown): string {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  const cleaned = friendlyErrorMessage(text, '\u0000');
  if (cleaned === text) return text;
  const match = /^([\s\S]{6,}?)\s?:\s+([\s\S]+)$/.exec(text);
  if (match && FRENCH_HINT.test(match[1]) && friendlyErrorMessage(match[2], '\u0000') !== match[2]) {
    const detail = friendlyErrorMessage(match[2], '\u0000');
    const prefix = match[1].trim().replace(/[.\s]+$/, '');
    return detail === '\u0000' ? `${prefix}.` : `${prefix}.\n${detail}`;
  }
  return cleaned === '\u0000' ? GENERIC_ERROR : cleaned;
}
