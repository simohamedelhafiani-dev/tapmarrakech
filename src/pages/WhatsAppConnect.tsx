import { selectedEstablishmentId } from '@/lib/selectedEstablishment';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { friendlyError } from '@/lib/userError';

type Establishment = { id: string; name?: string };
type ConnectionStatus = {
  status: string | null;
  display_phone_number: string | null;
  business_name: string | null;
  token_expires_at: string | null;
  connected_at: string | null;
  updated_at: string | null;
  last_inbound_at: string | null;
};
type StatusTone = 'ok' | 'warn' | 'off' | 'none';

const RENEW_WARNING_MS = 7 * 24 * 60 * 60 * 1000;
const dateFormatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeFormatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatRelative(date: Date, now: number): string {
  const diff = Math.max(0, now - date.getTime());
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  return `il y a ${days} j`;
}

function describeConnection(connection: ConnectionStatus | null, now: number) {
  const phone = connection?.display_phone_number || '';
  if (!connection || !connection.status) {
    return { tone: 'none' as StatusTone, title: 'Aucun WhatsApp connecté', badge: 'Non connecté', hint: 'Cliquez sur « Connecter mon WhatsApp via Meta » pour relier le numéro de cet établissement.' };
  }
  const expiresAt = parseDate(connection.token_expires_at);
  if (connection.status === 'active' || connection.status === 'connected') {
    if (expiresAt && expiresAt.getTime() <= now) {
      return { tone: 'off' as StatusTone, title: 'Accès Meta expiré', badge: 'Hors ligne', hint: `L’accès Meta a expiré le ${dateFormatter.format(expiresAt)}. Reconnectez ${phone || 'le numéro'} pour recevoir à nouveau les messages.` };
    }
    if (expiresAt && expiresAt.getTime() - now <= RENEW_WARNING_MS) {
      const days = Math.max(1, Math.ceil((expiresAt.getTime() - now) / 86400000));
      return { tone: 'warn' as StatusTone, title: 'WhatsApp connecté', badge: 'À renouveler', hint: `L’accès Meta expire dans ${days} jour${days > 1 ? 's' : ''} (${dateFormatter.format(expiresAt)}). Cliquez sur « Reconnecter » pour le prolonger.` };
    }
    return { tone: 'ok' as StatusTone, title: 'WhatsApp connecté', badge: 'Actif', hint: '' };
  }
  if (connection.status === 'pending') {
    return { tone: 'warn' as StatusTone, title: 'Connexion en cours de finalisation', badge: 'En attente', hint: 'Le compte Meta est enregistré, mais le numéro n’est pas encore activé. Relancez la connexion si ça dure plus de quelques minutes.' };
  }
  if (connection.status === 'paused') {
    return { tone: 'warn' as StatusTone, title: 'WhatsApp en pause', badge: 'En pause', hint: 'La connexion existe mais elle est suspendue. Reconnectez le numéro pour la réactiver.' };
  }
  return { tone: 'off' as StatusTone, title: 'WhatsApp déconnecté', badge: 'Hors ligne', hint: `Les messages clients n’arrivent plus dans KELYANI. Reconnectez ${phone || 'le numéro'}.` };
}

const toneStyles: Record<StatusTone, { card: string; dot: string; badge: string }> = {
  // Hex values on purpose: the KELYANI Tailwind theme remaps `emerald` to brand brown.
  ok: { card: 'border-[#A7F3D0] bg-[#ECFDF5]', dot: 'bg-[#10B981] ring-4 ring-[#D1FAE5]', badge: 'bg-[#059669] text-white' },
  warn: { card: 'border-[#FDE68A] bg-[#FFFBEB]', dot: 'bg-[#F59E0B] ring-4 ring-[#FEF3C7]', badge: 'bg-[#D97706] text-white' },
  off: { card: 'border-[#FECACA] bg-[#FEF2F2]', dot: 'bg-[#EF4444] ring-4 ring-[#FEE2E2]', badge: 'bg-[#DC2626] text-white' },
  none: { card: 'border-[#D8C7AE] bg-[#F5EFE6]', dot: 'bg-[#A8A29E]', badge: 'bg-[#D8C7AE] text-[#2B1A12]' },
};

