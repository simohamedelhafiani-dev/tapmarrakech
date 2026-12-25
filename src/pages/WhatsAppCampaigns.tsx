import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/userError';
import { selectedEstablishmentId } from '@/lib/selectedEstablishment';

type Establishment = { id: string; name: string };
type Contact = { phone: string; name: string | null; lastInboundAt: string | null; optedOut: boolean };
type Template = { name: string; language: string; text: string };

const MAX_RECIPIENTS = 250;
const inWindow = (contact: Contact) => !!contact.lastInboundAt && Date.now() - Date.parse(contact.lastInboundAt) < 23.5 * 3600_000;

export default function WhatsAppCampaigns() {
  const { user } = useAuth();
  const inboxPath = useLocation().pathname.startsWith('/admin/') ? '/admin/whatsapp/inbox' : '/dashboard/whatsapp/inbox';
  const [establishments, setEstablishments] = useState<Establishment[]>([]);
  const [establishmentId, setEstablishmentId] = useState('');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templatesError, setTemplatesError] = useState(false);
  const [choice, setChoice] = useState('text');
  const [text, setText] = useState('');
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [language, setLanguage] = useState('fr');
  const [submitting, setSubmitting] = useState(false);
  const [reload, setReload] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number; failed: number } | null>(null);
  const [message, setMessage] = useState('');
  const stop = useRef(false);
  const request = useRef(0);
  const sending = progress !== null;

  useEffect(() => {
    void supabase.rpc('get_my_establishments').then(({ data, error }) => {
      const rows = (data ?? []) as Establishment[];
      if (error) setMessage(friendlyError(error));
      if (error || !rows.length) { setLoading(false); return; }
      setEstablishments(rows);
      setEstablishmentId(selectedEstablishmentId(user?.id, rows));
    });
  }, [user?.id]);

  useEffect(() => {
    if (!establishmentId) return;
    const sequence = ++request.current;
    setLoading(true); setContacts([]); setTemplates([]); setExcluded(new Set()); setChoice('text');
    void supabase.functions.invoke('whatsapp-campaign', { body: { establishmentId } }).then(({ data, error }) => {
      if (sequence !== request.current) return;
      setLoading(false);
      if (error || !data?.audience) { setMessage('Impossible de charger les clients. Vérifiez la connexion WhatsApp.'); return; }
      setContacts(data.audience as Contact[]);
      setTemplates(data.templates as Template[]);
      setTemplatesError(Boolean(data.templatesError));
    });
  }, [establishmentId, reload]);

  // Leaving the page would stop a campaign half way.
  useEffect(() => {
    if (!sending) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [sending]);
  useEffect(() => () => { stop.current = true; }, []);

  const template = templates.find((item) => `${item.name}|${item.language}` === choice);
  // Free text is only delivered within 24 h of the customer's last message.
  const eligible = contacts.filter((contact) => !contact.optedOut && (template || inWindow(contact)));
  const recipients = eligible.filter((contact) => !excluded.has(contact.phone)).slice(0, MAX_RECIPIENTS);
  const content = template ? template.text : text.trim();

  const submitTemplate = async () => {
    setSubmitting(true); setMessage('');
    const { data, error } = await supabase.functions.invoke('whatsapp-campaign', { body: { establishmentId, action: 'create_template', text: text.trim(), language } });
    setSubmitting(false);
    if (error || !data?.success) { setMessage('Meta n’a pas accepté ce message. Vous pouvez créer le modèle dans le gestionnaire WhatsApp de Meta.'); return; }
    setMessage('Message envoyé à Meta pour validation. Une fois approuvé, il apparaît dans « Type de message » (touchez « Actualiser »).');
  };

  const toggle = (phone: string) => setExcluded((current) => {
    const next = new Set(current);
    if (!next.delete(phone)) next.add(phone);
    return next;
  });

  const send = async () => {
    if (!content || !recipients.length) return;
    if (!window.confirm(`Envoyer ce message à ${recipients.length} client${recipients.length > 1 ? 's' : ''} ?${template ? ' Meta facture chaque message.' : ''}`)) return;
    stop.current = false;
    setMessage('');
    let done = 0;
    let failed = 0;
    setProgress({ done, total: recipients.length, failed });
    for (const contact of recipients) {
      if (stop.current) break;
      const { data, error } = await supabase.functions.invoke('whatsapp-send-message', {
        body: {
          establishmentId, to: contact.phone, text: content, requestId: crypto.randomUUID(), campaign: true,
          ...(template ? { templateName: template.name, templateLanguage: template.language } : {}),
        },
      });
      done += 1;
      if (error || !data?.success) failed += 1;
      setProgress({ done, total: recipients.length, failed });
      await new Promise((resolve) => window.setTimeout(resolve, 400));
    }
    setProgress(null);
    setMessage(`${done - failed} message${done - failed > 1 ? 's' : ''} envoyé${done - failed > 1 ? 's' : ''}${failed ? `, ${failed} non confirmé${failed > 1 ? 's' : ''}` : ''}${done < recipients.length ? `. Campagne arrêtée avant ${recipients.length - done} clients` : ''}.`);
  };

  const card = 'rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] p-4';

  return (
    <main className="mx-auto w-full max-w-3xl p-4 text-[#2B1A12] md:p-8">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Campagnes WhatsApp</h1><p className="mt-1 text-sm text-[#2B1A12]/70">Vos clients WhatsApp et votre liste importée.</p></div>
        <Link to={inboxPath} className="rounded-xl border border-[#D8C7AE] px-4 py-2 text-sm">Boîte WhatsApp</Link>
      </header>

      {establishments.length > 1 && (
        <select value={establishmentId} disabled={sending} onChange={(event) => setEstablishmentId(event.target.value)} aria-label="Établissement" className="mb-4 w-full max-w-md rounded-xl border border-[#D8C7AE] bg-[#FBF7F0] p-3 text-sm">
          {establishments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      )}

      <section className={card}>
        <label className="block text-xs font-semibold">Type de message
          <select value={choice} disabled={sending} onChange={(event) => setChoice(event.target.value)} className="mt-2 w-full rounded-xl border border-[#D8C7AE] bg-white p-3 text-sm font-normal">
            <option value="text">Message libre (clients qui ont écrit depuis 24 h)</option>
            {templates.map((item) => <option key={`${item.name}|${item.language}`} value={`${item.name}|${item.language}`}>Modèle Meta : {item.name} ({item.language})</option>)}
          </select>
        </label>
        {template
          ? <p className="mt-3 whitespace-pre-wrap rounded-xl bg-white p-3 text-sm">{template.text}</p>
          : <textarea value={text} disabled={sending} onChange={(event) => setText(event.target.value)} maxLength={1000} rows={4} placeholder="Votre message. Ajoutez « Répondez STOP pour ne plus recevoir nos offres. »" className="mt-3 w-full rounded-xl border border-[#D8C7AE] bg-white p-3 text-sm" />}
        {!template && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select value={language} onChange={(event) => setLanguage(event.target.value)} aria-label="Langue du message" className="rounded-lg border border-[#D8C7AE] bg-white px-2 py-2 text-xs"><option value="fr">Français</option><option value="ar">Arabe</option><option value="en_US">Anglais</option></select>
            <button type="button" onClick={() => void submitTemplate()} disabled={submitting || sending || loading || !text.trim()} className="rounded-lg border border-[#8A5226] px-3 py-2 text-xs font-semibold text-[#8A5226] disabled:opacity-40">{submitting ? 'Envoi à Meta…' : 'Faire approuver pour toute la liste'}</button>
          </div>
        )}
        <button type="button" onClick={() => setReload((count) => count + 1)} disabled={sending || loading} className="mt-2 text-xs font-semibold text-[#8A5226]">Actualiser</button>
        {!loading && !templates.length && <p className="mt-3 text-xs text-[#2B1A12]/70">{templatesError ? 'Les modèles Meta n’ont pas pu être lus.' : 'Aucun modèle approuvé sans variable.'} Pour écrire à toute la liste, votre message doit d’abord être approuvé par Meta.</p>}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => void send()} disabled={sending || loading || !content || !recipients.length} className="rounded-xl bg-[#8A5226] px-5 py-2.5 text-sm font-semibold text-[#FBF7F0] disabled:opacity-40">
            {progress ? `Envoi ${progress.done}/${progress.total}…` : `Envoyer à ${recipients.length} client${recipients.length > 1 ? 's' : ''}`}
          </button>
          {sending && <button type="button" onClick={() => { stop.current = true; }} className="rounded-xl border border-[#D8C7AE] px-4 py-2 text-sm">Arrêter</button>}
        </div>
        {sending && <p className="mt-2 text-xs">Gardez cette page ouverte jusqu’à la fin.</p>}
        {eligible.length > MAX_RECIPIENTS && <p className="mt-2 text-xs">{MAX_RECIPIENTS} clients maximum par envoi.</p>}
        {message && <p role="status" className="mt-3 text-sm">{message}</p>}
      </section>

      <section className={`mt-4 ${card}`}>
        <p className="text-sm font-semibold">{loading ? 'Chargement…' : `${contacts.length} clients, ${eligible.length} joignables avec ce message`}</p>
        <button type="button" disabled={sending || !eligible.length} onClick={() => setExcluded(excluded.size ? new Set() : new Set(eligible.map((contact) => contact.phone)))} className="mt-2 rounded-lg border border-[#D8C7AE] px-3 py-1.5 text-xs font-semibold">{excluded.size ? 'Tout sélectionner' : 'Tout désélectionner'}</button>
        <ul className="mt-2 divide-y divide-[#E6D9C4]">
          {contacts.map((contact) => {
            const reachable = eligible.includes(contact);
            return (
              <li key={contact.phone}>
                <label className={`flex items-center gap-3 py-3 text-sm ${reachable ? '' : 'opacity-50'}`}>
                  <input type="checkbox" checked={reachable && !excluded.has(contact.phone)} disabled={!reachable || sending} onChange={() => toggle(contact.phone)} />
                  <span className="min-w-0 flex-1 truncate">{contact.name || contact.phone}</span>
                  <span className="shrink-0 text-xs">{contact.optedOut ? 'A demandé STOP' : contact.lastInboundAt ? new Date(contact.lastInboundAt).toLocaleDateString('fr-FR') : 'Liste importée'}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
