// Resolves a Google Maps link (including maps.app.goo.gl short links) to coordinates
// for Smart Nearby. Only Google Maps hosts are ever requested (no open proxy / SSRF).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { resolveMapsLink } from '../_shared/mapsResolve.ts';

const corsHeaders = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const NOT_FOUND = 'Impossible de trouver le point. Collez le lien de la fiche Google Maps de l’établissement (bouton « Partager »).';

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
    const hops: unknown[] = [];
    const result = await resolveMapsLink(String(body?.url ?? ''), fetch, hop => hops.push(hop));
    if (result.status === 'not_found') console.info('[resolve-maps-link] no pin found', JSON.stringify(hops));
    if (result.status === 'invalid') return json({ success: false, error: 'Collez un lien Google Maps (maps.app.goo.gl ou google.com/maps).' }, 400);
    if (result.status === 'found') return json({ success: true, ...result.coordinates, resolved_url: result.resolvedUrl });
    return json({ success: false, error: NOT_FOUND }, 422);
  } catch (error) {
    console.error('[resolve-maps-link]', error);
    return json({ success: false, error: 'Lien Google Maps momentanément illisible. Réessayez ou utilisez votre position actuelle.' }, 502);
  }
});
