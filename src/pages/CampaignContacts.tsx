import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Download, Trash2, Upload } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/userError';
import { selectedEstablishmentId } from '@/lib/selectedEstablishment';
import { readContactFile, type ImportedContact, type ImportResult } from '@/lib/contactImport';

type Establishment = { id: string; name: string };
type Contact = ImportedContact & { id: string; opted_out_at: string | null };

const PAGE = 100;

export default function CampaignContacts() {
  const { user } = useAuth();
  const inboxPath = useLocation().pathname.startsWith('/admin/') ? '/admin/whatsapp/inbox' : '/dashboard/whatsapp/inbox';
  const [establishments, setEstablishments] = useState<Establishment[]>([]);
  const [establishmentId, setEstablishmentId] = useState('');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const request = useRef(0);

  useEffect(() => {
    void supabase.rpc('get_my_establishments').then(({ data, error }) => {
      if (error) { setMessage(friendlyError(error)); return; }
      const rows = (data ?? []) as Establishment[];
      setEstablishments(rows);
      setEstablishmentId(selectedEstablishmentId(user?.id, rows));
    });
  }, [user?.id]);

  const load = async () => {
    if (!establishmentId) return;
    const sequence = ++request.current;
    let query = supabase.from('campaign_contacts')
      .select('id,phone,full_name,last_delivery_date,deliveries_count,notes,opted_out_at', { count: 'exact' })
      .eq('establishment_id', establishmentId)
      .order('last_delivery_date', { ascending: false, nullsFirst: false })
      .limit(PAGE);
    const term = search.replace(/[%_,()]/g, '').trim();
    if (term) query = query.or(`full_name.ilike.%${term}%,phone.ilike.%${term}%`);
    const { data, count, error } = await query;
    if (sequence !== request.current) return;
    if (error) { setMessage(friendlyError(error)); return; }
    setContacts((data ?? []) as Contact[]);
    setTotal(count ?? 0);
  };
  useEffect(() => { void load(); }, [establishmentId, search]);

  const reset = () => { setPreview(null); setConsent(false); if (fileRef.current) fileRef.current.value = ''; };

  const chooseFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setMessage(''); setPreview(null); setConsent(false);
    if (!file) return;
    try { setPreview(await readContactFile(file)); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Fichier illisible.'); }
  };

  const importContacts = async () => {
    if (!preview?.contacts.length || !consent || !establishmentId) return;
    setBusy(true); setMessage('');
    const now = new Date().toISOString();
    // opted_out_at is left out so that a new import never re-subscribes someone.
    const rows = preview.contacts.map((contact) => ({ ...contact, establishment_id: establishmentId, consent_confirmed_at: now, updated_at: now }));
    let done = 0;
    for (; done < rows.length; done += 500) {
      const { error } = await supabase.from('campaign_contacts').upsert(rows.slice(done, done + 500), { onConflict: 'establishment_id,phone' });
      if (error) { setBusy(false); setMessage(`${done} clients importés, puis : ${friendlyError(error)}`); await load(); return; }
    }
    setBusy(false); reset();
    setMessage(`${rows.length} clients importés.`);
    await load();
  };

  const toggleOptOut = async (contact: Contact) => {
    const { error } = await supabase.from('campaign_contacts').update({ opted_out_at: contact.opted_out_at ? null : new Date().toISOString() }).eq('id', contact.id);
    if (error) setMessage(friendlyError(error)); else await load();
  };

  const remove = async (contact: Contact) => {
    if (!window.confirm(`Supprimer ${contact.full_name || contact.phone} de la liste ?`)) return;
    const { error } = await supabase.from('campaign_contacts').delete().eq('id', contact.id);
    if (error) setMessage(friendlyError(error)); else await load();
  };

  const downloadTemplate = () => {
    const url = URL.createObjectURL(new Blob(['\uFEFFNom;Téléphone;Date de livraison;Nombre de livraisons;Note\r\nExemple Client;0612345678;20/12/2026;3;\r\n'], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'modele-clients-kelyani.csv'; link.click();
    URL.revokeObjectURL(url);
  };

  const card = 'rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] p-4';

  return (
    <main className="mx-auto w-full max-w-3xl p-4 text-[#2B1A12] md:p-8">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Mes clients à contacter</h1><p className="mt-1 text-sm text-[#2B1A12]/70">Importez votre fichier Excel : noms, numéros et livraisons.</p></div>
        <Link to={inboxPath} className="rounded-xl border border-[#D8C7AE] px-4 py-2 text-sm">Boîte WhatsApp</Link>
      </header>

      {establishments.length > 1 && (
        <select value={establishmentId} onChange={(event) => { reset(); setEstablishmentId(event.target.value); }} aria-label="Établissement" className="mb-4 w-full max-w-md rounded-xl border border-[#D8C7AE] bg-[#FBF7F0] p-3 text-sm">
          {establishments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      )}

      <section className={card}>
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#8A5226] p-5 text-sm font-semibold">
          <Upload size={18} /> Choisir un fichier Excel ou CSV
          <input ref={fileRef} type="file" accept=".xlsx,.csv,.txt" onChange={(event) => void chooseFile(event)} className="sr-only" />
        </label>
        <button type="button" onClick={downloadTemplate} className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-[#8A5226]"><Download size={14} /> Télécharger le modèle</button>

        {preview && (
          <div className="mt-4 text-sm">
            <p><strong>{preview.contacts.length}</strong> clients trouvés sur {preview.rows} lignes{preview.rejected > 0 && `, ${preview.rejected} numéros illisibles ignorés`}.</p>
            <ul className="mt-2 space-y-1 text-xs text-[#2B1A12]/70">
              {preview.contacts.slice(0, 3).map((contact) => <li key={contact.phone}>{contact.full_name || 'Sans nom'} : {contact.phone}{contact.last_delivery_date && `, livré le ${contact.last_delivery_date}`}</li>)}
            </ul>
            <label className="mt-3 flex items-start gap-2 text-xs"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-0.5" />Ces clients ont accepté de recevoir mes messages WhatsApp.</label>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => void importContacts()} disabled={busy || !consent || !preview.contacts.length} className="rounded-xl bg-[#8A5226] px-4 py-2 text-sm font-semibold text-[#FBF7F0] disabled:opacity-40">{busy ? 'Importation…' : 'Importer'}</button>
              <button type="button" onClick={reset} disabled={busy} className="rounded-xl border border-[#D8C7AE] px-4 py-2 text-sm">Annuler</button>
            </div>
          </div>
        )}
        {message && <p role="status" className="mt-3 text-sm">{message}</p>}
      </section>

      <section className={`mt-4 ${card}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold">{total} clients{total > contacts.length && ` (${contacts.length} affichés)`}</p>
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nom ou numéro" className="rounded-xl border border-[#D8C7AE] bg-white px-3 py-2 text-sm" />
        </div>
        <ul className="mt-3 divide-y divide-[#E6D9C4]">
          {contacts.map((contact) => (
            <li key={contact.id} className="flex items-center justify-between gap-3 py-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-semibold">{contact.full_name || 'Sans nom'}</p>
                <p className="text-xs text-[#2B1A12]/70">{contact.phone}, {contact.deliveries_count} livraison{contact.deliveries_count > 1 ? 's' : ''}{contact.last_delivery_date && `, dernière le ${contact.last_delivery_date.split('-').reverse().join('/')}`}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button type="button" onClick={() => void toggleOptOut(contact)} className="rounded-lg border border-[#D8C7AE] px-2 py-1 text-xs">{contact.opted_out_at ? 'Ne pas contacter' : 'Contact autorisé'}</button>
                <button type="button" onClick={() => void remove(contact)} aria-label="Supprimer" className="p-1.5"><Trash2 size={15} /></button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
