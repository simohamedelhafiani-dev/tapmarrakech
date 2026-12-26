import { useEffect, useState } from 'react';
import { Minus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/userError';

type Gift = { id: string; name: string; points_required: number };

type Props = {
  scannerToken: string;
  customerId: string;
  balance: number;
  onChanged: (balance: number) => void;
};

/** Removes points in exchange for an article. Points are only earned from a purchase amount. */
export default function PointsAdjust({ scannerToken, customerId, balance, onChanged }: Props) {
  const [direction, setDirection] = useState<'remove' | 'add'>('remove');
  const [points, setPoints] = useState('');
  const [reason, setReason] = useState('');
  const [gifts, setGifts] = useState<Gift[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void supabase.rpc('get_scanner_rewards', { p_scanner_token: scannerToken })
      .then(({ data }) => { if (active) setGifts((data ?? []) as Gift[]); });
    return () => { active = false; };
  }, [scannerToken]);

  const amount = Math.floor(Number(points) || 0);
  const removing = direction === 'remove';
  const tooMuch = amount > balance;

  async function submit() {
    if (amount <= 0) return setError('Saisissez un nombre de points.');
    if (!reason.trim()) return setError('Indiquez l’article remis.');
    if (!window.confirm(`Retirer ${amount} points (${reason.trim()}) ?`)) return;
    setSaving(true);
    setError('');
    const { data, error: failure } = await supabase.rpc('adjust_loyalty_points_by_scanner', {
      p_scanner_token: scannerToken,
      p_customer_id: customerId,
      p_points: -amount,
      p_reason: reason.trim(),
    });
    setSaving(false);
    if (failure) return setError(friendlyError(failure));
    onChanged(Number(data));
    setPoints('');
    setReason('');
    window.alert(`-${amount} points. Nouveau solde : ${Number(data)} points.`);
  }

  const input = 'mt-3 h-12 w-full rounded-2xl border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-bg,244_235_221))] px-4 text-base font-semibold text-[rgb(var(--sc-ink,43_26_18))] outline-none placeholder:text-[rgb(var(--sc-ink,43_26_18)/0.5)]';

  return (
    <div className="rounded-[28px] border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-surface,251_247_240))] p-5 shadow-2xl">
      <p className="text-xs font-bold uppercase tracking-[.18em] text-[rgb(var(--sc-accent,74_44_29))]">Remettre un article</p>
      {gifts.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {gifts.map(gift => (
            <button key={gift.id} type="button" disabled={gift.points_required > balance} onClick={() => { setPoints(String(gift.points_required)); setReason(gift.name); setError(''); }} className="rounded-xl border border-[rgb(var(--sc-accent,74_44_29)/0.25)] px-3 py-2 text-xs font-semibold text-[rgb(var(--sc-accent,74_44_29))] disabled:opacity-40">
              {gift.name} · {gift.points_required} pts
            </button>
          ))}
        </div>
      )}
      <input aria-label="Nombre de points" type="number" min="1" step="1" inputMode="numeric" value={points} onChange={e => setPoints(e.target.value)} placeholder="Nombre de points" className={input} />
      <input aria-label="Article remis" maxLength={120} value={reason} onChange={e => setReason(e.target.value)} placeholder="Article remis (ex. shampooing)" className={input} />
      {tooMuch && <p className="mt-2 text-xs text-[rgb(var(--sc-accent,74_44_29))]">Solde insuffisant : {balance} points.</p>}
      {error && <p className="mt-2 text-xs text-[rgb(var(--sc-accent,74_44_29))]">{error}</p>}
      <button type="button" disabled={saving || tooMuch || amount <= 0} onClick={() => void submit()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[rgb(var(--sc-accent,74_44_29))] py-4 text-sm font-bold text-[rgb(var(--sc-on-accent,251_247_240))] disabled:opacity-50">
        <Minus size={18} />
        {saving ? 'Enregistrement…' : 'Retirer les points'}
      </button>
    </div>
  );
}