function ConnectionStatusCard({ connection, loading, failed }: { connection: ConnectionStatus | null; loading: boolean; failed: boolean }) {
  if (loading) {
    return <div className="mt-5 rounded-2xl border border-[#D8C7AE] bg-[#F5EFE6] p-4 text-sm text-[#2B1A12]/70">Vérification de la connexion WhatsApp…</div>;
  }
  if (failed) {
    return <div className="mt-5 rounded-2xl border border-[#D8C7AE] bg-[#F5EFE6] p-4 text-sm text-[#2B1A12]/70">Impossible de vérifier l’état de la connexion pour le moment.</div>;
  }
  const now = Date.now();
  const info = describeConnection(connection, now);
  const styles = toneStyles[info.tone];
  const lastInbound = parseDate(connection?.last_inbound_at);
  const expiresAt = parseDate(connection?.token_expires_at);
  const showDetails = Boolean(connection?.status);

  return (
    <div role="status" aria-live="polite" className={`mt-5 rounded-2xl border p-4 ${styles.card}`}>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${styles.dot}`} />
        <span className="font-semibold">{info.title}</span>
        <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles.badge}`}>{info.badge}</span>
      </div>
      {showDetails && (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {connection?.display_phone_number && (<><dt className="text-[#7A6556]">Numéro</dt><dd className="font-medium">{connection.display_phone_number}</dd></>)}
          {connection?.business_name && (<><dt className="text-[#7A6556]">Compte</dt><dd className="font-medium">{connection.business_name}</dd></>)}
          <dt className="text-[#7A6556]">Dernier message reçu</dt>
          <dd className="font-medium">{lastInbound ? `${formatRelative(lastInbound, now)} (${dateTimeFormatter.format(lastInbound)})` : 'aucun pour l’instant'}</dd>
          {expiresAt && (<><dt className="text-[#7A6556]">Accès Meta valable jusqu’au</dt><dd className="font-medium">{dateFormatter.format(expiresAt)}</dd></>)}
        </dl>
      )}
      {info.hint && <p className="mt-3 text-sm text-[#2B1A12]/75">{info.hint}</p>}
    </div>
  );
}
type MetaSignupAssets = { wabaId: string; phoneNumberId: string | null };
type MetaLoginResponse = {
  authResponse?: { code?: string };
  error?: { message?: string };
  status?: string;
};
type MetaSignupMessage = {
  type?: string;
  event?: string;
  data?: {
    waba_id?: string;
    waba_ids?: string[];
    phone_number_id?: string;
    current_step?: string;
    error_message?: string;
  };
};

declare global {
  interface Window {
    FB?: {
      init: (options: { appId: string; autoLogAppEvents: boolean; xfbml: boolean; version: string }) => void;
      login: (callback: (response: MetaLoginResponse) => void, options: {
        config_id: string;
        response_type: 'code';
        override_default_response_type: true;
        extras: { setup: Record<string, never>; featureType?: 'whatsapp_business_app_onboarding' };
      }) => void;
    };
  }
}

const appId = import.meta.env.VITE_META_APP_ID as string | undefined;
const configId = import.meta.env.VITE_META_EMBEDDED_SIGNUP_CONFIG_ID as string | undefined;
const graphVersion = (import.meta.env.VITE_META_GRAPH_API_VERSION as string | undefined) || 'v27.0';
let initializedAppId: string | null = null;

