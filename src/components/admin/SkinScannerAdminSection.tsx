import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type Item = { id: string; name: string; business_type?: string | null; city?: string | null };

export default function SkinScannerAdminSection({ establishments }: { establishments: Item[] }) {
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    void supabase.from('skin_scanner_settings').select('establishment_id, enabled').then(({ data, error: failed }) => {
      if (failed) return setError('Impossible de charger les activations.');
      setEnabled(Object.fromEntries((data ?? []).map((row) => [row.establishment_id, row.enabled])));
      setReady(true);
    });
  }, []);

  const toggle = async (id: string) => {
    setBusy(id);
    setError('');
    const next = !enabled[id];
    const { error: failed } = await supabase.from('skin_scanner_settings')
      .upsert({ establishment_id: id, enabled: next, updated_at: new Date().toISOString() });
    if (failed) setError('La modification n’a pas été enregistrée.');
    else setEnabled((previous) => ({ ...previous, [id]: next }));
    setBusy('');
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
        .filter((e) => `${e.name} ${e.business_type ?? ''} ${e.city ?? ''}`.toLowerCase().includes(needle))
        .map((e) => (
          <div key={e.id} className="flex items-center justify-between gap-3 rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] p-4">
            <div className="min-w-0">
              <p className="truncate font-semibold">{e.name}</p>
              <p className="text-xs opacity-60">{e.business_type || 'Type non renseigné'}</p>
            </div>
            <button type="button" role="switch" aria-checked={Boolean(enabled[e.id])} disabled={!ready || busy === e.id} onClick={() => void toggle(e.id)}
              className={`rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-40 ${enabled[e.id] ? 'bg-[#4A2C1D] text-[#FBF7F0]' : 'border border-[#4A2C1D] text-[#4A2C1D]'}`}>
              {enabled[e.id] ? 'Activé' : 'Activer'}
            </button>
          </div>
        ))}
    </section>
  );
}
