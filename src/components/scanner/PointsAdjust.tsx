import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/userError';

type Gift = { id: string; name: string; points_required: number };

type Props = {
  scannerToken: string;
  customerId: string;
  balance: number;
  onChanged: (balance: number) => void;
};

/** Removes points in exchange for an article, or adds them by hand. */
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
  const tooMuch = removing && amount > balance;

  async function submit() {
    if (amount <= 0) return setError('Saisissez un nombre de points.');
    if (removing && !reason.trim()) return setError('Indiquez l’article remis.');
    if (!window.confirm(`${removing ? 'Retirer' : 'Ajouter'} ${amount} points${reason.trim() ? ` (${reason.trim()})` : ''} ?`)) return;
    setSaving(true);
    setError('');
    const { data, error: failure } = await supabase.rpc('adjust_loyalty_points_by_scanner', {
      p_scanner_token: scannerToken,
      p_customer_id: customerId,
      p_points: removing ? -amount : amount,
      p_reason: reason.trim() || null,
    });
    setSaving(false);
    if (failure) return setError(friendlyError(failure));
    onChanged(Number(data));
    setPoints('');
    setReason('');
    window.alert(`${removing ? '-' : '+'}${amount} points. Nouveau solde : ${Number(data)} points.`);
  }

  const tab = (value: 'remove' | 'add', text: string) => (
    <button type="button" aria-pressed={direction === value} onClick={() => { setDirection(value); setError(''); }} className={`flex-1 rounded-xl py-2.5 text-xs font-bold ${direction === value ? 'bg-[rgb(var(--sc-accent,74_44_29))] text-[rgb(var(--sc-on-accent,251_247_240))]' : 'text-[rgb(var(--sc-ink,43_26_18)/0.7)]'}`}>{text}</button>
  );
  const input = 'mt-3 h-12 w-full rounded-2xl border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-bg,244_235_221))] px-4 text-base font-semibold text-[rgb(var(--sc-ink,43_26_18))] outline-none placeholder:text-[rgb(var(--sc-ink,43_26_18)/0.5)]';

  return (
    <div className="rounded-[28px] border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-surface,251_247_240))] p-5 shadow-2xl">
      <div className="flex gap-1 rounded-2xl bg-[rgb(var(--sc-bg,244_235_221))] p-1">{tab('remove', 'Retirer des points')}{tab('add', 'Ajouter des points')}</div>
      {removing && gifts.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {gifts.map(gift => (
            <button key={gift.id} type="button" disabled={gift.points_required > balance} onClick={() => { setPoints(String(gift.points_required)); setReason(gift.name); setError(''); }} className="rounded-xl border border-[rgb(var(--sc-accent,74_44_29)/0.25)] px-3 py-2 text-xs font-semibold text-[rgb(var(--sc-accent,74_44_29))] disabled:opacity-40">
              {gift.name} · {gift.points_required} pts
            </button>
          ))}
        </div>
      )}
      <input aria-label="Nombre de points" type="number" min="1" step="1" inputMode="numeric" value={points} onChange={e => setPoints(e.target.value)} placeholder="Nombre de points" className={input} />
      <input aria-label="Article ou motif" maxLength={120} value={reason} onChange={e => setReason(e.target.value)} placeholder={removing ? 'Article remis (ex. shampooing)' : 'Motif (optionnel)'} className={input} />
      {tooMuch && <p className="mt-2 text-xs text-[rgb(var(--sc-accent,74_44_29))]">Solde insuffisant : {balance} points.</p>}
      {error && <p className="mt-2 text-xs text-[rgb(var(--sc-accent,74_44_29))]">{error}</p>}
      <button type="button" disabled={saving || tooMuch || amount <= 0} onClick={() => void submit()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[rgb(var(--sc-accent,74_44_29))] py-4 text-sm font-bold text-[rgb(var(--sc-on-accent,251_247_240))] disabled:opacity-50">
        {removing ? <Minus size={18} /> : <Plus size={18} />}
        {saving ? 'Enregistrement…' : removing ? 'Retirer les points' : 'Ajouter les points'}
      </button>
    </div>
  );
}
