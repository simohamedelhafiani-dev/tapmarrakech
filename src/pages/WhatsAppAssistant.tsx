import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { extractDocumentText } from '@/lib/documentText';
import WhatsAppOrders from '@/components/whatsapp/WhatsAppOrders';

type Establishment = { id: string; name?: string };
type Mode = 'draft' | 'auto';
type Modules = { booking_enabled: boolean; orders_enabled: boolean; order_pickup: boolean; order_delivery: boolean; delivery_fee: number };
const DEFAULT_MODULES: Modules = { booking_enabled: true, orders_enabled: false, order_pickup: true, order_delivery: false, delivery_fee: 0 };
type AssistantState = {
  settings: { enabled: boolean; mode: Mode; custom_notes: string } & Modules;
  knowledge: string;
  hasHours: boolean;
  menuItemCount: number;
  providerReady: boolean;
  whatsappConnected: boolean;
  displayPhoneNumber: string | null;
  documents: AiDocument[];
};
type AiDocument = { id: string; fileName: string; fileType: 'pdf' | 'txt'; chars: number; preview: string; createdAt: string };
const MAX_DOCUMENTS = 5;
type Preview = { question: string; reply: string; handoff: boolean; booking: string | null };

async function errorCode(data: unknown, error: unknown): Promise<string | undefined> {
  if (data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string') return (data as { error: string }).error;
  const context = (error as { context?: Response } | null)?.context;
  if (!context || typeof context.clone !== 'function') return undefined;
  try {
    const payload = await context.clone().json();
    return typeof payload?.error === 'string' ? payload.error : undefined;
  } catch { return undefined; }
}

const messages: Record<string, string> = {
  ai_provider_not_configured: 'La configuration IA globale (Admin → Configuration IA) est désactivée ou incomplète.',
  ai_provider_error: 'Le service IA n’a pas répondu. Réessaie dans un instant.',
  establishment_access_denied: 'Tu n’as pas accès aux réglages WhatsApp de cet établissement.',
  document_limit_reached: `Maximum ${MAX_DOCUMENTS} documents : supprime-en un avant d’en ajouter un autre.`,
  document_empty: 'Ce document ne contient pas de texte lisible.',
  payload_too_large: 'Document trop long. Découpe-le en plusieurs fichiers.',
};

export default function WhatsAppAssistant() {
  const location = useLocation();
  const base = location.pathname.startsWith('/admin/whatsapp') ? '/admin/whatsapp' : '/dashboard/whatsapp';
  const inboxPath = `${base}/inbox`;
  const [establishments, setEstablishments] = useState<Establishment[]>([]);
  const [establishmentId, setEstablishmentId] = useState('');
  const [state, setState] = useState<AssistantState | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<Mode>('draft');
  const [notes, setNotes] = useState('');
  const [modules, setModules] = useState<Modules>(DEFAULT_MODULES);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [question, setQuestion] = useState('');
  const [testing, setTesting] = useState(false);
  const [previews, setPreviews] = useState<Preview[]>([]);
  const [confirmAuto, setConfirmAuto] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [docNotice, setDocNotice] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error } = await supabase.rpc('get_my_establishments');
      if (!alive) return;
      if (error) { setNotice('Impossible de charger les établissements.'); setLoading(false); return; }
      const rows = (data ?? []) as Establishment[];
      setEstablishments(rows);
      setEstablishmentId(rows[0]?.id ?? '');
      if (!rows.length) setLoading(false);
    })();
    return () => { alive = false; };
  }, []);

  const load = async (id: string) => {
    if (!id) return;
    setLoading(true); setNotice(''); setPreviews([]);
    const { data, error } = await supabase.functions.invoke('whatsapp-ai-assistant', { body: { action: 'get', establishmentId: id } });
    if (error || !data?.settings) {
      const code = await errorCode(data, error);
      setNotice(messages[code ?? ''] ?? 'Assistant IA indisponible pour le moment.');
      setLoading(false);
      return;
    }
    const next = data as AssistantState;
    setState(next);
    setEnabled(next.settings.enabled);
    setMode(next.settings.mode);
    setNotes(next.settings.custom_notes);
    setModules({
      booking_enabled: next.settings.booking_enabled ?? true,
      orders_enabled: next.settings.orders_enabled ?? false,
      order_pickup: next.settings.order_pickup ?? true,
      order_delivery: next.settings.order_delivery ?? false,
      delivery_fee: Number(next.settings.delivery_fee ?? 0),
    });
    setLoading(false);
  };

  useEffect(() => { void load(establishmentId); }, [establishmentId]);

  const moduleBody = () => ({
    bookingEnabled: modules.booking_enabled, ordersEnabled: modules.orders_enabled,
    orderPickup: modules.order_pickup, orderDelivery: modules.order_delivery, deliveryFee: modules.delivery_fee,
  });

  async function save() {
    if (saving) return;
    if (modules.orders_enabled && !modules.order_pickup && !modules.order_delivery) {
      setNotice('Pour les commandes, choisissez « À emporter », « Livraison » ou les deux.');
      return;
    }
    setSaving(true); setNotice('');
    const { data, error } = await supabase.functions.invoke('whatsapp-ai-assistant', {
      body: { action: 'save', establishmentId, enabled, mode, customNotes: notes, ...moduleBody() },
    });
    setSaving(false);
    if (error || !data?.success) {
      const code = await errorCode(data, error);
      setNotice(messages[code ?? ''] ?? 'Enregistrement impossible. Réessaie.');
      return;
    }
    setState((s) => (s ? { ...s, settings: { enabled, mode, custom_notes: notes, ...modules } } : s));
    window.dispatchEvent(new Event('kelyani:orders-changed'));
    setNotice(enabled ? (mode === 'auto' ? 'Enregistré. L’IA répond maintenant seule aux clients.' : 'Enregistré. L’IA prépare des brouillons dans l’Inbox.') : 'Enregistré. L’assistant est désactivé.');
  }

  async function test() {
    const q = question.trim();
    if (!q || testing) return;
    setTesting(true); setNotice('');
    const { data, error } = await supabase.functions.invoke('whatsapp-ai-assistant', {
      body: { action: 'preview', establishmentId, message: q, customNotes: notes, ...moduleBody() },
    });
    setTesting(false);
    if (error || typeof data?.reply !== 'string') {
      const code = await errorCode(data, error);
      setNotice(messages[code ?? ''] ?? 'Test impossible pour le moment.');
      return;
    }
    setPreviews((p) => [...p, { question: q, reply: data.reply, handoff: data.handoff === true, booking: typeof data.booking === 'string' ? data.booking : null }].slice(-6));
    setQuestion('');
  }

  async function addDocument(file: File | undefined) {
    if (!file || uploading) return;
    setUploading(true); setDocNotice('');
    try {
      const doc = await extractDocumentText(file);
      const { data, error } = await supabase.functions.invoke('whatsapp-ai-assistant', {
        body: { action: 'add_document', establishmentId, ...doc },
      });
      if (error || !data?.success) {
        const code = await errorCode(data, error);
        setDocNotice(messages[code ?? ''] ?? 'Ajout du document impossible. Réessaie.');
        return;
      }
      setState((s) => (s ? { ...s, documents: data.documents as AiDocument[] } : s));
      setDocNotice(doc.truncated ? `« ${doc.fileName} » ajouté, mais seul le début (40 000 caractères) sera lu par l’IA.` : `« ${doc.fileName} » ajouté. L’IA s’en sert dès maintenant.`);
    } catch (e) {
      setDocNotice(e instanceof Error ? e.message : 'Lecture du fichier impossible.');
    } finally {
      setUploading(false);
    }
  }

  async function deleteDocument(doc: AiDocument) {
    if (!window.confirm(`Retirer « ${doc.fileName} » ? L’IA ne s’en servira plus.`)) return;
    setDocNotice('');
    const { data, error } = await supabase.functions.invoke('whatsapp-ai-assistant', {
      body: { action: 'delete_document', establishmentId, documentId: doc.id },
    });
    if (error || !data?.success) { setDocNotice('Suppression impossible. Réessaie.'); return; }
    setState((s) => (s ? { ...s, documents: data.documents as AiDocument[] } : s));
    setDocNotice(`« ${doc.fileName} » retiré.`);
  }

  const dirty = state && (state.settings.enabled !== enabled || state.settings.mode !== mode || state.settings.custom_notes !== notes
    || (Object.keys(DEFAULT_MODULES) as (keyof Modules)[]).some((k) => (state.settings[k] ?? DEFAULT_MODULES[k]) !== modules[k]));
  const card = 'mb-4 rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] p-5';

  return (
    <main className="mx-auto w-full max-w-3xl p-4 text-[#2B1A12] md:p-8">
      <header className="ky-fluid-hero ky-fluid-page-hero mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#8A5226]">KELYANI WhatAI</p>
          <h1 className="mt-1 text-2xl font-semibold">Assistant IA WhatsApp</h1>
          <p className="mt-1 text-sm text-[#2B1A12]/70">L’IA répond aux clients à partir de la fiche de votre établissement.</p>
        </div>
        <Link to={inboxPath} className="rounded-xl border border-[#D8C7AE] px-4 py-2 text-sm text-[#2B1A12]/85 hover:text-[#2B1A12]">Boîte WhatsApp</Link>
      </header>

      {establishments.length > 1 && (
        <label className="mb-4 block max-w-md text-xs text-[#2B1A12]/80">Établissement
          <select value={establishmentId} onChange={(e) => setEstablishmentId(e.target.value)} className="mt-2 w-full rounded-xl border border-[#D8C7AE] bg-[#FBF7F0] p-3 text-sm text-[#2B1A12]">
            {establishments.map((x) => <option key={x.id} value={x.id}>{x.name || x.id}</option>)}
          </select>
        </label>
      )}
      {notice && <p role="status" className="mb-4 rounded-xl border border-[#D8C7AE] p-3 text-sm text-[#2B1A12]/85">{notice}</p>}

      {loading || !state ? <p className="text-sm text-[#2B1A12]/65">{loading ? 'Chargement…' : ''}</p> : <>
        {!state.whatsappConnected && <p className="mb-4 rounded-xl bg-[#F6E7CF] p-3 text-sm">WhatsApp n’est pas encore connecté pour cet établissement. Vous pouvez préparer l’assistant, il fonctionnera dès la connexion.</p>}
        {!state.providerReady && <p className="mb-4 rounded-xl bg-[#F6E7CF] p-3 text-sm">{messages.ai_provider_not_configured}</p>}

        {state.settings.orders_enabled && (base === '/admin/whatsapp'
          ? <WhatsAppOrders key={establishmentId} establishmentId={establishmentId} />
          : <Link to="/dashboard/commandes" className="mb-4 block rounded-2xl border border-[#8A5226] bg-[#F4EBDD] p-4 text-sm font-semibold">Voir les commandes →</Link>)}

        <section className={card}>
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-semibold">Réponses par l’IA</h2>
              <p className="mt-1 text-sm text-[#2B1A12]/70">Activez pour que l’IA traite les nouveaux messages des clients.</p>
            </div>
            <button type="button" role="switch" aria-checked={enabled} aria-label="Activer l’assistant IA" onClick={() => setEnabled(!enabled)}
              className={`relative h-7 w-12 shrink-0 rounded-full transition ${enabled ? 'bg-[#8A5226]' : 'bg-[#D8C7AE]'}`}>
              <span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform ${enabled ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>
        </section>

        <section className={card}>
          <h2 className="font-semibold">Ce que fait l’assistant</h2>
          <p className="mt-1 mb-3 text-sm text-[#2B1A12]/70">Activez un ou plusieurs modules, puis enregistrez.</p>
          <div className="space-y-2">
            <label className="flex items-start gap-3 rounded-xl border-2 border-[#E6D9C4] p-3">
              <input type="checkbox" checked disabled className="mt-1 h-4 w-4 accent-[#8A5226]" />
              <span><strong className="block text-sm">Infos</strong><span className="text-xs text-[#2B1A12]/70">Horaires, adresse, menu, prix, promotions. Toujours actif.</span></span>
            </label>
            {([
              ['booking_enabled', 'Réservations', 'Rendez-vous et tables, avec l’agenda (l’agenda et la réservation par l’IA doivent aussi y être activés).'],
              ['orders_enabled', 'Commandes', 'L’IA prend la commande à partir des articles du menu qui ont un prix.'],
            ] as const).map(([key, title, text]) => (
              <label key={key} className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 ${modules[key] ? 'border-[#8A5226] bg-[#F4EBDD]' : 'border-[#E6D9C4]'}`}>
                <input type="checkbox" checked={modules[key]} onChange={(e) => setModules((m) => ({ ...m, [key]: e.target.checked }))} className="mt-1 h-4 w-4 accent-[#8A5226]" />
                <span><strong className="block text-sm">{title}</strong><span className="text-xs text-[#2B1A12]/70">{text}</span></span>
              </label>
            ))}
          </div>
          {modules.orders_enabled && (
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={modules.order_pickup} onChange={(e) => setModules((m) => ({ ...m, order_pickup: e.target.checked }))} className="h-4 w-4 accent-[#8A5226]" />
              Commandes à emporter
            </label>
          )}
        </section>

        {modules.orders_enabled && (
          <section className={card}>
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-semibold">Livraison</h2>
                <p className="mt-1 text-sm text-[#2B1A12]/70">{modules.order_delivery ? 'L’assistant propose la livraison et ajoute les frais au total.' : 'L’assistant ne propose pas la livraison.'}</p>
              </div>
              <button type="button" role="switch" aria-checked={modules.order_delivery} aria-label="Activer la livraison" onClick={() => setModules((m) => ({ ...m, order_delivery: !m.order_delivery }))}
                className={`relative h-7 w-12 shrink-0 rounded-full transition ${modules.order_delivery ? 'bg-[#8A5226]' : 'bg-[#D8C7AE]'}`}>
                <span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform ${modules.order_delivery ? 'translate-x-5' : 'translate-x-0'}`} />
              </button>
            </div>
            {modules.order_delivery && (
              <label className="mt-3 block text-sm">Frais de livraison (MAD)
                <input type="number" inputMode="decimal" min={0} max={10000} step="0.5" value={modules.delivery_fee || ''} placeholder="0 = gratuite"
                  onChange={(e) => setModules((m) => ({ ...m, delivery_fee: Math.min(Math.max(Number(e.target.value) || 0, 0), 10000) }))}
                  className="mt-1 w-40 rounded-xl border border-[#E6D9C4] bg-[#F4EBDD] p-3 text-sm outline-none focus:border-[#8A5226]" />
              </label>
            )}
            <p className="mt-2 text-xs text-[#2B1A12]/60">Paiement à la réception.</p>
          </section>
        )}

        <section className={card}>
          <h2 className="font-semibold">Mode</h2>
          <p className="mt-1 mb-3 text-sm text-[#2B1A12]/70">Vous pouvez changer à tout moment.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {([
              ['draft', 'Brouillon à valider', 'L’IA prépare la réponse dans l’Inbox, vous cliquez « Envoyer ». Recommandé pour démarrer.'],
              ['auto', 'Réponse automatique', 'L’IA répond seule. Si elle n’est pas sûre, elle passe la main à l’équipe.'],
            ] as const).map(([value, title, text]) => (
              <button key={value} type="button" aria-pressed={mode === value}
                onClick={() => (value === 'auto' && mode !== 'auto' ? setConfirmAuto(true) : setMode(value))}
                className={`rounded-xl border-2 p-3 text-left ${mode === value ? 'border-[#8A5226] bg-[#F4EBDD]' : 'border-[#E6D9C4]'}`}>
                <strong className="block text-sm">{title}</strong>
                <span className="text-xs text-[#2B1A12]/70">{text}</span>
              </button>
            ))}
          </div>
          {confirmAuto && (
            <div className="mt-3 rounded-xl border border-[#D8C7AE] bg-[#F6E7CF] p-3 text-sm">
              <p>En mode automatique, l’IA envoie ses réponses aux clients sans validation. Testez-la d’abord ci-dessous.</p>
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => { setMode('auto'); setConfirmAuto(false); }} className="rounded-lg bg-[#8A5226] px-3 py-1.5 text-xs font-semibold text-[#FBF7F0]">Passer en automatique</button>
                <button type="button" onClick={() => setConfirmAuto(false)} className="rounded-lg border border-[#D8C7AE] px-3 py-1.5 text-xs">Annuler</button>
              </div>
            </div>
          )}
        </section>

        <section className={card}>
          <h2 className="font-semibold">Fiche de l’établissement</h2>
          <p className="mt-1 mb-3 text-sm text-[#2B1A12]/70">Générée automatiquement depuis Kelyani (infos, menu, promotions, fidélité). L’IA ne répond qu’avec ces informations. Pour la modifier, mettez à jour votre profil ou votre menu.</p>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[#E6D9C4] bg-[#F4EBDD] p-3 text-xs">{state.knowledge}</pre>
          <p className="mt-2 text-xs text-[#2B1A12]/60">{state.menuItemCount} article(s) du menu inclus.</p>
          {!state.hasHours && <p className="mt-2 rounded-lg bg-[#F6E7CF] p-2 text-xs">Vos horaires d’ouverture ne sont pas dans la fiche : ajoutez-les dans « Infos complémentaires » ci-dessous.</p>}
        </section>

        <section className={card}>
          <h2 className="font-semibold">Infos complémentaires</h2>
          <p className="mt-1 mb-3 text-sm text-[#2B1A12]/70">Horaires, livraison, réservations, parking, allergènes, politique d’annulation… tout ce que la fiche ne contient pas.</p>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={6} maxLength={6000}
            placeholder={'Ex. : Ouvert tous les jours de 12h à 23h. Livraison via Glovo uniquement. Réservation conseillée le week-end pour plus de 6 personnes.'}
            className="w-full rounded-xl border border-[#E6D9C4] bg-[#F4EBDD] p-3 text-sm outline-none focus:border-[#8A5226]" />
          <p className="mt-1 text-right text-[10px] text-[#2B1A12]/50">{notes.length}/6000</p>
        </section>

        <section className={card}>
          <h2 className="font-semibold">Documents de l’établissement</h2>
          <p className="mt-1 mb-3 text-sm text-[#2B1A12]/70">Ajoutez vos tarifs, la liste de vos prestations, vos conditions ou une FAQ en PDF ou en TXT ({MAX_DOCUMENTS} documents maximum). L’IA s’en sert pour répondre et pour prendre les rendez-vous ; les créneaux libres viennent toujours de l’agenda.</p>
          {state.documents.length > 0 && (
            <ul className="mb-3 space-y-2">
              {state.documents.map((d) => (
                <li key={d.id} className="flex items-start justify-between gap-3 rounded-xl border border-[#E6D9C4] bg-[#F4EBDD] p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{d.fileName}</p>
                    <p className="text-[11px] text-[#2B1A12]/60">{d.fileType.toUpperCase()} · {d.chars.toLocaleString('fr-FR')} caractères lus</p>
                    <p className="mt-1 line-clamp-2 text-xs text-[#2B1A12]/70">{d.preview}</p>
                  </div>
                  <button type="button" onClick={() => void deleteDocument(d)} className="shrink-0 rounded-lg border border-[#D8C7AE] px-3 py-1 text-xs">Retirer</button>
                </li>
              ))}
            </ul>
          )}
          {state.documents.length < MAX_DOCUMENTS ? (
            <label className={`inline-flex cursor-pointer items-center rounded-xl bg-[#8A5226] px-4 py-2 text-sm font-semibold text-[#FBF7F0] ${uploading ? 'pointer-events-none opacity-50' : ''}`}>
              {uploading ? 'Lecture du document…' : 'Ajouter un PDF ou un TXT'}
              <input type="file" accept=".pdf,.txt,application/pdf,text/plain" className="sr-only" disabled={uploading}
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void addDocument(f); }} />
            </label>
          ) : <p className="text-xs text-[#2B1A12]/60">Limite de {MAX_DOCUMENTS} documents atteinte.</p>}
          {docNotice && <p role="status" className="mt-2 text-xs text-[#2B1A12]/80">{docNotice}</p>}
        </section>

        <div className="sticky bottom-[calc(6rem+env(safe-area-inset-bottom))] z-10 mb-4 flex items-center justify-end gap-3 rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0]/95 p-3 backdrop-blur">
          {dirty && <span className="text-xs text-[#2B1A12]/60">Modifications non enregistrées</span>}
          <button type="button" onClick={() => void save()} disabled={saving || !dirty} className="rounded-xl bg-[#8A5226] px-5 py-2 text-sm font-semibold text-[#FBF7F0] disabled:opacity-40">{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>

        <section className={card}>
          <h2 className="font-semibold">Tester l’assistant</h2>
          <p className="mt-1 mb-3 text-sm text-[#2B1A12]/70">Aperçu : rien n’est envoyé aux clients. Les infos complémentaires non enregistrées sont prises en compte.</p>
          <div className="space-y-2 rounded-xl bg-[#F4EBDD] p-3">
            {previews.length === 0 && <p className="text-xs text-[#2B1A12]/60">Posez une question comme le ferait un client, par ex. « Vous êtes ouverts ce soir ? »</p>}
            {previews.map((p, i) => (
              <div key={i} className="space-y-2">
                <div className="max-w-[85%] rounded-2xl bg-white p-3 text-sm">{p.question}</div>
                {p.handoff && <p className="text-center text-[11px] font-semibold text-[#8A5226]">Question hors fiche → transmise à l’équipe</p>}
                {p.booking && <p className="text-center text-[11px] font-semibold text-[#2F6B3A]">Rendez-vous qui serait créé dans l’agenda : {p.booking} (test, rien n’est enregistré)</p>}
                <div className="ml-auto max-w-[85%] rounded-2xl bg-[#E6D9C4] p-3 text-sm whitespace-pre-wrap break-words">{p.reply}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <input value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void test(); }} maxLength={1000}
              placeholder="Message d’un client…" className="min-w-0 flex-1 rounded-xl border border-[#E6D9C4] bg-[#F4EBDD] p-3 text-sm outline-none focus:border-[#8A5226]" />
            <button type="button" onClick={() => void test()} disabled={testing || !question.trim()} className="rounded-xl bg-[#8A5226] px-4 py-2 text-sm font-semibold text-[#FBF7F0] disabled:opacity-40">{testing ? '…' : 'Tester'}</button>
          </div>
        </section>

        <section className={card}>
          <h2 className="font-semibold">Garde-fous</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#2B1A12]/75">
            <li>Répond dans la langue du client (français, darija, arabe, anglais…).</li>
            <li>N’invente jamais un prix, un horaire ou une promotion absents de la fiche et des documents.</li>
            <li>Passe la main à l’équipe pour les plaintes, réservations de groupe ou demandes inhabituelles.</li>
            <li>S’arrête 12 h sur une conversation dès qu’un membre de l’équipe répond lui-même.</li>
            <li>Le client peut demander à parler à une personne à tout moment.</li>
          </ul>
        </section>
      </>}
    </main>
  );
}
