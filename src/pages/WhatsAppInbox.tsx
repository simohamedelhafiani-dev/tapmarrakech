import { selectedEstablishmentId } from '@/lib/selectedEstablishment';
import { useAuth } from '@/contexts/AuthContext';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useWhatsAppLive } from '@/hooks/useWhatsAppLive';

type Establishment = { id: string; name?: string };
type Message = { id: string; direction: 'inbound' | 'outbound'; message_type: string; body: string | null; delivery_status: string; raw_metadata?: Record<string, unknown> | null; created_at: string };
type Conversation = { id: string; customer_phone: string; customer_name: string | null; status: string; last_message_at: string; last_message?: Message | null; has_ai_draft?: boolean };
type AiDraft = { id: string; body: string; needs_handoff: boolean; handoff_reason: string | null; created_at: string };
async function getFunctionErrorCode(data: unknown, error: unknown): Promise<string | undefined> {
  if (data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string') {
    return (data as { error: string }).error;
  }
  if (!error || typeof error !== 'object') return undefined;
  const context = (error as { context?: unknown }).context;
  if (!context || typeof context !== 'object' || typeof (context as Response).clone !== 'function') return undefined;
  try {
    const payload: unknown = await (context as Response).clone().json();
    if (payload && typeof payload === 'object' && typeof (payload as { error?: unknown }).error === 'string') {
      return (payload as { error: string }).error;
    }
  } catch {
    // Some Functions errors have no JSON response body; keep the idempotency key.
  }
  return undefined;
}
const dateLabel = (value: string) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));

