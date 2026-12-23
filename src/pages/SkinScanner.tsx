import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { MessageCircle, Plus, ScanFace, Trash2 } from 'lucide-react';
import SkinCapture from '@/components/scanner/SkinCapture';
import SkinReport, { type SkinResult } from '@/components/scanner/SkinReport';
import { useAuth } from '@/contexts/AuthContext';
import { useSkinScannerEnabled } from '@/hooks/useSkinScannerEnabled';
import { supabase } from '@/lib/supabase';

type Client = { id: string; name: string; phone: string | null };
type Scan = {
  id: string;
  created_at: string;
  note: string | null;
  result: SkinResult;
};

const card = 'rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] p-4';
const button = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#4A2C1D] px-4 py-3 text-sm font-semibold text-[#FBF7F0] disabled:opacity-40';
const input = 'w-full rounded-xl border border-[#E6D9C4] bg-white px-3 py-2.5 text-sm';

function whatsapp(phone: string) {
  const digits = phone.replace(/\D/g, '').replace(/^00/, '');
  return `https://wa.me/${digits.startsWith('0') ? `212${digits.slice(1)}` : digits}`;
}

export default function SkinScanner() {
  const { user } = useAuth();
  const { loading, establishmentId } = useSkinScannerEnabled(user?.id);
  if (loading) return <p className="py-16 text-center text-sm">Chargement…</p>;
  if (!establishmentId) return <p className={`${card} text-center text-sm`}>Le scanner n’est pas activé pour cet établissement. Contactez Kelyani.</p>;
  return <Workspace key={establishmentId} establishmentId={establishmentId} />;
}