function loadFacebookSdk(): Promise<NonNullable<Window['FB']>> {
  if (window.FB) return Promise.resolve(window.FB);

  return new Promise((resolve, reject) => {
    let script = document.getElementById('facebook-jssdk') as HTMLScriptElement | null;
    const shouldAppend = !script;
    if (!script) {
      script = document.createElement('script');
      script.id = 'facebook-jssdk';
      script.src = 'https://connect.facebook.net/en_US/sdk.js';
      script.async = true;
      script.defer = true;
      script.crossOrigin = 'anonymous';
    }

    let settled = false;
    const timeout = window.setTimeout(() => finish(new Error('Délai dépassé pendant le chargement du SDK Meta.')), 15000);
    const poll = window.setInterval(() => {
      if (window.FB) finish();
    }, 100);
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      window.clearInterval(poll);
      script?.removeEventListener('load', onLoad);
      script?.removeEventListener('error', onError);
      if (error) reject(error);
      else if (window.FB) resolve(window.FB);
      else reject(new Error('SDK Meta indisponible.'));
    };
    const onLoad = () => finish(window.FB ? undefined : new Error('SDK Meta chargé sans initialiser Facebook.'));
    const onError = () => finish(new Error('Impossible de télécharger le SDK Meta.'));
    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });
    if (shouldAppend) document.head.appendChild(script);
  });
}