export default function WhatsAppInbox() {
  const { user } = useAuth();
  const location = useLocation();
  const isAdminPath = location.pathname.startsWith('/admin/whatsapp');
  const connectPath = isAdminPath ? '/admin/whatsapp/connect' : '/dashboard/whatsapp';
  const assistantPath = isAdminPath ? '/admin/whatsapp/assistant' : '/dashboard/whatsapp/assistant';
  const [establishments, setEstablishments] = useState<Establishment[]>([]);
  const [establishmentId, setEstablishmentId] = useState('');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [aiDraft, setAiDraft] = useState<AiDraft | null>(null);
  // Set when the text box was filled from the AI draft, so the send validates it.
  const [draftSourceId, setDraftSourceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState('');
  const conversationLoadSequence = useRef(0);
  // Reuse the same idempotency key when the same send has an ambiguous outcome.
  // A fresh UUID on every click would let a second click duplicate a Meta-accepted
  // message whose first HTTP response was lost.
  const pendingSendRef = useRef<{ fingerprint: string; requestId: string } | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error } = await supabase.rpc('get_my_establishments');
      if (!alive) return;
      if (error) { setNotice('Impossible de charger les établissements.'); setLoading(false); return; }
      const rows = (data ?? []) as Establishment[];
      setEstablishments(rows);
      setEstablishmentId(selectedEstablishmentId(user?.id, rows));
      setLoading(false);
    })();
    return () => { alive = false; };
  }, []);

  const loadInbox = async (id: string) => {
    // Invalidate pending conversation-detail responses whenever the inbox is reloaded.
    conversationLoadSequence.current += 1;
    // Clear the previous detail view immediately so stale messages are not shown on refresh/errors.
    setSelected(null); setMessages([]); setDetailLoading(false); setAiDraft(null); setDraftSourceId(null);
    if (!id) { setConversations([]); return; }
    setLoading(true); setNotice('');
    const { data, error } = await supabase.functions.invoke('whatsapp-inbox', { body: { establishmentId: id, limit: 50 } });
    if (error || !data) { setNotice('Boîte WhatsApp indisponible. La fonction serveur doit être déployée.'); setLoading(false); return; }
    setConversations((data.conversations ?? []) as Conversation[]);
    setSelected(null); setMessages([]); setLoading(false);
  };

  useEffect(() => { void loadInbox(establishmentId); }, [establishmentId]);

  // Live updates: reload the list, and the open conversation when it is the one
  // concerned, without clearing what the user is typing.
  const selectedRef = useRef<Conversation | null>(null);
  selectedRef.current = selected;
  const establishmentRef = useRef(establishmentId);
  establishmentRef.current = establishmentId;
  const refreshLive = async (conversationId?: string) => {
    const id = establishmentRef.current;
    if (!id) return;
    const { data } = await supabase.functions.invoke('whatsapp-inbox', { body: { establishmentId: id, limit: 50 } });
    if (id !== establishmentRef.current || !data?.conversations) return;
    const list = data.conversations as Conversation[];
    setConversations(list);
    const open = selectedRef.current;
    if (!open || (conversationId && conversationId !== open.id)) return;
    const requestSequence = conversationLoadSequence.current;
    const detail = await supabase.functions.invoke('whatsapp-inbox', { body: { establishmentId: id, conversationId: open.id } });
    if (requestSequence !== conversationLoadSequence.current || selectedRef.current?.id !== open.id || !detail.data) return;
    setMessages((detail.data.messages ?? []) as Message[]);
    setAiDraft((detail.data.aiDraft ?? null) as AiDraft | null);
    setSelected(list.find((c) => c.id === open.id) ?? open);
  };
  useWhatsAppLive(establishmentId ? [establishmentId] : [], (event) => { void refreshLive(event.conversation_id); });
  // Safety net if the live connection drops: refresh every 30 s while the page is visible.
  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refreshLive(); }, 30_000);
    const onVisible = () => { if (document.visibilityState === 'visible') void refreshLive(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  async function openConversation(conversation: Conversation) {
    const requestSequence = ++conversationLoadSequence.current;
    setSelected(conversation); setMessages([]); setDetailLoading(true); setNotice(''); setAiDraft(null); setDraftSourceId(null);
    const { data, error } = await supabase.functions.invoke('whatsapp-inbox', { body: { establishmentId, conversationId: conversation.id } });
    // Rapid conversation switches can complete out of order. Ignore stale responses.
    if (requestSequence !== conversationLoadSequence.current) return;
    if (error || !data) setNotice('Impossible de charger cette conversation.');
    else { setMessages((data.messages ?? []) as Message[]); setAiDraft((data.aiDraft ?? null) as AiDraft | null); }
    setDetailLoading(false);
  }

  async function sendMessage() {
    if (!selected || !draft.trim() || sending) return;
    // A queued outbound message has an ambiguous or not-yet-confirmed outcome.
    // Do not allow a different request ID to bypass idempotency while that
    // message is unresolved; otherwise editing the draft could duplicate it.
    if (messages.some((message) => message.direction === 'outbound' && message.delivery_status === 'queued')) {
      setNotice('Un message précédent est toujours en attente de confirmation. Ne crée pas un nouvel envoi avant sa résolution.');
      return;
    }
    setSending(true); setNotice('');
    const recipient = selected.customer_phone.startsWith('+') ? selected.customer_phone : `+${selected.customer_phone}`;
    const messageText = draft.trim();
    const aiDraftId = draftSourceId ?? undefined;
    const fingerprint = JSON.stringify([establishmentId, recipient, messageText, aiDraftId ?? '']);
    if (!pendingSendRef.current || pendingSendRef.current.fingerprint !== fingerprint) {
      pendingSendRef.current = { fingerprint, requestId: crypto.randomUUID() };
    }
    const requestId = pendingSendRef.current.requestId;
    const { data, error } = await supabase.functions.invoke('whatsapp-send-message', {
      body: { establishmentId, to: recipient, text: messageText, requestId, aiDraftId },
    });
    // A 202 queued response is not a send failure: Meta may have accepted the
    // message while the network outcome is unknown. Refresh to show the persisted
    // outbound record and avoid prompting the user to send a duplicate.
    const pending = Boolean(data?.pending) || data?.status === 'queued';
    const functionErrorCode = await getFunctionErrorCode(data, error);
    if (error || (!data?.success && !pending)) {
      // Supabase FunctionsHttpError places non-2xx JSON in error.context, not
      // in data. Read that response before deciding whether a retry is safe.
      // Keep the key for transport/unknown failures; reset it only for a
      // definitive provider/token rejection or a previously failed reservation.
      if (functionErrorCode === 'meta_send_rejected' || functionErrorCode === 'whatsapp_token_unavailable' || functionErrorCode === 'previous_attempt_failed') {
        pendingSendRef.current = null;
      }
      setNotice(functionErrorCode === 'whatsapp_not_connected' ? 'WhatsApp n’est pas connecté pour cet établissement.' : 'Envoi impossible ou résultat incertain. Réessaie avec le même message pour éviter un doublon.');
      setSending(false);
      return;
    }
    if (!pending) {
      pendingSendRef.current = null;
      setDraft('');
      setDraftSourceId(null);
    }
    // Refresh the list first: loadInbox clears the selected conversation.
    // Reopen it afterwards so the inbox remains focused on the conversation just answered.
    const sentConversation = selected;
    await loadInbox(establishmentId);
    await openConversation(sentConversation);
    if (pending) setNotice('Message enregistré en attente de confirmation Meta. Ne le renvoie pas pour éviter un doublon.');
    setSending(false);
  }

  function applyAiDraft() {
    if (!aiDraft) return;
    setDraft(aiDraft.body);
    setDraftSourceId(aiDraft.id);
  }

  async function discardAiDraft() {
    if (!aiDraft) return;
    const id = aiDraft.id;
    setAiDraft(null);
    if (draftSourceId === id) setDraftSourceId(null);
    const { error } = await supabase.functions.invoke('whatsapp-ai-assistant', { body: { action: 'discard', establishmentId, draftId: id } });
    if (error) setNotice('Impossible d’ignorer le brouillon IA.');
    setConversations((list) => list.map((c) => (c.id === selected?.id ? { ...c, has_ai_draft: false } : c)));
  }

  const selectedLabel = useMemo(() => selected?.customer_name || selected?.customer_phone || 'Conversation', [selected]);
  return (
    <main className="mx-auto w-full max-w-7xl p-4 text-[#2B1A12] md:p-8">
      <header className="ky-fluid-hero ky-fluid-page-hero mb-6 flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-widest text-[#8A5226]">KELYANI WhatAI</p><h1 className="mt-1 text-2xl font-semibold">Boîte WhatsApp</h1><p className="mt-1 text-sm text-[#2B1A12]/70">Conversations entrantes, réponses manuelles et brouillons de l’assistant IA.</p></div>
        <div className="flex flex-wrap gap-2"><Link to={assistantPath.replace(/assistant$/, 'campagnes')} className="rounded-xl border border-[#D8C7AE] px-4 py-2 text-sm font-semibold text-[#2B1A12]">Campagnes</Link><Link to={assistantPath.replace(/assistant$/, 'clients')} className="rounded-xl border border-[#D8C7AE] px-4 py-2 text-sm text-[#2B1A12]/85 hover:text-[#2B1A12]">Mes clients (Excel)</Link><Link to={assistantPath} className="rounded-xl bg-[#8A5226] px-4 py-2 text-sm font-semibold text-[#FBF7F0]">Assistant IA</Link><Link to={connectPath} className="rounded-xl border border-[#D8C7AE] px-4 py-2 text-sm text-[#2B1A12]/85 hover:text-[#2B1A12]">Connexion WhatsApp</Link></div>
      </header>
      {establishments.length > 1 && <label className="mb-4 block max-w-md text-xs text-[#2B1A12]/80">Établissement<select value={establishmentId} onChange={e=>setEstablishmentId(e.target.value)} className="mt-2 w-full rounded-xl border border-[#D8C7AE] bg-[#FBF7F0] p-3 text-sm text-[#2B1A12]">{establishments.map(x=><option key={x.id} value={x.id}>{x.name||x.id}</option>)}</select></label>}
      {notice && <p role="status" className="mb-4 rounded-xl border border-[#D8C7AE] p-3 text-sm text-[#2B1A12]/85">{notice}</p>}
      <div className="grid min-h-[560px] grid-cols-[minmax(0,1fr)] overflow-hidden rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] md:grid-cols-[340px_minmax(0,1fr)]">
        <section className={`min-w-0 border-b border-[#E6D9C4] md:block md:border-b-0 md:border-r ${selected ? 'hidden' : 'block'}`}>
          <div className="border-b border-[#E6D9C4] p-4"><h2 className="font-semibold">Messages</h2><p className="mt-1 text-xs text-[#2B1A12]/60">{conversations.length} conversation(s)</p></div>
          {loading ? <p className="p-6 text-sm text-[#2B1A12]/65">Chargement…</p> : conversations.length === 0 ? <div className="p-6 text-center text-sm text-[#2B1A12]/60">Aucune conversation. Les messages reçus apparaîtront ici.</div> : <div className="max-h-[65dvh] overflow-y-auto">{conversations.map(c=><button key={c.id} type="button" onClick={()=>{ window.scrollTo({ top: 0 }); void openConversation(c); }} className={`block w-full border-b border-[#E6D9C4] p-4 text-left hover:bg-[#FBF7F0] ${selected?.id===c.id?'bg-[#FBF7F0]':''}`}><div className="flex items-center justify-between gap-2"><strong className="truncate text-sm">{c.customer_name||c.customer_phone}</strong><span className="shrink-0 text-[10px] text-[#2B1A12]/55">{dateLabel(c.last_message_at)}</span></div>{(c.has_ai_draft || c.status === 'waiting_human') && <div className="mt-1 flex gap-1">{c.has_ai_draft && <span className="rounded-full bg-[#E6D9C4] px-2 py-0.5 text-[10px] font-semibold text-[#8A5226]">Brouillon IA</span>}{c.status === 'waiting_human' && <span className="rounded-full bg-[#F6E7CF] px-2 py-0.5 text-[10px] font-semibold text-[#8A5226]">À traiter par l’équipe</span>}</div>}<p className="mt-1 truncate text-xs text-[#2B1A12]/70">{c.last_message?.body || (c.last_message?.message_type ? `[${c.last_message.message_type}]` : 'Pas encore de message')}</p></button>)}</div>}
        </section>
        <section className={`min-w-0 min-h-[560px] flex-col md:flex ${selected ? 'flex' : 'hidden'}`}>
          {!selected ? <div className="grid flex-1 place-items-center p-8 text-center text-sm text-[#2B1A12]/60">Sélectionne une conversation pour afficher les messages.</div> : <>
            <div className="border-b border-[#E6D9C4] p-4"><button type="button" onClick={()=>{ conversationLoadSequence.current += 1; setSelected(null); setMessages([]); setDetailLoading(false); setAiDraft(null); setDraftSourceId(null); }} className="mb-2 text-xs font-semibold text-[#8A5226] md:hidden">← Conversations</button><h2 className="break-words font-semibold">{selectedLabel}</h2><p className="mt-1 text-xs text-[#2B1A12]/60">{selected.customer_phone}</p></div>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">{detailLoading ? <p className="text-sm text-[#2B1A12]/65">Chargement…</p> : messages.map(m=><div key={m.id} className={`flex ${m.direction==='outbound'?'justify-end':'justify-start'}`}><div className={`max-w-[85%] rounded-2xl p-3 ${m.direction==='outbound'?'bg-[#E6D9C4] text-black':'bg-[#EFE4D2] text-[#2B1A12]'}`}><p className="whitespace-pre-wrap break-words text-sm">{m.body||`Message ${m.message_type}`}</p><p className="mt-1 text-right text-[9px] opacity-50">{m.raw_metadata?.ai_generated === true || typeof m.raw_metadata?.ai_draft_id === 'string' ? 'IA · ' : ''}{dateLabel(m.created_at)} · {m.raw_metadata?.delivery_unknown === true ? 'résultat d’envoi inconnu — vérification requise' : m.delivery_status}</p></div></div>)}</div>
            {aiDraft && <div className="mx-3 mt-3 rounded-xl border border-[#D8C7AE] bg-[#F6E7CF] p-3"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-xs text-[#8A5226]">Brouillon de l’assistant IA</strong>{aiDraft.needs_handoff && <span className="text-[10px] font-semibold text-[#8A5226]">L’IA passe la main à l’équipe{aiDraft.handoff_reason ? ` (${aiDraft.handoff_reason})` : ''}</span>}</div><p className="mt-2 whitespace-pre-wrap break-words text-sm">{aiDraft.body}</p><div className="mt-2 flex flex-wrap justify-end gap-2"><button type="button" onClick={()=>void discardAiDraft()} className="rounded-lg border border-[#D8C7AE] px-3 py-1.5 text-xs">Ignorer</button><button type="button" onClick={applyAiDraft} className="rounded-lg bg-[#8A5226] px-3 py-1.5 text-xs font-semibold text-[#FBF7F0]">Utiliser ce brouillon</button></div></div>}
            <div className="border-t border-[#E6D9C4] p-3"><textarea value={draft} onChange={e=>{ setDraft(e.target.value); if (!e.target.value.trim()) setDraftSourceId(null); }} rows={2} maxLength={4096} placeholder="Écrire un message…" className="w-full resize-none rounded-xl border border-[#E6D9C4] bg-[#F4EBDD] p-3 text-sm outline-none focus:border-[#8A5226]" /><div className="mt-2 flex justify-end"><button type="button" onClick={()=>void sendMessage()} disabled={sending||!draft.trim()||messages.some(m=>m.direction==='outbound'&&m.delivery_status==='queued')} className="rounded-xl bg-[#8A5226] px-4 py-2 text-sm font-semibold text-[#FBF7F0] disabled:opacity-40">{sending?'Envoi…':messages.some(m=>m.direction==='outbound'&&m.delivery_status==='queued')?'Envoi en attente':'Envoyer'}</button></div><p className="mt-2 text-[10px] text-[#2B1A12]/55">L’envoi dépend de la fonction WhatsApp serveur et de l’activation Meta.</p></div>
          </>}
        </section>
      </div>
    </main>
  );
}
