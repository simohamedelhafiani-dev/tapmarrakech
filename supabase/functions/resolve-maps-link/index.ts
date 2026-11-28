// Resolves a Google Maps link (including maps.app.goo.gl short links) to coordinates
// for Smart Nearby. Only Google Maps hosts are ever requested (no open proxy / SSRF).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { coordinatesFromMapsUrl, isAllowedMapsHost } from '../_shared/mapsLink.ts';

const corsHeaders = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const MAX_HOPS = 6;
const NOT_FOUND = 'Impossible de trouver le point. Collez le lien de la fiche Google Maps de l’établissement (bouton « Partager »).';

function parseAllowed(raw: string, base?: string): URL | null {
  try {
    const url = new URL(raw, base);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!isAllowedMapsHost(url.hostname)) return null;
    url.protocol = 'https:';
    return url;
  } catch {
    return null;
  }
}

/** Google may answer server requests with a consent page; the real Maps URL is in `continue`. */
function unwrapConsent(url: URL): URL {
  if (!url.hostname.startsWith('consent.')) return url;
  const next = url.searchParams.get('continue');
  return (next && parseAllowed(next)) || url;
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ success: false, error: 'Méthode non autorisée.' }, 405);
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL'), anon = Deno.env.get('SUPABASE_ANON_KEY');
    if (!supabaseUrl || !anon) return json({ success: false, error: 'Configuration Supabase manquante.' }, 500);
    const authorization = request.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return json({ success: false, error: 'Session utilisateur manquante.' }, 401);
    const userClient = createClient(supabaseUrl, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ success: false, error: 'Session utilisateur invalide ou expirée.' }, 401);

    const body = await request.json().catch(() => null);
    const raw = String(body?.url ?? '').trim().slice(0, 2048);
    let current = parseAllowed(raw);
    if (!current) return json({ success: false, error: 'Collez un lien Google Maps (maps.app.goo.gl ou google.com/maps).' }, 400);

    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      current = unwrapConsent(current);
      const found = coordinatesFromMapsUrl(current.toString());
      if (found) return json({ success: true, ...found, resolved_url: current.toString() });
      if (hop === MAX_HOPS) break;

      const response = await fetch(current.toString(), { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KELYANI/1.0)', 'Accept-Language': 'fr' }, signal: AbortSignal.timeout(8000) });
      const location = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && location) {
        const next = parseAllowed(location, current.toString());
        await response.body?.cancel();
        if (!next) return json({ success: false, error: NOT_FOUND }, 422);
        current = next;
        continue;
      }
      // Final page: the place pin is often embedded in the HTML.
      const html = (await response.text()).slice(0, 1_500_000);
      const inPage = coordinatesFromMapsUrl(html);
      if (inPage) return json({ success: true, ...inPage, resolved_url: current.toString() });
      break;
    }
    return json({ success: false, error: NOT_FOUND }, 422);
  } catch (error) {
    console.error('[resolve-maps-link]', error);
    return json({ success: false, error: 'Lien Google Maps momentanément illisible. Réessayez ou utilisez votre position actuelle.' }, 502);
  }
});
