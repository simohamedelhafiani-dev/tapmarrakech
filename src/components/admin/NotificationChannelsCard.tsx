import { useEffect, useState } from 'react';
import { Apple, Bell, Lock, Smartphone, Wallet } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { friendlyError } from '@/lib/userError';

export type NotificationChannels = {
  kelyani_card: boolean;
  google_wallet: boolean;
  apple_wallet: boolean;
  wallet_included: boolean;
  plan_name: string | null;
};

const DEFAULT_CHANNELS: NotificationChannels = { kelyani_card: true, google_wallet: false, apple_wallet: false, wallet_included: false, plan_name: null };

/** Loads the establishment's notification channels (KELYANI card, Google Wallet, Apple Wallet). */
export function useNotificationChannels(establishmentId: string) {
  const [channels, setChannels] = useState<NotificationChannels>(DEFAULT_CHANNELS);
  const [loading, setLoading] = useState(true);

  const reload = async () => {
    if (!establishmentId) { setLoading(false); return; }
    setLoading(true);
    const { data, error } = await supabase.rpc('get_loyalty_notification_channels', { p_establishment_id: establishmentId });
    if (!error && data) setChannels({ ...DEFAULT_CHANNELS, ...(data as Partial<NotificationChannels>) });
    setLoading(false);
  };

  useEffect(() => { void reload(); }, [establishmentId]);
  return { channels, setChannels, loading, reload };
}

type Status = { label: string; tone: 'on' | 'off' | 'locked' };

export default function NotificationChannelsCard({ establishmentId, state }: { establishmentId: string; state: ReturnType<typeof useNotificationChannels> }) {
  const { role } = useAuth();
  const isAdmin = role === 'admin';
  const { channels, setChannels, loading } = state;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async (next: Pick<NotificationChannels, 'kelyani_card' | 'google_wallet' | 'apple_wallet'>) => {
    setSaving(true);
    setError('');
    const { data, error: rpcError } = await supabase.rpc('set_loyalty_notification_channels', {
      p_establishment_id: establishmentId,
      p_kelyani_card: next.kelyani_card,
      p_google_wallet: next.google_wallet,
      p_apple_wallet: next.apple_wallet,
    });
    if (rpcError) setError(friendlyError(rpcError));
    else if (data) setChannels(current => ({ ...current, ...(data as Partial<NotificationChannels>) }));
    setSaving(false);
  };

  const walletLocked = !channels.wallet_included;
  const rows: { id: 'kelyani_card' | 'google_wallet' | 'apple_wallet'; title: string; detail: string; icon: typeof Bell; status: Status; canToggle: boolean }[] = [
    {
      id: 'kelyani_card',
      title: 'Carte KELYANI',
      detail: 'Cloche sur la carte + notification sur l’écran du téléphone (si le client l’a autorisé). Tous les packs.',
      icon: Smartphone,
      status: { label: 'Toujours actif', tone: 'on' },
      canToggle: false,
    },
    {
      id: 'google_wallet',
      title: 'Google Wallet',
      detail: 'Message affiché sur la carte Google Wallet du client, avec notification Android.',
      icon: Wallet,
      status: walletLocked ? { label: 'Pack Enterprise', tone: 'locked' } : channels.google_wallet ? { label: 'Actif', tone: 'on' } : { label: 'Désactivé', tone: 'off' },
      canToggle: !walletLocked,
    },
    {
      id: 'apple_wallet',
      title: 'Apple Wallet',
      detail: 'Message au dos de la carte Apple Wallet du client, avec notification iPhone.',
      icon: Apple,
      status: walletLocked ? { label: 'Pack Enterprise', tone: 'locked' } : channels.apple_wallet ? { label: 'Actif', tone: 'on' } : { label: 'Désactivé', tone: 'off' },
      canToggle: !walletLocked,
    },
  ];

  const toneClass: Record<Status['tone'], string> = {
    on: 'bg-[#4A2C1D]/15 text-[#4A2C1D]',
    off: 'bg-[#2B1A12]/[0.06] text-[#2B1A12]/70',
    locked: 'bg-[#2B1A12]/[0.06] text-[#2B1A12]/70',
  };

  return (
    <div className="mb-4 rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-5">
      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#4A2C1D]">Canaux de notification</p>
      <h3 className="mt-1 text-lg font-semibold text-[#2B1A12]">Où partent vos messages</h3>
      <p className="mt-1 text-xs leading-5 text-[#2B1A12]/70">
        Chaque notification part en même temps sur tous les canaux actifs. {isAdmin ? 'Vous activez les canaux selon le pack du client.' : 'Les canaux sont activés par KELYANI selon votre pack.'}
        {channels.plan_name ? <> Pack actuel : <span className="font-semibold text-[#2B1A12]/85">{channels.plan_name}</span>.</> : null}
      </p>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {rows.map(row => {
          const Icon = row.icon;
          const active = channels[row.id];
          return (
            <div key={row.id} className="flex flex-col rounded-2xl border border-[#2B1A12]/[0.08] bg-[#F4EBDD] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#2B1A12]/[0.05] text-[#2B1A12]"><Icon size={16} /></span>
                  <p className="text-sm font-semibold text-[#2B1A12]">{row.title}</p>
                </div>
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold ${toneClass[row.status.tone]}`}>
                  {row.status.tone === 'locked' && <Lock size={10} />}
                  {row.status.label}
                </span>
              </div>
              <p className="mt-3 flex-1 text-[11px] leading-5 text-[#2B1A12]/70">{row.detail}</p>
              {isAdmin && row.canToggle && (
                <button
                  type="button"
                  disabled={saving || loading}
                  onClick={() => void save({
                    kelyani_card: row.id === 'kelyani_card' ? !channels.kelyani_card : channels.kelyani_card,
                    google_wallet: row.id === 'google_wallet' ? !channels.google_wallet : channels.google_wallet,
                    apple_wallet: row.id === 'apple_wallet' ? !channels.apple_wallet : channels.apple_wallet,
                  })}
                  className={`mt-3 rounded-xl border px-3 py-2 text-[11px] font-semibold transition disabled:opacity-40 ${active ? 'border-[#2B1A12]/[0.1] text-[#2B1A12]/85 hover:border-[#2B1A12]/25' : 'border-[#4A2C1D]/40 text-[#4A2C1D] hover:bg-[#4A2C1D]/10'}`}
                >
                  {active ? 'Désactiver' : 'Activer'}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {error && <p className="mt-3 text-xs text-red-700">{error}</p>}
    </div>
  );
}
