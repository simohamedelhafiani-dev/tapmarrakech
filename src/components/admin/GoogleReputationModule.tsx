import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Link2,
  MessageSquare,
  RefreshCw,
  Save,
  Settings2,
  Sparkles,
  Star,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/userError';

type Props = { establishmentId: string; mode?: 'connection' | 'ai' | 'sync' | 'links' };

type Connection = {
  id: string;
  connection_source?: 'legacy' | 'account';
  status: 'active' | 'revoked' | 'error';
  last_sync_at: string | null;
  last_error: string | null;
  google_account_id: string | null;
};

type Setting = {
  auto_reply_enabled: boolean;
  auto_reply_language: string;
  auto_reply_tone: string;
  require_approval: boolean;
  auto_reply_min_rating: number;
  sync_interval_minutes: number;
};

type GoogleReview = {
  id: string;
  reviewer_display_name: string | null;
  star_rating: string | null;
  comment: string | null;
  owner_reply: string | null;
  review_created_at: string | null;
  owner_reply_updated_at: string | null;
};

// Default for an establishment that never saved its settings: « Avec validation ».
const emptySettings: Setting = {
  auto_reply_enabled: true,
  auto_reply_language: 'auto',
  auto_reply_tone: 'professional_warm',
  require_approval: true,
  auto_reply_min_rating: 4,
  sync_interval_minutes: 10,
};

function stars(value: string | null) {
  const map: Record<string, number> = {
    ONE: 1,
    TWO: 2,
    THREE: 3,
    FOUR: 4,
    FIVE: 5,
  };
 const normalizedValue = String(value ?? '').toUpperCase();
const mappedValue = map[normalizedValue];

if (mappedValue !== undefined) {
  return mappedValue;
}

const numericValue = Number(value ?? 0);
return Number.isFinite(numericValue) ? numericValue : 0;
}