function startEmbeddedSignup(facebook: NonNullable<Window['FB']>, embeddedConfigId: string, signal: AbortSignal) {
  return new Promise<{ code: string; assets: MetaSignupAssets }>((resolve, reject) => {
    let code: string | null = null;
    let assets: MetaSignupAssets | null = null;
    // Bind signup session messages to the first accepted popup/frame source.
    // This narrows cross-window spoofing; Meta does not echo our server nonce here.
    let signupMessageSource: MessageEventSource | null = null;
    let settled = false;
    let codeTimeout: number | null = null;
    const timeout = window.setTimeout(() => finish(new Error('La connexion Meta a expiré. Relancez le parcours.')), 10 * 60 * 1000);

    const cleanup = () => {
      window.clearTimeout(timeout);
      if (codeTimeout !== null) window.clearTimeout(codeTimeout);
      window.removeEventListener('message', onMessage);
      signal.removeEventListener('abort', onAbort);
    };
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else if (code && assets) resolve({ code, assets });
      else reject(new Error('Meta n’a pas renvoyé toutes les informations de connexion.'));
    };
    const onAbort = () => finish(new Error('Connexion Meta interrompue.'));
    const tryComplete = () => {
      if (code && assets) finish();
    };
    const onMessage = (event: MessageEvent) => {
      let host = '';
      try {
        const origin = new URL(event.origin);
        if (origin.protocol !== 'https:') return;
        host = origin.hostname;
      } catch { return; }
      // Accept only the known Meta origins; broad *.facebook.com checks can
      // accidentally trust unrelated subdomains.
      if (!['facebook.com', 'www.facebook.com', 'web.facebook.com', 'business.facebook.com'].includes(host)) return;
      // Signup messages must originate from a separate window/frame, not from
      // arbitrary same-page scripts dispatching synthetic message events.
      if (!event.source || event.source === window) return;
      if (signupMessageSource && event.source !== signupMessageSource) return;

      let message: MetaSignupMessage;
      try {
        const parsed = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
        message = parsed as MetaSignupMessage;
      } catch {
        return;
      }
      if (message.type !== 'WA_EMBEDDED_SIGNUP' || typeof message.event !== 'string') return;
      if (message.data && (typeof message.data !== 'object' || Array.isArray(message.data))) return;
      // Pin the sender only after a recognized event; unknown messages must not
      // lock this signup session to an arbitrary source.
      if (!['CANCEL', 'ERROR', 'FINISH', 'FINISH_ONLY_WABA', 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', 'FINISH_GRANT_ONLY_API_ACCESS'].includes(message.event)) return;
      if (!signupMessageSource) signupMessageSource = event.source;

      if (message.event === 'CANCEL') {
        finish(new Error(`Connexion Meta annulée${message.data?.current_step ? ` à l’étape ${message.data.current_step}` : ''}.`));
        return;
      }
      if (message.event === 'ERROR') {
        finish(new Error(message.data?.error_message || 'Meta a signalé une erreur pendant la connexion.'));
        return;
      }
      if (!['FINISH', 'FINISH_ONLY_WABA', 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', 'FINISH_GRANT_ONLY_API_ACCESS'].includes(message.event || '')) return;

      const wabaId = message.data?.waba_id || message.data?.waba_ids?.[0];
      const phoneNumberId = message.data?.phone_number_id || null;
      if (!wabaId || !/^\d{5,32}$/.test(wabaId) || (phoneNumberId && !/^\d{5,32}$/.test(phoneNumberId))) {
        finish(new Error('Meta a terminé le parcours sans renvoyer un identifiant WhatsApp valide.'));
        return;
      }
      assets = { wabaId, phoneNumberId };
      tryComplete();
    };

    window.addEventListener('message', onMessage);
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) {
      onAbort();
      return;
    }
    try {
      facebook.login((response) => {
        if (response.error) {
          finish(new Error(friendlyError(response.error, 'Meta a refusé la connexion.')));
          return;
        }
        const receivedCode = response.authResponse?.code;
        if (!receivedCode) {
          finish(new Error('Connexion annulée ou code Meta non reçu.'));
          return;
        }
        code = receivedCode;
        codeTimeout = window.setTimeout(() => finish(new Error('Les informations du compte Meta ne sont pas arrivées à temps. Relancez le parcours.')), 20000);
        tryComplete();
      }, {
        config_id: embeddedConfigId,
        response_type: 'code',
        override_default_response_type: true,
        extras: { setup: {}, featureType: 'whatsapp_business_app_onboarding' },
      });
    } catch {
      finish(new Error('Impossible d’ouvrir la fenêtre Meta. Vérifiez les domaines autorisés de l’application.'));
    }
  });
}

export default function WhatsAppConnect() {
  const { user } = useAuth();
  const location = useLocation();
  const isAdminPath = location.pathname.startsWith('/admin/whatsapp');
  const inboxPath = isAdminPath ? '/admin/whatsapp/inbox' : '/dashboard/whatsapp/inbox';
  const [establishments, setEstablishments] = useState<Establishment[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const mountedRef = useRef(false);
  const signupAbortRef = useRef<AbortController | null>(null);
  // Synchronous lock prevents rapid clicks from opening parallel Meta signup flows
  // before React has committed the busy state update.
  const signupInProgressRef = useRef(false);
  const [connection, setConnection] = useState<ConnectionStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusFailed, setStatusFailed] = useState(false);
  const [statusRefresh, setStatusRefresh] = useState(0);

  useEffect(() => {
    if (!selectedId) {
      setConnection(null);
      setStatusFailed(false);
      return;
    }
    let active = true;
    async function loadStatus() {
      setStatusLoading(true);
      setStatusFailed(false);
      try {
        const { data, error } = await supabase.rpc('get_whatsapp_connection_status', { p_establishment_id: selectedId });
        if (!active) return;
        if (error) throw error;
        const rows = (data ?? []) as ConnectionStatus[];
        setConnection(rows[0] ?? null);
      } catch {
        if (active) {
          setConnection(null);
          setStatusFailed(true);
        }
      } finally {
        if (active) setStatusLoading(false);
      }
    }
    void loadStatus();
    return () => { active = false; };
  }, [selectedId, statusRefresh]);

  const isConnected = !statusLoading && !statusFailed && (connection?.status === 'active' || connection?.status === 'connected');

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      signupAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    let active = true;
    async function loadEstablishments() {
      setLoading(true);
      setMessage('');
      try {
        const { data, error } = await supabase.rpc('get_my_establishments');
        if (!active) return;
        if (error) throw error;
        const rows = (data ?? []) as Establishment[];
        setEstablishments(rows);
        setSelectedId((current) => rows.some((row) => row.id === current) ? current : selectedEstablishmentId(user?.id, rows));
      } catch {
        if (active) {
          setMessage('Impossible de charger les établissements accessibles à ce compte.');
          setEstablishments([]);
          setSelectedId('');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadEstablishments();
    return () => { active = false; };
  }, [user?.id]);

  async function startSignup() {
    if (signupInProgressRef.current) return;
    setMessage('');
    const establishmentId = selectedId;
    if (!establishmentId) {
      setMessage('Sélectionnez un établissement.');
      return;
    }
    if (!appId || !configId || !/^v[0-9]{2,3}\.[0-9]+$/.test(graphVersion)) {
      setMessage('Configuration Meta manquante. Configurez les variables Meta requises.');
      return;
    }
    // Acquire the lock only after all synchronous validation passes, so an
    // early return cannot leave the signup flow permanently locked.
    signupInProgressRef.current = true;

    setBusy(true);
    const controller = new AbortController();
    signupAbortRef.current = controller;
    try {
      // Create an authenticated server-side nonce before opening Meta. Keep it
      // only in this in-memory signup attempt; it is never persisted in storage.
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const token = sessionData.session?.access_token;
      if (!token) throw new Error('Session KELYANI expirée. Reconnectez-vous.');
      const stateResult = await supabase.functions.invoke('whatsapp-oauth-state', {
        body: { establishmentId },
        headers: { Authorization: `Bearer ${token}` },
      });
      const state = typeof stateResult.data?.state === 'string' ? stateResult.data.state : '';
      if (stateResult.error || !/^[a-f0-9]{64}$/.test(state)) {
        throw new Error(stateResult.data?.error || 'Impossible de sécuriser la tentative OAuth.');
      }

      const facebook = await loadFacebookSdk();
      if (!mountedRef.current) return;
      if (initializedAppId !== appId) {
        facebook.init({ appId, autoLogAppEvents: true, xfbml: false, version: graphVersion });
        initializedAppId = appId;
      }

      const { code, assets } = await startEmbeddedSignup(facebook, configId, controller.signal);
      if (!mountedRef.current) return;
      const result = await supabase.functions.invoke('whatsapp-oauth-exchange', {
        body: {
          code,
          state,
          establishmentId,
          wabaId: assets.wabaId,
          phoneNumberId: assets.phoneNumberId,
        },
        headers: { Authorization: `Bearer ${token}` },
      });
      if (result.error || !result.data?.success) {
        const failureCode = typeof result.data?.error === 'string' ? result.data.error : '';
        const safeMessages: Record<string, string> = {
          meta_code_exchange_unavailable: 'Meta est temporairement inaccessible. Relancez une nouvelle connexion.',
          meta_code_exchange_failed: 'Le code Meta est invalide ou expiré. Relancez le parcours de connexion.',
          meta_waba_verification_unavailable: 'La vérification du compte WhatsApp a échoué temporairement. Relancez la connexion.',
          meta_waba_verification_failed: 'Le compte WhatsApp n’a pas pu être vérifié avec les autorisations reçues.',
          meta_webhook_subscription_unavailable: 'Meta est temporairement inaccessible pendant l’activation des notifications WhatsApp. Relancez la connexion.',
          meta_webhook_subscription_failed: 'Le compte Meta est accessible, mais l’abonnement aux notifications WhatsApp a échoué. Vérifiez les permissions et la configuration Webhooks de l’application Meta.',
          meta_phone_numbers_verification_unavailable: 'La vérification du numéro a échoué temporairement. Relancez la connexion.',
          meta_phone_numbers_verification_failed: 'Meta n’a pas permis de vérifier la liste des numéros de ce compte.',
          meta_phone_numbers_verification_incomplete: 'La liste des numéros Meta est trop longue pour être vérifiée en une seule tentative. Relancez la connexion.',
          phone_number_not_attached_to_waba: 'Le numéro choisi n’est pas rattaché au compte WhatsApp Business sélectionné.',
          coexistence_multiple_phone_numbers_require_selection: 'Plusieurs numéros sont associés à ce compte WhatsApp. La sélection explicite du numéro est nécessaire avant de terminer la connexion.',
          coexistence_phone_number_not_found: 'Aucun numéro WhatsApp n’a été trouvé sur ce compte. Terminez l’ajout du numéro dans Meta puis relancez la connexion.',
          meta_phone_registration_unavailable: 'Meta est temporairement inaccessible pendant l’activation du numéro. Relancez la connexion.',
          meta_phone_registration_failed: 'Le numéro est vérifié, mais Meta a refusé son activation sur WhatsApp. Contactez le support.',
          secure_token_storage_failed: 'La connexion Meta est vérifiée, mais le stockage sécurisé a échoué. Contactez le support avant de recommencer.',
          connection_save_failed: 'La connexion Meta est vérifiée, mais son enregistrement a échoué. Contactez le support avant de recommencer.',
          oauth_state_invalid_expired_or_used: 'Cette tentative de connexion a expiré ou a déjà été utilisée. Relancez le parcours Meta.',
        };
        throw new Error(safeMessages[failureCode] || 'La connexion WhatsApp n’a pas été enregistrée. Relancez le parcours si nécessaire.');
      }
      if (mountedRef.current) {
        setMessage(result.data.message || 'Compte WhatsApp enregistré en attente de finalisation.');
        setStatusRefresh((value) => value + 1);
      }
    } catch (error) {
      if (mountedRef.current) setMessage(friendlyError(error, 'Connexion WhatsApp impossible.'));
    } finally {
      if (signupAbortRef.current === controller) signupAbortRef.current = null;
      signupInProgressRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl p-0 text-[#2B1A12] md:p-8">
      <section className="rounded-2xl border border-[#D8C7AE] bg-[#FBF7F0] p-4 md:p-8">
        <div className="ky-fluid-hero ky-fluid-page-hero">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-[#8A5226]">KELYANI WhatAI</p>
          <h1 className="text-xl font-semibold md:text-2xl">Connecter WhatsApp Business</h1>
        </div>
        <p className="mt-1 text-xs text-[#2B1A12]/75 md:mt-2 md:text-sm">
          Chaque établissement connecte son propre compte WhatsApp Business via Meta. Votre numéro personnel n’est pas utilisé.
        </p>
        {loading ? (
          <p className="mt-6 text-[#2B1A12]/75">Chargement des établissements…</p>
        ) : establishments.length === 0 ? (
          <p className="mt-6 text-[#2B1A12]/75">Aucun établissement accessible sur ce compte.</p>
        ) : (
          <>
            <label className="mt-6 block text-sm font-medium" htmlFor="establishment">Établissement</label>
            <select
              id="establishment"
              className="mt-2 w-full rounded-xl border border-[#D8C7AE] bg-[#EFE4D2] p-3"
              value={selectedId}
              disabled={busy}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {establishments.map((establishment) => (
                <option key={establishment.id} value={establishment.id}>
                  {establishment.name || establishment.id}
                </option>
              ))}
            </select>
            <ConnectionStatusCard connection={connection} loading={statusLoading} failed={statusFailed} />
            <div className="mt-5 flex flex-wrap gap-3">
              {isConnected && (
                <a href={inboxPath} className="rounded-full bg-[#4A2C1D] px-5 py-3 font-semibold text-[#FBF7F0]">
                  Ouvrir la boîte WhatsApp →
                </a>
              )}
              <button
                type="button"
                onClick={() => void startSignup()}
                disabled={busy || !selectedId}
                className={isConnected
                  ? 'rounded-full border border-[#D8C7AE] bg-[#FBF7F0] px-5 py-3 text-[#2B1A12] hover:border-[#8A5226] disabled:opacity-50'
                  : 'rounded-full bg-[#4A2C1D] px-5 py-3 font-semibold text-[#FBF7F0] disabled:opacity-50'}
              >
                {busy ? 'Connexion en cours…' : isConnected ? 'Reconnecter / changer de numéro' : 'Connecter mon WhatsApp via Meta'}
              </button>
              {!isConnected && (
                <a href={inboxPath} className="inline-flex items-center rounded-full border border-[#D8C7AE] px-4 py-3 text-sm text-[#2B1A12] hover:border-[#8A5226]">
                  Ouvrir la boîte WhatsApp →
                </a>
              )}
            </div>
          </>
        )}
        {message && <p role="status" className="mt-4 rounded-lg border border-[#D8C7AE] p-3 text-sm">{message}</p>}
        <p className="mt-6 text-xs text-[#7A6556]">
          Le compte et ses identifiants sont enregistrés côté serveur. L’activation de l’envoi de messages nécessite encore la configuration Meta et les étapes d’onboarding requises.
        </p>
      </section>
    </main>
  );
}