export function Workspace({ establishmentId }: { establishmentId: string }) {
  const [clients, setClients] = useState<Client[]>([]);
  const [brand, setBrand] = useState<{ name: string; logo_url: string | null }>({ name: '', logo_url: null });
  useEffect(() => {
    void supabase.from('establishments').select('name, logo_url').eq('id', establishmentId).maybeSingle()
      .then(({ data }) => { if (data) setBrand(data); });
  }, [establishmentId]);
  const [client, setClient] = useState<Client | null>(null);
  const [scans, setScans] = useState<Scan[]>([]);
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [mode, setMode] = useState<'idle' | 'capture' | 'analysing'>('idle');
  const [error, setError] = useState('');
  // Photo de face gardée en mémoire seulement, le temps de la consultation.
  const [portrait, setPortrait] = useState<{ image: string; mirrored: boolean; scanId?: string } | null>(null);

  const loadClients = useCallback(async () => {
    const { data, error: failed } = await supabase.from('skin_clients').select('id, name, phone')
      .eq('establishment_id', establishmentId).order('created_at', { ascending: false }).limit(500);
    if (failed) setError('Impossible de charger les clientes.');
    else setClients(data ?? []);
  }, [establishmentId]);
  useEffect(() => { void loadClients(); }, [loadClients]);

  const open = async (next: Client) => {
    setClient(next);
    setPortrait(null);
    setScans([]);
    setConsent(false);
    setError('');
    const { data, error: failed } = await supabase.from('skin_scans').select('id, result, note, created_at')
      .eq('client_id', next.id).order('created_at', { ascending: false }).limit(30);
    if (failed) setError('Impossible de charger l’historique.');
    else setScans((data ?? []) as Scan[]);
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    const { data, error: failed } = await supabase.from('skin_clients')
      .insert({ establishment_id: establishmentId, name: name.trim(), phone: phone.trim() || null, consent_at: new Date().toISOString() })
      .select('id, name, phone').single();
    if (failed) return setError('Vérifiez le nom et le numéro de téléphone.');
    setName('');
    setPhone('');
    await loadClients();
    await open(data);
  };

  const analyse = async (images: string[], mirrored: boolean) => {
    setMode('analysing');
    setPortrait({ image: images[0], mirrored });
    setError('');
    const { data, error: failed } = await supabase.functions.invoke('skin-scan', { body: { client_id: client!.id, images } });
    setMode('idle');
    if (failed || !data?.scan) {
      const context = (failed as { context?: Response } | null)?.context;
      const message = context ? await context.json().then((b) => b.error as string).catch(() => '') : '';
      return setError(message || 'L’analyse a échoué. Réessayez.');
    }
    setPortrait({ image: images[0], mirrored, scanId: (data.scan as Scan).id });
    setScans((previous) => [data.scan as Scan, ...previous]);
  };

  const saveNote = async (scan: Scan, note: string) => {
    if (note === (scan.note ?? '')) return;
    const { error: failed } = await supabase.from('skin_scans').update({ note }).eq('id', scan.id);
    if (failed) setError('La note n’a pas été enregistrée.');
    else setScans((previous) => previous.map((s) => (s.id === scan.id ? { ...s, note } : s)));
  };

  const remove = async () => {
    if (!client || !window.confirm(`Supprimer ${client.name} et tout son historique ?`)) return;
    const { error: failed } = await supabase.from('skin_clients').delete().eq('id', client.id);
    if (failed) return setError('Suppression impossible.');
    setClient(null);
    await loadClients();
  };

  if (mode === 'capture') return <SkinCapture onDone={analyse} onCancel={() => setMode('idle')} />;
  if (mode === 'analysing') {
    return (
      <div className="py-8 text-center" aria-live="polite">
        {portrait && (
          <div className="relative mx-auto aspect-[3/4] w-64 overflow-hidden rounded-[50%] border-4 border-[#B8733D]">
            <img src={portrait.image} alt="" className={`h-full w-full object-cover ${portrait.mirrored ? '-scale-x-100' : ''}`} />
            <div aria-hidden className="skin-sweep" />
          </div>
        )}
        <p className="mt-5 font-display text-2xl">Analyse de votre peau…</p>
        <p className="mt-2 text-sm opacity-60">Brillance, rougeurs, taches, pores, ridules, cernes</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <h1 className="flex items-center gap-2 font-display text-2xl text-[#2B1A12]"><ScanFace size={24} /> Scanner de peau</h1>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-white p-3 text-sm text-red-700">{error}</p>}

      {!client ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <form onSubmit={create} className={`${card} space-y-3`}>
            <h2 className="font-semibold">Nouvelle cliente</h2>
            <input className={input} required maxLength={120} placeholder="Nom" value={name} onChange={(e) => setName(e.target.value)} />
            <input className={input} inputMode="tel" placeholder="WhatsApp (facultatif)" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <label className="flex gap-2 text-sm">
              <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>La cliente accepte que son nom, son numéro et ses résultats soient conservés, et que ses photos soient envoyées à une IA (OpenAI) pour l’analyse. Les photos ne sont pas enregistrées dans Kelyani.</span>
            </label>
            <button type="submit" className={button}><Plus size={16} /> Ajouter</button>
          </form>
          <div className={`${card} space-y-2`}>
            <h2 className="font-semibold">Mes clientes</h2>
            <input className={input} placeholder="Rechercher" value={search} onChange={(e) => setSearch(e.target.value)} />
            {clients.filter((c) => `${c.name} ${c.phone ?? ''}`.toLowerCase().includes(search.toLowerCase())).map((c) => (
              <button key={c.id} type="button" onClick={() => void open(c)} className="block w-full rounded-xl border border-[#E6D9C4] bg-white px-3 py-2.5 text-left text-sm font-semibold">
                {c.name} <span className="font-normal opacity-60">{c.phone}</span>
              </button>
            ))}
            {!clients.length && <p className="text-sm opacity-60">Aucune cliente pour l’instant.</p>}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className={`${card} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => setClient(null)} className="text-sm font-semibold">← Clientes</button>
              <button type="button" onClick={() => void remove()} aria-label="Supprimer la cliente"><Trash2 size={17} /></button>
            </div>
            <h2 className="font-display text-xl">{client.name}</h2>
            <label className="flex gap-2 text-sm">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>J’accepte que mes photos soient envoyées à une IA (OpenAI) pour l’analyse.</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!consent} onClick={() => setMode('capture')} className={button}><ScanFace size={16} /> Lancer le scan</button>
              {client.phone && <a href={whatsapp(client.phone)} target="_blank" rel="noreferrer" className={button}><MessageCircle size={16} /> WhatsApp</a>}
            </div>
            <p className="text-xs opacity-60">Conseil cosmétique indicatif, pas un diagnostic médical.</p>
          </div>

          {scans.map((scan, index) => (
            <article key={scan.id} className="space-y-2">
              <SkinReport brand={brand} id={scan.id} date={scan.created_at} name={client.name} result={scan.result} previous={scans[index + 1]?.result}
                portrait={portrait?.scanId === scan.id ? portrait.image : undefined} mirrored={portrait?.mirrored} />
              <textarea className={input} maxLength={1000} placeholder="Note de suivi (soin réalisé, prochain rendez-vous…)" defaultValue={scan.note ?? ''} onBlur={(e) => void saveNote(scan, e.target.value)} />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