export default function GoogleReputationModule({ establishmentId, mode = 'ai' }: Props) {
  const [connection, setConnection] = useState<Connection | null>(null);
  const [settings, setSettings] = useState<Setting>(emptySettings);
  const [googleReviewUrl, setGoogleReviewUrl] = useState('');
  const [tripadvisorReviewUrl, setTripadvisorReviewUrl] = useState('');
  const [feedbackBonus, setFeedbackBonus] = useState(10);
  const [reviews, setReviews] = useState<GoogleReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('google-business-admin-dashboard', {
        body: { action: 'load_establishment', establishment_id: establishmentId },
      });
      if (invokeError) throw invokeError;
      if (!data?.success) throw new Error(data?.error || 'Impossible de charger Google Business.');

      const establishment = data.establishment ?? {};
      setGoogleReviewUrl(establishment.google_review_url ?? '');
      setTripadvisorReviewUrl(establishment.tripadvisor_review_url ?? '');
      setFeedbackBonus(Math.max(0, Number(establishment.feedback_bonus_points ?? 10)));
      if (!establishment.google_review_url) {
        const generatedReviewUrl = (data.locations ?? [])
          .map((row: { metadata?: unknown }) => {
            const metadata = row.metadata && typeof row.metadata === 'object' ? row.metadata as Record<string, unknown> : {};
            return typeof metadata.newReviewUri === 'string' ? metadata.newReviewUri : '';
          })
          .find((url: string) => /^https:\/\//i.test(url));
        if (generatedReviewUrl) setGoogleReviewUrl(generatedReviewUrl);
      }
      setConnection((data.connection ?? null) as Connection | null);
      const settingsRow = data.settings as Partial<Setting> | null;
      setSettings(settingsRow ? {
        ...emptySettings,
        ...settingsRow,
        auto_reply_min_rating: Number(settingsRow.auto_reply_min_rating ?? 4),
        sync_interval_minutes: Number(settingsRow.sync_interval_minutes ?? 10),
      } : emptySettings);
      setReviews((data.reviews ?? []) as GoogleReview[]);
    } catch (e) {
      setError(friendlyError(e, 'Impossible de charger Google Business.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [establishmentId]);

  const connectGoogle = async () => {
    setConnecting(true);
    setError('');
    setMessage('');
    // Keep the opener reference so the OAuth URL can be assigned after the Edge Function responds.
    // Using noopener here can leave the newly opened tab stuck on about:blank in some browsers.
    const popup = window.open('about:blank', '_blank');

    try {
      const { data, error: invokeError } = await supabase.functions.invoke(
        'google-business-oauth',
        { body: { establishment_id: establishmentId } },
      );

      if (invokeError) {
        let detail = '';
        const context = (invokeError as { context?: Response }).context;
        if (context && typeof context.json === 'function') {
          try {
            const body = await context.json();
            detail = body?.error || body?.message || '';
          } catch {
            // Keep the Supabase error message when the response body is not JSON.
          }
        }
        throw new Error(detail || invokeError.message);
      }

      if (!data?.success || !data.authorization_url) {
        throw new Error(data?.error || 'Impossible de démarrer Google OAuth.');
      }

      if (popup) {
        popup.location.href = data.authorization_url;
        popup.focus();
      } else {
        window.location.href = data.authorization_url;
      }
    } catch (e) {
      popup?.close();
      setError(friendlyError(e, 'Connexion Google impossible.'));
    } finally {
      setConnecting(false);
    }
  };

  const syncGoogle = async () => {
    setSyncing(true);
    setError('');
    setMessage('');
    try {
      // Explicitly attach the current user session. This prevents the Edge Function
      // gateway from receiving the sync request without an Authorization header.
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      let accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        const refreshed = await supabase.auth.refreshSession();
        if (refreshed.error || !refreshed.data.session?.access_token) {
          throw new Error('Votre session KELYANI a expiré. Reconnectez-vous puis relancez la synchronisation.');
        }
        accessToken = refreshed.data.session.access_token;
      }
      if (!accessToken) {
        throw new Error('Aucune session KELYANI valide. Reconnectez-vous puis relancez la synchronisation.');
      }

      // Use fetch directly so an HTML gateway/protection response is captured as text
      // instead of being auto-parsed as JSON inside supabase.functions.invoke().
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      if (!supabaseUrl || !supabaseAnonKey) {
        throw new Error('Service momentanément indisponible. Réessayez dans un instant.');
      }

      const baseUrl = supabaseUrl.endsWith('/') ? supabaseUrl.slice(0, -1) : supabaseUrl;
      const makeSyncRequest = (token: string) => fetch(`${baseUrl}/functions/v1/google-business-sync-access-test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(connection?.connection_source === 'account' && connection.id
          ? { google_business_account_id: connection.id }
          : { establishment_id: establishmentId }),
      });
      let response = await makeSyncRequest(accessToken);
      if (response.status === 401) {
        const refreshed = await supabase.auth.refreshSession();
        if (refreshed.error || !refreshed.data.session?.access_token) {
          throw new Error('Votre session a expiré. Reconnectez-vous puis relancez la synchronisation.');
        }
        accessToken = refreshed.data.session.access_token;
        response = await makeSyncRequest(accessToken);
      }
      const rawBody = await response.text();
      let data: { success?: boolean; error?: string; message?: string; locations?: number; reviews?: number } | null = null;
      try {
        data = JSON.parse(rawBody);
      } catch {
        // Do not display raw gateway/HTML bodies: they are not actionable and may
        // contain infrastructure details. Keep only the HTTP status in the UI.
        throw new Error('La synchronisation Google n’a pas abouti. Réessayez dans quelques minutes.');
      }
      if (!response.ok) {
        throw new Error(data?.error || data?.message || 'La synchronisation Google n’a pas abouti. Réessayez dans quelques minutes.');
      }
      if (!data?.success) throw new Error(data?.error || 'Synchronisation impossible.');
      setMessage(`Synchronisation terminée : ${data.locations ?? 0} établissement(s), ${data.reviews ?? 0} avis.`);
      await load();
    } catch (e) {
      setError(friendlyError(e, 'Synchronisation Google impossible.'));
    } finally {
      setSyncing(false);
    }
  };

  const saveSettings = async (scope: 'ai' | 'sync' | 'links') => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const action = scope === 'links' ? 'save_links' : 'save_settings';
      const payload = scope === 'ai'
        ? {
            action,
            scope,
            establishment_id: establishmentId,
            // The AI always prepares a reply; the mode only decides who publishes it.
            auto_reply_enabled: true,
            auto_reply_language: settings.auto_reply_language,
            auto_reply_tone: settings.auto_reply_tone,
            require_approval: settings.require_approval,
            auto_reply_min_rating: settings.auto_reply_min_rating,
          }
        : scope === 'sync'
          ? { action, scope, establishment_id: establishmentId, sync_interval_minutes: settings.sync_interval_minutes }
          : {
              action,
              establishment_id: establishmentId,
              google_review_url: googleReviewUrl.trim(),
              tripadvisor_review_url: tripadvisorReviewUrl.trim(),
              feedback_bonus_points: Math.max(0, Math.floor(Number(feedbackBonus) || 0)),
            };
      const { data, error: invokeError } = await supabase.functions.invoke('google-business-admin-dashboard', { body: payload });
      if (invokeError) throw invokeError;
      if (!data?.success) throw new Error(data?.error || 'Impossible d’enregistrer les paramètres.');

      if (scope === 'links') setFeedbackBonus(Math.max(0, Math.floor(Number(feedbackBonus) || 0)));
      setMessage(scope === 'ai'
        ? (settings.require_approval ? 'Réponses aux avis : mode « Avec validation » enregistré.' : 'Réponses aux avis : mode « Automatique » enregistré.')
        : scope === 'sync'
          ? 'Fréquence de synchronisation enregistrée.'
          : 'Liens et bonus du questionnaire enregistrés.');
    } catch (e) {
      setError(friendlyError(e, 'Impossible d’enregistrer les paramètres.'));
    } finally {
      setSaving(false);
    }
  };

  const summary = useMemo(() => {
    const ratings = reviews.map((review) => stars(review.star_rating)).filter((n) => n > 0);
    const average = ratings.length
      ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length
      : 0;
    return {
      total: reviews.length,
      replied: reviews.filter((review) => Boolean(review.owner_reply)).length,
      average,
    };
  }, [reviews]);

  if (loading) {
    return <div className="grid min-h-[320px] place-items-center text-sm text-[#2B1A12]/65">Chargement Google Business…</div>;
  }

  return (
    <div className="space-y-5">
      {mode === 'connection' && (
      <div className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#4A2C1D]">Réputation Google</p>
            <h3 className="mt-1 text-2xl font-semibold text-[#2B1A12]">Google Business Profile</h3>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#2B1A12]/70">
              Connexion, synchronisation et réponses IA sont administrées ici. Le Responsable reste en lecture seule.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {connection?.status === 'active' ? (
              <>
                <span className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-3 py-2 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 size={14} /> Connecté
                </span>
                <button type="button" onClick={() => void syncGoogle()} disabled={syncing} className="inline-flex items-center gap-2 rounded-xl bg-[#E6D9C4] px-4 py-2.5 text-xs font-semibold text-[#2B1A12] disabled:opacity-50">
                  <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} /> {syncing ? 'Synchronisation…' : 'Synchroniser'}
                </button>
              </>
            ) : (
              <button type="button" onClick={() => void connectGoogle()} disabled={connecting} className="inline-flex items-center gap-2 rounded-xl bg-[#E6D9C4] px-4 py-2.5 text-xs font-semibold text-[#2B1A12] disabled:opacity-50">
                <Link2 size={14} /> {connecting ? 'Connexion…' : 'Connecter Google'}
              </button>
            )}
          </div>
        </div>
        {connection?.last_sync_at && <p className="mt-4 text-[10px] text-[#2B1A12]/55">Dernière synchronisation : {new Date(connection.last_sync_at).toLocaleString('fr-FR')}</p>}
        {connection?.last_error && <p className="mt-2 text-xs text-[#4A2C1D]">{connection.last_error}</p>}
      </div>

      )}

      {(error || message) && (
        <div className={`rounded-2xl border p-4 text-sm ${error ? 'border-red-400/20 bg-red-400/5 text-red-700' : 'border-emerald-400/20 bg-emerald-400/5 text-emerald-700'}`}>
          {error ? <AlertTriangle size={16} className="mr-2 inline" /> : <CheckCircle2 size={16} className="mr-2 inline" />}
          {error || message}
        </div>
      )}

      {mode === 'connection' && (
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] p-5"><p className="text-[10px] uppercase tracking-[0.16em] text-[#2B1A12]/60">Avis Google</p><p className="mt-2 text-2xl font-semibold text-[#4A2C1D]">{summary.total}</p></div>
        <div className="rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] p-5"><p className="text-[10px] uppercase tracking-[0.16em] text-[#2B1A12]/60">Note moyenne</p><p className="mt-2 text-2xl font-semibold text-[#4A2C1D]">{summary.average ? summary.average.toFixed(1) : '—'} ★</p></div>
        <div className="rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] p-5"><p className="text-[10px] uppercase tracking-[0.16em] text-[#2B1A12]/60">Réponses générées</p><p className="mt-2 text-2xl font-semibold text-[#4A2C1D]">{summary.replied}</p></div>
      </div>

      )}

      {mode === 'ai' && (
      <section className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6">
        <div className="flex items-center gap-2"><Settings2 size={17} className="text-[#4A2C1D]" /><h3 className="font-semibold text-[#2B1A12]">Réponses aux avis</h3></div>
        <p className="mt-2 max-w-2xl text-xs leading-5 text-[#2B1A12]/65">Dès qu’un nouvel avis Google arrive, l’IA rédige une réponse dans la langue de l’avis, au ton choisi, en tenant compte de la note et du contenu. Choisissez qui la publie.</p>
        <div className="mt-5 grid gap-3 md:grid-cols-2" role="radiogroup" aria-label="Réponses aux avis">
          {([
            { approval: true, title: 'Avec validation', text: 'La réponse est préparée en brouillon. Vous la relisez puis cliquez « Valider et publier ».', badge: 'Par défaut' },
            { approval: false, title: 'Automatique', text: 'La réponse générée est publiée sur Google sans action de votre part.', badge: null },
          ] as const).map((option) => {
            const selected = settings.require_approval === option.approval;
            return (
              <label key={option.title} className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition ${selected ? 'border-[#4A2C1D] bg-[#E6D9C4]/40' : 'border-[#E6D9C4] bg-[#F4EBDD]'}`}>
                <input type="radio" name={`reply-mode-${establishmentId}`} className="mt-1" checked={selected} onChange={() => setSettings((v) => ({ ...v, require_approval: option.approval }))} />
                <span>
                  <span className="flex items-center gap-2 text-sm font-semibold text-[#2B1A12]">{option.title}{option.badge && <span className="rounded-full bg-[#2B1A12]/5 px-2 py-0.5 text-[10px] font-medium text-[#2B1A12]/65">{option.badge}</span>}</span>
                  <span className="mt-1 block text-xs leading-5 text-[#2B1A12]/65">{option.text}</span>
                </span>
              </label>
            );
          })}
        </div>
        {!settings.require_approval && (
          <label className="mt-3 flex items-start gap-3 rounded-2xl border border-[#E6D9C4] bg-[#F4EBDD] p-4">
            <input type="checkbox" className="mt-1" checked={settings.auto_reply_min_rating >= 4} onChange={(e) => setSettings((v) => ({ ...v, auto_reply_min_rating: e.target.checked ? 4 : 1 }))} />
            <span><span className="block text-sm font-semibold text-[#2B1A12]">Garder la validation pour les avis de 1 à 3 étoiles</span><span className="mt-1 block text-xs text-[#2B1A12]/60">Les avis positifs (4 et 5 étoiles) sont publiés automatiquement ; les avis mitigés ou négatifs attendent votre validation.</span></span>
          </label>
        )}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <label className="block"><span className="mb-2 block text-xs font-semibold text-[#2B1A12]/75">Langue</span><select value={settings.auto_reply_language} onChange={(e) => setSettings((v) => ({ ...v, auto_reply_language: e.target.value }))} className="w-full rounded-xl border border-[#E6D9C4] bg-[#F4EBDD] px-3 py-3 text-sm text-[#2B1A12]"><option value="auto">Détecter la langue de chaque avis</option><option value="fr">Français</option><option value="en">English</option><option value="ar">العربية</option></select></label>
          <label className="block"><span className="mb-2 block text-xs font-semibold text-[#2B1A12]/75">Ton</span><select value={settings.auto_reply_tone} onChange={(e) => setSettings((v) => ({ ...v, auto_reply_tone: e.target.value }))} className="w-full rounded-xl border border-[#E6D9C4] bg-[#F4EBDD] px-3 py-3 text-sm text-[#2B1A12]"><option value="professional_warm">Professionnel & chaleureux</option><option value="professional">Professionnel</option><option value="friendly">Amical</option><option value="luxury">Premium / luxe</option></select></label>
        </div>
        <button type="button" onClick={() => void saveSettings('ai')} disabled={saving} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#E6D9C4] px-4 py-2.5 text-xs font-semibold text-[#2B1A12] disabled:opacity-50"><Save size={14} /> {saving ? 'Enregistrement…' : 'Enregistrer les paramètres'}</button>
      </section>


      )}

      {mode === 'links' && (
      <section className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6">
        <div className="flex items-center gap-2"><Sparkles size={17} className="text-[#4A2C1D]" /><h3 className="font-semibold text-[#2B1A12]">Avis & retour client</h3></div>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <label className="block md:col-span-2"><span className="mb-2 block text-xs font-semibold text-[#2B1A12]/75">Lien avis Google</span><input value={googleReviewUrl} onChange={(e) => setGoogleReviewUrl(e.target.value)} placeholder="https://g.page/…" className="w-full rounded-xl border border-[#E6D9C4] bg-[#F4EBDD] px-3 py-3 text-sm text-[#2B1A12]" /></label>
          <label className="block md:col-span-2"><span className="mb-2 block text-xs font-semibold text-[#2B1A12]/75">Lien avis TripAdvisor</span><input value={tripadvisorReviewUrl} onChange={(e) => setTripadvisorReviewUrl(e.target.value)} placeholder="https://www.tripadvisor.fr/…" className="w-full rounded-xl border border-[#E6D9C4] bg-[#F4EBDD] px-3 py-3 text-sm text-[#2B1A12]" /></label>
          <label className="block"><span className="mb-2 block text-xs font-semibold text-[#2B1A12]/75">Bonus questionnaire privé (points)</span><input type="number" min="0" max="10000" step="1" value={feedbackBonus} onChange={(e) => setFeedbackBonus(Math.max(0, Math.floor(Number(e.target.value) || 0)))} className="w-full rounded-xl border border-[#E6D9C4] bg-[#F4EBDD] px-3 py-3 text-sm text-[#2B1A12]" /><span className="mt-1 block text-[10px] text-[#2B1A12]/60">Attribué une seule fois après l’envoi du questionnaire privé.</span></label>
        </div>
        <p className="mt-3 text-[10px] leading-5 text-[#2B1A12]/65">Les points configurés ici récompensent uniquement le questionnaire privé de satisfaction, jamais la publication d’un avis Google ou TripAdvisor.</p>
        <button type="button" onClick={() => void saveSettings('links')} disabled={saving} className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#4A2C1D]/30 px-4 py-2.5 text-xs font-semibold text-[#4A2C1D] disabled:opacity-50"><Save size={14} /> Enregistrer les liens et le bonus</button>
      </section>


      )}

      {mode === 'sync' && (
        <section className="rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6">
          <div className="flex items-center gap-2"><RefreshCw size={17} className="text-[#4A2C1D]" /><h3 className="font-semibold text-[#2B1A12]">Fréquence de synchronisation</h3></div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#2B1A12]/70">Définissez à quelle fréquence KELYANI vérifie les nouveaux avis de cet établissement. La synchronisation manuelle reste disponible dans la section de connexion.</p>
          <label className="mt-5 block max-w-xl"><span className="mb-2 block text-xs font-semibold text-[#2B1A12]/75">Intervalle de rafraîchissement</span><select value={settings.sync_interval_minutes} onChange={(e) => setSettings((v) => ({ ...v, sync_interval_minutes: Number(e.target.value) }))} className="w-full rounded-xl border border-[#E6D9C4] bg-[#F4EBDD] px-3 py-3 text-sm text-[#2B1A12]"><option value={5}>Toutes les 5 minutes — flux élevé</option><option value={10}>Toutes les 10 minutes — recommandé</option><option value={15}>Toutes les 15 minutes</option><option value={30}>Toutes les 30 minutes — flux modéré</option><option value={60}>Toutes les heures — flux faible</option></select><p className="mt-2 text-xs text-[#2B1A12]/60">Le planificateur vérifie périodiquement les établissements et respecte cet intervalle configuré.</p></label>
          <button type="button" onClick={() => void saveSettings('sync')} disabled={saving} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#E6D9C4] px-4 py-2.5 text-xs font-semibold text-[#2B1A12] disabled:opacity-50"><Save size={14} /> {saving ? 'Enregistrement…' : 'Enregistrer la fréquence'}</button>
        </section>
      )}

      {mode === 'ai' || mode === 'links' ? (
      <div className="flex items-start gap-3 rounded-2xl border border-[#E6D9C4] bg-[#F4EBDD] p-4 text-xs text-[#2B1A12]/65">
        <Star size={15} className="mt-0.5 shrink-0 text-[#4A2C1D]" />
        <p>Les programmes de fidélité restent indépendants des avis publics. Ne conditionnez jamais une récompense à la publication d’un avis.</p>
      </div>
      ) : null}
    </div>
  );
}

