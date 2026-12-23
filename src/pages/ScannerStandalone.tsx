import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/userError';
import { Workspace } from '@/pages/SkinScanner';

const input = 'w-full rounded-xl border border-[#E6D9C4] bg-white px-3 py-3 text-base';
const button = 'w-full rounded-xl bg-[#4A2C1D] px-4 py-3 text-sm font-semibold text-[#FBF7F0] disabled:opacity-40';

type Access = { state: 'loading' | 'denied' | 'error' } | { state: 'ok'; id: string; name: string };

/** Scanner vendu seul : une adresse par institut (/scanner/<slug>), sans le reste de l'application. */
export default function ScannerStandalone() {
  const { slug = '' } = useParams();
  const { user, loading } = useAuth();
  const [access, setAccess] = useState<Access>({ state: 'loading' });

  useEffect(() => {
    let active = true;
    setAccess({ state: 'loading' });
    if (!user?.id) return () => { active = false; };
    void (async () => {
      const { data, error } = await supabase.rpc('get_my_establishments');
      if (error) return active && setAccess({ state: 'error' });
      const found = ((data ?? []) as { id: string; slug: string; name: string }[]).find((e) => e.slug === slug);
      if (!found) return active && setAccess({ state: 'denied' });
      const { data: setting, error: failed } = await supabase.from('skin_scanner_settings')
        .select('enabled').eq('establishment_id', found.id).maybeSingle();
      if (!active) return;
      if (failed) setAccess({ state: 'error' });
      else if (!setting?.enabled) setAccess({ state: 'denied' });
      else setAccess({ state: 'ok', id: found.id, name: found.name });
    })();
    return () => { active = false; };
  }, [user?.id, slug]);

  return (
    <div className="min-h-dvh bg-[#F4ECDF] px-4 py-[max(16px,env(safe-area-inset-top))] text-[#2B1A12]">
      <div className="mx-auto max-w-4xl">
        {loading || (user && access.state === 'loading') ? (
          <p className="py-24 text-center text-sm">Chargement…</p>
        ) : !user ? (
          <SignIn />
        ) : (
          <>
            <header className="mb-4 flex items-center justify-between gap-3">
              <p className="truncate font-display text-xl">{access.state === 'ok' ? access.name : 'Kelyani'}</p>
              <button type="button" onClick={() => void supabase.auth.signOut()} className="flex shrink-0 items-center gap-2 text-sm font-semibold">
                <LogOut size={16} /> Déconnexion
              </button>
            </header>
            {access.state === 'ok' ? (
              <Workspace key={access.id} establishmentId={access.id} />
            ) : (
              <p role="alert" className="rounded-2xl border border-[#E6D9C4] bg-[#FBF7F0] p-6 text-center text-sm">
                {access.state === 'error'
                  ? 'Impossible de vérifier l’accès. Vérifiez la connexion puis rechargez la page.'
                  : 'Ce compte n’a pas accès à ce scanner. Contactez Kelyani.'}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const { error: failed } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (failed) setError(friendlyError(failed, 'Email ou mot de passe incorrect.'));
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="mx-auto mt-16 max-w-sm space-y-3 rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] p-6">
      <h1 className="font-display text-2xl">Scanner de peau</h1>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <input className={input} type="email" required autoComplete="username" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className={input} type="password" required autoComplete="current-password" placeholder="Mot de passe" value={password} onChange={(e) => setPassword(e.target.value)} />
      <button type="submit" disabled={busy} className={button}>Se connecter</button>
    </form>
  );
}
