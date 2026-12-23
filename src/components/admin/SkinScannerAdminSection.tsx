import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Item = { id: string; name: string; slug: string };
type Detail = { business_type: string | null; city: string | null };

type Mode = 'off' | 'app' | 'standalone';

export default function SkinScannerAdminSection({ establishments }: { establishments: Item[] }) {
  const [modes, setModes] = useState<Record<string, Mode>>({});
  const [copied, setCopied] = useState('');
  const [details, setDetails] = useState<Record<string, Detail>>({});
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    void supabase.from('skin_scanner_settings').select('establishment_id, enabled, standalone').then(({ data, error: failed }) => {
      if (failed) return setError('Impossible de charger les activations.');
      setModes(Object.fromEntries((data ?? []).map((row) =>
        [row.establishment_id, !row.enabled ? 'off' : row.standalone ? 'standalone' : 'app'])));
      setReady(true);
    });
  }, []);

  // La liste de l'admin ne contient ni le type ni la ville : on les lit ici.
  useEffect(() => {
    void supabase.from('establishments').select('id, business_type, city').then(({ data }) => {
      setDetails(Object.fromEntries((data ?? []).map((row) => [row.id, row])));
    });
  }, []);

  const change = async (id: string, next: Mode) => {
    setBusy(id);
    setError('');
    const { error: failed } = await supabase.from('skin_scanner_settings')
      .upsert({ establishment_id: id, enabled: next !== 'off', standalone: next === 'standalone', updated_at: new Date().toISOString() });
    if (failed) setError('La modification n’a pas été enregistrée.');
    else setModes((previous) => ({ ...previous, [id]: next }));
    setBusy('');
  };

  const copy = async (id: string, link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(id);
    } catch {
      setError('Copie impossible : sélectionnez le lien à la main.');
    }
  };

  const needle = search.trim().toLowerCase();
  return (
    <section className="space-y-4">
      <header className="rounded-3xl border border-[#D8C7AE]/30 bg-[#FBF7F0] p-6">
        <h2 className="text-2xl font-semibold">Scanner de peau</h2>
        <p className="mt-2 text-sm opacity-70">Activez le scanner pour les instituts, coiffeurs ou cabinets qui le souhaitent.</p>
      </header>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-white p-3 text-sm text-red-700">{error}</p>}
      <input className="w-full rounded-xl border border-[#E6D9C4] bg-white px-3 py-2.5 text-sm" placeholder="Rechercher un établissement ou un type" value={search} onChange={(e) => setSearch(e.target.value)} />
      {establishments
        .filter((e) => `${e.name} ${details[e.id]?.business_type ?? ''} ${details[e.id]?.city ?? ''}`.toLowerCase().includes(needle))
        .map((e) => {
          const mode = modes[e.id] ?? 'off';
          const link = `${window.location.origin}/scanner/${e.slug}`;
          return (
            <div key={e.id} className="space-y-3 rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{e.name}</p>
                  <p className="text-xs opacity-60">{details[e.id]?.business_type || 'Type non renseigné'}</p>
                </div>
                <select aria-label={`Scanner pour ${e.name}`} value={mode} disabled={!ready || busy === e.id}
                  onChange={(event) => void change(e.id, event.target.value as Mode)}
                  className="rounded-xl border border-[#4A2C1D] bg-white px-3 py-2 text-xs font-semibold disabled:opacity-40">
                  <option value="off">Désactivé</option>
                  <option value="app">Dans l’application complète</option>
                  <option value="standalone">Scanner seul (lien)</option>
                </select>
              </div>
              {mode === 'standalone' && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="min-w-0 break-all">{link}</span>
                  <button type="button" onClick={() => void copy(e.id, link)} className="rounded-full bg-[#4A2C1D] px-3 py-1.5 font-semibold text-[#FBF7F0]">
                    {copied === e.id ? 'Lien copié' : 'Copier le lien'}
                  </button>
                </div>
              )}
            </div>
          );
        })}
    </section>
  );
}
