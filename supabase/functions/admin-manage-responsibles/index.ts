import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const url = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const adminClient = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ success: false, error: 'Méthode non autorisée.' }, 405);

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ success: false, error: 'Session administrateur manquante.' }, 401);
    const token = authHeader.replace(/^Bearer\s+/i, '');
    const { data: { user }, error: authError } = await adminClient.auth.getUser(token);
    if (authError || !user) return json({ success: false, error: 'Session invalide.' }, 401);

    const { data: actor, error: actorError } = await adminClient.from('profiles').select('role').eq('id', user.id).maybeSingle();
    if (actorError) return json({ success: false, error: 'Vérification administrateur impossible.' }, 500);
    if (actor?.role !== 'admin') return json({ success: false, error: 'Accès administrateur requis.' }, 403);

    const body = await req.json();
    const action = String(body.action ?? '');

    if (action === 'list') {
      const [{ data: profiles, error: profilesError }, { data: staff, error: staffError }] = await Promise.all([
        adminClient.from('profiles').select('id, name, email, created_at').eq('role', 'responsible').order('created_at', { ascending: false }),
        adminClient.from('establishment_staff').select('user_id').eq('role', 'MANAGER').eq('active', true),
      ]);
      if (profilesError || staffError) return json({ success: false, error: 'Impossible de charger les comptes responsables.', details: profilesError?.message ?? staffError?.message }, 500);
      const assigned = new Set((staff ?? []).map((row) => row.user_id));
      return json({ success: true, responsibles: (profiles ?? []).filter((profile) => !assigned.has(profile.id)) });
    }

    if (action === 'unassign') {
      const userId = String(body.user_id ?? '').trim();
      if (!userId) return json({ success: false, error: 'Compte responsable obligatoire.' }, 400);

      const { data: target, error: targetError } = await adminClient
        .from('profiles')
        .select('id, role')
        .eq('id', userId)
        .maybeSingle();
      if (targetError || !target) return json({ success: false, error: 'Compte responsable introuvable.' }, 404);
      if (target.role !== 'responsible') return json({ success: false, error: 'Seuls les comptes responsables peuvent être désattribués.' }, 400);

      const { error: updateError } = await adminClient
        .from('establishment_staff')
        .update({ active: false })
        .eq('user_id', userId)
        .eq('role', 'MANAGER')
        .eq('active', true);
      if (updateError) return json({ success: false, error: 'Impossible de désattribuer ce responsable.', details: updateError.message }, 500);
      return json({ success: true });
    }

    if (action === 'assign' || action === 'set_establishments') {
      const userId = String(body.user_id ?? '').trim();
      const ids: string[] = action === 'assign'
        ? [String(body.establishment_id ?? '').trim()].filter(Boolean)
        : Array.isArray(body.establishment_ids) ? [...new Set<string>(body.establishment_ids.map((id: unknown) => String(id).trim()).filter(Boolean))] : [];
      if (!userId || (action === 'assign' && !ids.length) || (action === 'set_establishments' && !Array.isArray(body.establishment_ids))) {
        return json({ success: false, error: 'Compte et établissement obligatoires.' }, 400);
      }

      const { data: target, error: targetError } = await adminClient.from('profiles').select('id, role').eq('id', userId).maybeSingle();
      if (targetError || !target) return json({ success: false, error: 'Compte responsable introuvable.' }, 404);
      if (target.role !== 'responsible') return json({ success: false, error: 'Seuls les comptes responsables peuvent être attribués.' }, 400);

      if (ids.length) {
        const { data: found, error: foundError } = await adminClient.from('establishments').select('id').in('id', ids);
        if (foundError || found?.length !== ids.length) return json({ success: false, error: 'Établissement introuvable.' }, 404);
        // One row per (establishment, account): add the missing ones and reactivate the others.
        const { error: upsertError } = await adminClient.from('establishment_staff').upsert(
          ids.map((id) => ({ establishment_id: id, user_id: userId, role: 'MANAGER', active: true })),
          { onConflict: 'establishment_id,user_id' },
        );
        if (upsertError) return json({ success: false, error: 'Impossible d’attribuer le responsable.', details: upsertError.message }, 500);
      }

      // set_establishments gives the full list: every other assignment is withdrawn.
      if (action === 'set_establishments') {
        let removal = adminClient.from('establishment_staff').update({ active: false }).eq('user_id', userId).eq('role', 'MANAGER').eq('active', true);
        if (ids.length) removal = removal.not('establishment_id', 'in', `(${ids.join(',')})`);
        const { error: removalError } = await removal;
        if (removalError) return json({ success: false, error: 'Impossible de retirer les anciens établissements.', details: removalError.message }, 500);
      }
      return json({ success: true });
    }

    return json({ success: false, error: 'Action inconnue.' }, 400);
  } catch (error) {
    console.error('admin-manage-responsibles:', error);
    return json({ success: false, error: error instanceof Error ? error.message : 'Erreur serveur.' }, 500);
  }
});
