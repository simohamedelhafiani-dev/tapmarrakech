import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ArrowLeft, CheckCircle2, Coins, Gift, ReceiptText, Search, Smartphone, UserRound, X } from 'lucide-react';
import QrScanner from '@/components/QrScanner';
import PointsAdjust from '@/components/scanner/PointsAdjust';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/userError';
import { cardTheme } from '@/lib/cardTheme';

type ScannerContext = {
  establishment_id: string;
  establishment_name: string;
  establishment_logo_url: string | null;
};

type Customer = {
  customer_id: string;
  establishment_id: string;
  loyalty_number: string;
  first_name: string;
  last_name: string | null;
  phone: string;
  points_balance: number;
  stamps_balance?: number;
};

type PendingRewardClaim = {
  claim_token: string;
  establishment_id: string;
  customer_id: string;
  reward_name: string;
  reward_type: 'GIFT' | 'DISCOUNT';
  points_required: number;
  discount_percent: number | null;
  discount_max_amount: number | null;
  status: 'PENDING' | 'REDEEMED' | 'EXPIRED' | 'CANCELLED';
  expires_at: string;
};

type Settings = {
  points_per_currency: number;
  currency: string;
  enabled: boolean;
  program_type: string;
  stamp_goal: number;
};

export default function LoyaltyScanner() {
  const scannerToken = useMemo(
    () => new URLSearchParams(window.location.search).get('scanner') ?? '',
    []
  );

  const [context, setContext] = useState<ScannerContext | null>(null);
  const [settings, setSettings] = useState<Settings>({
    points_per_currency: 1,
    currency: 'MAD',
    enabled: true,
    program_type: 'POINTS',
    stamp_goal: 10,
  });
  const [theme, setTheme] = useState<CSSProperties>();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [manualSearch, setManualSearch] = useState('');
  const [manualMatches, setManualMatches] = useState<Customer[]>([]);
  const [amount, setAmount] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [pendingReward, setPendingReward] = useState<PendingRewardClaim | null>(null);
  const [rewardInvoiceAmount, setRewardInvoiceAmount] = useState('');
  const [rewardInvoiceNumber, setRewardInvoiceNumber] = useState('');
  const [redeemingReward, setRedeemingReward] = useState(false);
  const [discount, setDiscount] = useState<{ discount_percent: number; expires_at: string } | null>(null);
  const [discountAmount, setDiscountAmount] = useState('');
  const [applyingDiscount, setApplyingDiscount] = useState(false);

  // Live balances (stamps are not in the card/search results) and the unlocked discount.
  useEffect(() => {
    setDiscount(null);
    setDiscountAmount('');
    if (!customer || !scannerToken) return;
    let active = true;
    const customerId = customer.customer_id;
    void supabase.rpc('get_scanner_customer_status', { p_scanner_token: scannerToken, p_customer_id: customerId })
      .then(({ data, error }) => {
        if (!active || error) return;
        const row = Array.isArray(data) ? data[0] : data;
        if (!row) return;
        setCustomer(current => current && current.customer_id === customerId
          ? { ...current, points_balance: Number(row.points_balance ?? current.points_balance), stamps_balance: Number(row.stamps_balance ?? 0) }
          : current);
        if (row.discount_percent != null) setDiscount({ discount_percent: Number(row.discount_percent), expires_at: String(row.discount_expires_at) });
      });
    return () => { active = false; };
  }, [customer?.customer_id, scannerToken]);

  async function applyDiscount() {
    if (!customer || !discount) return;
    const invoiceAmount = Number(discountAmount);
    if (!Number.isFinite(invoiceAmount) || invoiceAmount <= 0) {
      setMessage('Saisissez le montant de la facture pour appliquer la réduction.');
      return;
    }
    setApplyingDiscount(true);
    setMessage('');
    const { data, error } = await supabase.rpc('redeem_loyalty_discount_by_scanner', {
      p_scanner_token: scannerToken,
      p_customer_id: customer.customer_id,
      p_invoice_amount: invoiceAmount,
      p_invoice_number: invoiceNumber.trim() || null,
    });
    setApplyingDiscount(false);
    if (error) {
      setMessage(friendlyError(error));
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    alert(`Réduction appliquée : -${Number(row?.discount_amount ?? 0).toFixed(2)} ${settings.currency}\nMontant à payer : ${Number(row?.amount_paid ?? 0).toFixed(2)} ${settings.currency}`);
    setDiscountAmount('');
    setMessage('Réduction enregistrée. Ajoutez les points de cet achat ci-dessous si besoin.');
  }

  useEffect(() => {
    if (!scannerToken) {
      setLoading(false);
      setMessage('Lien scanner invalide.');
      return;
    }

    window.localStorage.setItem('tapmarrakech:scanner-token', scannerToken);

    const load = async () => {
      const { data, error } = await supabase.rpc('get_public_scanner_context', {
        p_scanner_token: scannerToken,
      });
      const row = Array.isArray(data) ? data[0] : data;

      if (error || !row) {
        setMessage('Lien scanner invalide ou introuvable.');
        setLoading(false);
        return;
      }

      // Without a published card the scanner keeps its default colours.
      const { data: themeData } = await supabase.rpc('get_public_scanner_card_theme', {
        p_scanner_token: scannerToken,
      });
      const card = Array.isArray(themeData) ? themeData[0] : themeData;
      if (card) setTheme(cardTheme(String(card.template_id ?? ''), card.design_config));

      setContext(row as ScannerContext);

      const { data: settingsData, error: settingsError } =
        await supabase.rpc('get_public_scanner_settings', {
          p_scanner_token: scannerToken,
        });

      const settingsRow = Array.isArray(settingsData)
        ? settingsData[0]
        : settingsData;

      if (!settingsError && settingsRow) {
        setSettings({
          points_per_currency: Number(settingsRow.points_per_currency ?? 1),
          currency: settingsRow.currency ?? 'MAD',
          enabled: Boolean(settingsRow.enabled ?? true),
          program_type: settingsRow.program_type ?? 'POINTS',
          stamp_goal: Number(settingsRow.stamp_goal ?? 10),
        });
      }

      setLoading(false);
    };

    void load();
  }, [scannerToken]);

  useEffect(() => {
    const handleInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };

    window.addEventListener('beforeinstallprompt', handleInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleInstall);
  }, []);

  useEffect(() => {
    if (!context || !scannerToken) return;

    document.title = context.establishment_name + ' — Scanner fidélité';

    // On iPhone the home-screen icon keeps the page address only when there is no manifest.
    const isApple =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (isApple) {
      document.querySelector('link[rel="manifest"]')?.remove();
      return;
    }

    const scannerUrl =
      window.location.origin +
      '/employee?scanner=' +
      encodeURIComponent(scannerToken);

    const manifestUrl =
      '/api/loyalty-manifest?name=' +
      encodeURIComponent(context.establishment_name + ' — Scanner fidélité') +
      '&logo=' +
      encodeURIComponent(context.establishment_logo_url || '') +
      '&start_url=' +
      encodeURIComponent(scannerUrl);

    let manifest = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;

    if (!manifest) {
      manifest = document.createElement('link');
      manifest.rel = 'manifest';
      document.head.appendChild(manifest);
    }

    manifest.href = manifestUrl;

    return () => {
      document.querySelector('link[rel="manifest"]')?.remove();
    };
  }, [context, scannerToken]);

  async function installScanner() {
    if (installPrompt) {
      installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice?.outcome === 'accepted') setInstallPrompt(null);
      return;
    }

    alert(
      /iPhone|iPad|iPod/i.test(navigator.userAgent)
        ? 'Sur iPhone : Safari → Partager → Sur l’écran d’accueil.'
        : 'Sur Android : Chrome → menu ⋮ → Ajouter à l’écran d’accueil / Installer.'
    );
  }

  async function loadCustomerFromCard(rawValue: string) {
    const value = rawValue.trim();
    if (!value) return;

    let token = value;
    let isRewardClaim = false;

    try {
      const url = new URL(value);
      const parts = url.pathname.split('/').filter(Boolean);

      if (parts[0] === 'loyalty' && parts[1] === 'join') {
        await loadCustomerByNumber(url.searchParams.get('n')?.trim() ?? '');
        return;
      }

      if (parts[0] === 'loyalty' && parts[1] === 'stamp-reward' && parts[2]) {
        setSearching(true);
        const { data, error } = await supabase.rpc('get_public_loyalty_stamp_reward_claim', { p_claim_token: parts[2] });
        setSearching(false);
        const row = Array.isArray(data) ? data[0] : data;
        if (error || !row || row.establishment_id !== context?.establishment_id) {
          setMessage('QR cadeau invalide ou expiré.');
          return;
        }
        setPendingReward({
          claim_token: row.claim_token,
          establishment_id: row.establishment_id,
          customer_id: row.customer_id,
          reward_name: row.reward_name,
          reward_type: 'GIFT',
          points_required: 0,
          discount_percent: null,
          discount_max_amount: null,
          status: row.status,
          expires_at: row.expires_at,
        });
        setRewardInvoiceAmount('');
        setRewardInvoiceNumber('');
        setShowScanner(false);
        return;
      } else if (parts[0] === 'loyalty' && parts[1] === 'reward' && parts[2]) {
        token = parts[2];
        isRewardClaim = true;
      } else if (parts[0] === 'loyalty' && parts[1]) {
        token = parts[1];
      }
    } catch {
      // Raw UUID tokens are also accepted.
    }

    if (isRewardClaim) {
      setSearching(true);
      setMessage('');

      const { data, error } = await supabase.rpc('get_public_loyalty_reward_claim', {
        p_claim_token: token,
      });

      setSearching(false);

      const row = Array.isArray(data) ? data[0] : data;

      if (error || !row) {
        setMessage('QR de récompense invalide.');
        return;
      }

      if (row.establishment_id !== context?.establishment_id) {
        setMessage('Cette récompense appartient à un autre établissement.');
        return;
      }

      setPendingReward(row as PendingRewardClaim);
      setRewardInvoiceAmount('');
      setRewardInvoiceNumber('');
      setShowScanner(false);
      return;
    }

    setSearching(true);
    setMessage('');

    const { data, error } = await supabase.rpc('get_public_loyalty_card', {
      p_access_token: token,
    });

    const row = Array.isArray(data) ? data[0] : data;

    setSearching(false);

    if (error || !row) {
      setMessage('Carte inconnue. Scannez le QR de la carte client.');
      return;
    }

    if (row.establishment_id !== context?.establishment_id) {
      setMessage('Cette carte appartient à un autre établissement.');
      return;
    }

    setCustomer({
      customer_id: row.customer_id,
      establishment_id: row.establishment_id,
      loyalty_number: row.loyalty_number,
      first_name: row.first_name,
      last_name: row.last_name,
      phone: row.phone ?? '',
      points_balance: Number(row.points_balance ?? 0),
      stamps_balance: Number(row.stamps_balance ?? 0),
    });

    setAmount('');
    setInvoiceNumber('');
    setShowScanner(false);

  }

  // Card QR: the search is limited to the customers of this scanner's business.
  async function loadCustomerByNumber(loyaltyNumber: string) {
    if (!loyaltyNumber) {
      setMessage('Ce QR sert à s’inscrire. Scannez le QR de la carte client.');
      return;
    }
    setSearching(true);
    setMessage('');
    const { data, error } = await supabase.rpc('search_public_scanner_customers', {
      p_scanner_token: scannerToken,
      p_query: loyaltyNumber,
    });
    setSearching(false);
    const row = ((data ?? []) as Customer[]).find(item => item.loyalty_number === loyaltyNumber);
    if (error || !row) {
      setMessage('Carte inconnue dans cet établissement.');
      return;
    }
    setCustomer({ ...row, phone: row.phone ?? '', points_balance: Number(row.points_balance ?? 0), stamps_balance: 0 });
    setAmount('');
    setInvoiceNumber('');
    setShowScanner(false);
  }

  async function redeemPendingReward() {
    if (!pendingReward) return;

    const invoiceAmount = rewardInvoiceAmount.trim() ? Number(rewardInvoiceAmount) : null;

    if (pendingReward.reward_type === 'DISCOUNT' && (!invoiceAmount || invoiceAmount <= 0)) {
      setMessage('Le montant de la facture est obligatoire pour appliquer la réduction.');
      return;
    }

    setRedeemingReward(true);
    setMessage('');

    const isStampReward = pendingReward.points_required === 0 && pendingReward.reward_type === 'GIFT';
    const { data, error } = isStampReward
      ? await supabase.rpc('redeem_public_loyalty_stamp_reward_claim', {
          p_scanner_token: scannerToken,
          p_claim_token: pendingReward.claim_token,
        })
      : await supabase.rpc('redeem_loyalty_reward_claim', {
          p_scanner_token: scannerToken,
          p_claim_token: pendingReward.claim_token,
          p_invoice_amount: invoiceAmount,
          p_invoice_number: rewardInvoiceNumber.trim() || null,
        });

    setRedeemingReward(false);

    if (error) {
      setMessage(friendlyError(error));
      return;
    }

    const result = Array.isArray(data) ? data[0] : data;
    const discountAmount = Number(result?.discount_amount ?? 0);
    const finalAmount = result?.final_amount == null ? null : Number(result.final_amount);
    const newBalance = isStampReward
      ? Number(result?.new_stamps_balance ?? 0)
      : Number(result?.new_points_balance ?? 0);

    setPendingReward(null);
    setRewardInvoiceAmount('');
    setRewardInvoiceNumber('');

    if (isStampReward) {
      alert(`Cadeau validé !\\n\\n${pendingReward.reward_name}\\nNouveau solde : ${newBalance} tampons.`);
    } else if (pendingReward.reward_type === 'DISCOUNT') {
      alert(
        `Réduction appliquée !\\n\\n${pendingReward.reward_name}\\n-${discountAmount.toFixed(2)} MAD\\nMontant final : ${finalAmount?.toFixed(2) ?? '0.00'} MAD\\n\\nNouveau solde : ${newBalance} points.`
      );
    } else {
      alert(
        `Récompense validée !\\n\\n${pendingReward.reward_name}\\n${pendingReward.points_required} points utilisés.\\nNouveau solde : ${newBalance} points.`
      );
    }
  }


  async function searchCustomer(query = manualSearch) {
    const value = query.trim();

    if (value.length < 2) {
      setManualMatches([]);
      return;
    }

    setSearching(true);
    setMessage('');

    const { data, error } = await supabase.rpc('search_public_scanner_customers', {
      p_scanner_token: scannerToken,
      p_query: value,
    });

    setSearching(false);

    if (error) {
      setManualMatches([]);
      setMessage(friendlyError(error));
      return;
    }

    setManualMatches((data ?? []) as Customer[]);
  }


  async function addStamp() {
    if (!customer || !context) return;
    if (!settings.enabled || settings.program_type !== 'STAMP') {
      setMessage('Le programme à tampons n’est pas actif.');
      return;
    }
    setSaving(true);
    setMessage('');
    const { data, error } = await supabase.rpc('add_loyalty_stamp_by_scanner', {
      p_scanner_token: scannerToken,
      p_customer_id: customer.customer_id,
    });
    setSaving(false);
    if (error) {
      setMessage(friendlyError(error));
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    const balance = Number(row?.stamps_balance ?? (customer.stamps_balance ?? 0) + 1);
    setCustomer({ ...customer, stamps_balance: balance });
    alert(row?.reward_ready
      ? `+1 tampon. Cadeau débloqué : ${row.reward_name || 'votre récompense'} !`
      : `+1 tampon. Solde : ${balance}/${settings.stamp_goal} tampons.`);
  }

  async function addPoints() {
    if (!customer || !context) return;

    const purchaseAmount = Number(amount);

    if (!settings.enabled) {
      setMessage('Le programme fidélité est désactivé pour cet établissement.');
      return;
    }

    if (!Number.isFinite(purchaseAmount) || purchaseAmount <= 0) {
      setMessage('Veuillez saisir un montant valide.');
      return;
    }

    const points = Math.floor(
      purchaseAmount * Number(settings.points_per_currency)
    );

    if (points <= 0) {
      setMessage('Le montant est trop faible pour générer des points.');
      return;
    }

    setSaving(true);
    setMessage('');

    const { data, error } = await supabase.rpc('add_loyalty_points_by_scanner', {
      p_scanner_token: scannerToken,
      p_customer_id: customer.customer_id,
      p_amount: purchaseAmount,
      p_invoice_number: invoiceNumber.trim() || null,
      p_description: `Achat de ${purchaseAmount.toFixed(2)} ${settings.currency}`,
    });

    setSaving(false);

    if (error) {
      setMessage(friendlyError(error));
      return;
    }

    const newBalance = Number(data ?? customer.points_balance + points);

    alert(`+${points} points ajoutés. Nouveau solde : ${newBalance} points.`);

    setCustomer({
      ...customer,
      points_balance: newBalance,
    });
    setAmount('');
    setInvoiceNumber('');
    setMessage('Opération enregistrée.');
  }

  if (loading) {
    return (
      <div className="min-h-[100dvh] grid place-items-center bg-[rgb(var(--sc-bg,244_235_221))]">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-2xl border border-[rgb(var(--sc-accent,74_44_29)/0.2)] bg-[rgb(var(--sc-surface,251_247_240))]"><div className="h-6 w-6 animate-spin rounded-full border-2 border-[rgb(var(--sc-accent,74_44_29))] border-t-transparent" /></div>
          <p className="text-xs font-semibold text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Chargement du scanner…</p>
        </div>
      </div>
    );
  }

  if (!context) {
    return (
      <div className="min-h-[100dvh] grid place-items-center bg-[rgb(var(--sc-bg,244_235_221))] px-5">
        <div className="w-full max-w-md rounded-[28px] border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-surface,251_247_240))] p-7 text-center shadow-2xl">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[rgb(var(--sc-accent,74_44_29)/0.1)] text-[rgb(var(--sc-accent,74_44_29))]"><Coins size={24} /></div>
          <p className="mt-5 text-xs font-bold uppercase tracking-[.22em] text-[rgb(var(--sc-accent,74_44_29))]">KELYANI · Scanner</p>
          <h1 className="mt-2 font-display text-2xl text-[rgb(var(--sc-ink,43_26_18))]">Scanner indisponible</h1>
          <p className="mt-3 text-sm leading-6 text-[rgb(var(--sc-ink,43_26_18)/0.7)]">{message}</p>
        </div>
      </div>
    );
  }

  const discountPreview = discount && Number(discountAmount) > 0
    ? { saved: Math.round(Number(discountAmount) * discount.discount_percent) / 100, }
    : null;
  const discountPanel = discount ? (
    <div className="mb-3 rounded-[28px] border border-[rgb(var(--sc-accent,74_44_29)/0.35)] bg-[rgb(var(--sc-accent,74_44_29)/.06)] p-5 shadow-2xl">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.18em] text-[rgb(var(--sc-accent,74_44_29))]">Réduction fidélité débloquée</p>
          <p className="mt-1 text-2xl font-semibold text-[rgb(var(--sc-ink,43_26_18))]">-{discount.discount_percent}%</p>
        </div>
        <p className="text-right text-xs leading-4 text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Valable jusqu’au<br />{new Date(discount.expires_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</p>
      </div>
      <label className="mt-4 block text-xs font-bold uppercase tracking-[.12em] text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Montant de la facture · {settings.currency}
        <input type="number" min="0" step="0.01" value={discountAmount} onChange={e => setDiscountAmount(e.target.value)} placeholder="250" className="mt-2 h-12 w-full rounded-2xl border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-bg,244_235_221))] px-4 text-base font-semibold text-[rgb(var(--sc-ink,43_26_18))] outline-none placeholder:text-[rgb(var(--sc-ink,43_26_18)/0.6)] focus:border-[rgb(var(--sc-accent,74_44_29)/0.45)]" />
      </label>
      {discountPreview && (
        <div className="mt-3 flex items-center justify-between rounded-2xl border border-[rgb(var(--sc-ink,43_26_18)/0.1)] bg-[rgb(var(--sc-bg,244_235_221))] px-4 py-3 text-xs">
          <span className="text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Remise {discountPreview.saved.toFixed(2)} {settings.currency}</span>
          <strong className="text-sm text-[rgb(var(--sc-accent,74_44_29))]">À payer : {Math.max(0, Number(discountAmount) - discountPreview.saved).toFixed(2)} {settings.currency}</strong>
        </div>
      )}
      <button type="button" disabled={applyingDiscount} onClick={() => void applyDiscount()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[rgb(var(--sc-accent,74_44_29))] py-3.5 text-sm font-bold text-[rgb(var(--sc-on-accent,251_247_240))] disabled:opacity-50">
        <Gift size={17} /> {applyingDiscount ? 'Application…' : 'Appliquer la réduction'}
      </button>
    </div>
  ) : null;

  const resetCustomer = () => {
    setCustomer(null); setManualSearch(''); setManualMatches([]); setAmount(''); setInvoiceNumber(''); setMessage('');
  };

  return (
    <div style={theme} className="min-h-[100dvh] w-full bg-[rgb(var(--sc-bg,244_235_221))] text-[rgb(var(--sc-ink,43_26_18))]">
      <div className="mx-auto min-h-[100dvh] w-full max-w-lg px-3 pb-6 pt-3 sm:px-5 sm:pt-5">
        <header className="overflow-hidden rounded-[28px] border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-surface,251_247_240))] shadow-2xl">
          <div className="relative overflow-hidden bg-[linear-gradient(135deg,rgb(var(--sc-bg,244_235_221)),rgb(var(--sc-bg-end,244_235_221)))] p-5 sm:p-6">
            <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full border border-[rgb(var(--sc-accent,74_44_29)/0.1)]" />
            <div className="relative flex items-center gap-3.5">
              {context.establishment_logo_url ? <img src={context.establishment_logo_url} alt={context.establishment_name} className="h-12 w-12 shrink-0 rounded-2xl border border-[rgb(var(--sc-accent,74_44_29)/0.2)] bg-white object-contain p-1.5" /> : <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-[rgb(var(--sc-accent,74_44_29)/0.2)] bg-[rgb(var(--sc-accent,74_44_29)/0.1)] text-[rgb(var(--sc-accent,74_44_29))]"><Coins size={21} /></div>}
              <div className="min-w-0 flex-1"><p className="text-xs font-bold uppercase tracking-[.22em] text-[rgb(var(--sc-accent,74_44_29))]">KELYANI · Fidélité</p><h1 className="mt-1 truncate text-base font-semibold text-[rgb(var(--sc-ink,43_26_18))] sm:text-lg">{context.establishment_name}</h1><p className="mt-1 text-xs text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Espace équipe · Scanner</p></div>
              <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-[rgb(var(--sc-accent,74_44_29)/0.15)] bg-[rgb(var(--sc-accent,74_44_29)/0.05)] px-2.5 py-1.5 text-xs font-bold text-[rgb(var(--sc-accent,74_44_29))] sm:flex"><span className="h-1.5 w-1.5 rounded-full bg-[rgb(var(--sc-accent,74_44_29))]" /> Actif</span>
            </div>
          </div>
          <div className="grid grid-cols-2 border-t border-[rgb(var(--sc-line,230_217_196))]">
            <div className="px-4 py-3.5"><p className="text-xs font-bold uppercase tracking-[.18em] text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Programme</p><p className="mt-1 text-xs font-semibold text-[rgb(var(--sc-ink,43_26_18)/0.85)]">{settings.program_type === 'STAMP' ? 'Tampons' : 'Points'}</p></div>
            <div className="border-l border-[rgb(var(--sc-line,230_217_196))] px-4 py-3.5"><p className="text-xs font-bold uppercase tracking-[.18em] text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Statut</p><p className="mt-1 text-xs font-semibold text-[rgb(var(--sc-accent,74_44_29))]">{settings.enabled ? 'Programme actif' : 'Programme inactif'}</p></div>
          </div>
        </header>
        {!window.matchMedia('(display-mode: standalone)').matches && !(navigator as Navigator & { standalone?: boolean }).standalone && <button onClick={installScanner} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-[rgb(var(--sc-accent,74_44_29)/0.2)] bg-[rgb(var(--sc-surface,251_247_240))] px-4 py-3 text-xs font-bold uppercase tracking-[.12em] text-[rgb(var(--sc-accent,74_44_29))]"><Smartphone size={15} /> Installer le scanner</button>}
        {message && <div className="mt-3 flex items-start gap-3 rounded-2xl border border-[rgb(var(--sc-accent,74_44_29)/0.15)] bg-[rgb(var(--sc-accent,74_44_29)/0.05)] px-4 py-3 text-xs leading-5 text-[rgb(var(--sc-ink,43_26_18)/0.85)]"><span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[rgb(var(--sc-accent,74_44_29))]" /><span>{message}</span></div>}
        <main className="mt-3">
          {!customer ? (
            <section className="rounded-[28px] border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-surface,251_247_240))] p-4 shadow-2xl sm:p-5">
              <p className="text-xs font-bold uppercase tracking-[.22em] text-[rgb(var(--sc-accent,74_44_29))]">Point de vente</p><h2 className="mt-1 text-xl font-semibold text-[rgb(var(--sc-ink,43_26_18))]">Identifier un client</h2><p className="mt-1 text-xs leading-5 text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Scannez sa carte ou recherchez son numéro fidélité.</p>
              <button type="button" onClick={() => { setShowScanner(true); setMessage(''); }} className="group relative mt-5 flex min-h-[170px] w-full flex-col items-center justify-center overflow-hidden rounded-[24px] border border-[rgb(var(--sc-accent,74_44_29)/0.25)] bg-[rgb(var(--sc-accent,74_44_29)/.06)] text-center transition hover:border-[rgb(var(--sc-accent,74_44_29)/0.45)] active:scale-[.99]">
                <div className="pointer-events-none absolute inset-5 rounded-[20px] border border-dashed border-[rgb(var(--sc-accent,74_44_29)/0.2)]" /><div className="relative grid h-14 w-14 place-items-center rounded-2xl bg-[rgb(var(--sc-accent,74_44_29))] text-[rgb(var(--sc-on-accent,251_247_240))]"><Search size={24} /></div><span className="relative mt-4 text-sm font-bold text-[rgb(var(--sc-ink,43_26_18))]">Scanner la carte</span><span className="relative mt-1 text-xs text-[rgb(var(--sc-ink,43_26_18)/0.7)]">QR client ou QR récompense</span>
              </button>
              <div className="my-5 flex items-center gap-3"><span className="h-px flex-1 bg-[rgb(var(--sc-line,230_217_196))]" /><span className="text-xs font-bold uppercase tracking-[.18em] text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Recherche manuelle</span><span className="h-px flex-1 bg-[rgb(var(--sc-line,230_217_196))]" /></div>
              <div className="relative"><UserRound size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[rgb(var(--sc-ink,43_26_18)/0.5)]" /><input value={manualSearch} onChange={e => { setManualSearch(e.target.value); if (e.target.value.trim().length >= 2) void searchCustomer(e.target.value); else setManualMatches([]); }} placeholder="Nom, téléphone ou N° fidélité" className="h-12 w-full rounded-2xl border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-bg,244_235_221))] pl-10 pr-4 text-sm text-[rgb(var(--sc-ink,43_26_18))] outline-none placeholder:text-[rgb(var(--sc-ink,43_26_18)/0.6)] focus:border-[rgb(var(--sc-accent,74_44_29)/0.45)]" /></div>
              {manualMatches.length > 0 && <div className="mt-2 overflow-hidden rounded-2xl border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-bg,244_235_221))]">{manualMatches.map(item => <button key={item.customer_id} type="button" onClick={() => { setCustomer(item); setManualSearch(''); setManualMatches([]); }} className="flex w-full items-center gap-3 border-b border-[rgb(var(--sc-line,230_217_196))] px-4 py-3.5 text-left last:border-0 hover:bg-[rgb(var(--sc-surface,251_247_240))]"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[rgb(var(--sc-accent,74_44_29)/0.1)] text-[rgb(var(--sc-accent,74_44_29))]"><UserRound size={15} /></div><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-[rgb(var(--sc-ink,43_26_18))]">{item.first_name} {item.last_name ?? ''}</span><span className="block truncate text-xs text-[rgb(var(--sc-ink,43_26_18)/0.7)]">{item.loyalty_number} · {item.phone}</span></span><span className="text-xs font-bold text-[rgb(var(--sc-accent,74_44_29))]">{item.points_balance} pts</span></button>)}</div>}
            </section>
          ) : (
            <section className="space-y-3">
              <div className="rounded-[28px] border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-surface,251_247_240))] p-5 shadow-2xl">
                <div className="flex items-start gap-3"><div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[rgb(var(--sc-accent,74_44_29)/0.1)] text-[rgb(var(--sc-accent,74_44_29))]"><UserRound size={21} /></div><div className="min-w-0 flex-1"><p className="text-xs font-bold uppercase tracking-[.18em] text-[rgb(var(--sc-accent,74_44_29))]">Client identifié</p><h2 className="mt-1 truncate text-xl font-semibold text-[rgb(var(--sc-ink,43_26_18))]">{customer.first_name} {customer.last_name ?? ''}</h2><p className="mt-1 truncate text-xs text-[rgb(var(--sc-ink,43_26_18)/0.7)]">{customer.phone || 'Téléphone non renseigné'} · {customer.loyalty_number}</p></div><button type="button" onClick={resetCustomer} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[rgb(var(--sc-line,230_217_196))] text-[rgb(var(--sc-ink,43_26_18)/0.7)] hover:text-[rgb(var(--sc-ink,43_26_18))]"><X size={16} /></button></div>
                <div className="mt-5 grid grid-cols-2 gap-2"><div className="rounded-2xl border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-bg,244_235_221))] p-3.5"><p className="text-xs font-bold uppercase tracking-[.15em] text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Points</p><p className="mt-1 text-xl font-semibold text-[rgb(var(--sc-accent,74_44_29))]">{customer.points_balance.toLocaleString('fr-FR')}</p></div><div className="rounded-2xl border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-bg,244_235_221))] p-3.5"><p className="text-xs font-bold uppercase tracking-[.15em] text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Tampons</p><p className="mt-1 text-xl font-semibold text-[rgb(var(--sc-ink,43_26_18))]">{customer.stamps_balance ?? 0}{settings.program_type === 'STAMP' ? ' / ' + settings.stamp_goal : ''}</p></div></div>
              </div>
              {settings.program_type === 'STAMP' ? (
                <div className="rounded-[28px] border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-surface,251_247_240))] p-5 shadow-2xl"><p className="text-xs font-bold uppercase tracking-[.18em] text-[rgb(var(--sc-accent,74_44_29))]">Programme à tampons</p><div className="mt-4 rounded-2xl bg-[rgb(var(--sc-accent,74_44_29)/.06)] p-5 text-center"><p className="font-display text-4xl text-[rgb(var(--sc-accent,74_44_29))]">{customer.stamps_balance ?? 0}<span className="text-xl text-[rgb(var(--sc-ink,43_26_18)/0.7)]"> / {settings.stamp_goal}</span></p><p className="mt-2 text-xs text-[rgb(var(--sc-ink,43_26_18)/0.7)]">1 tampon sera ajouté à cette visite.</p></div><button disabled={saving} onClick={() => void addStamp()} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[rgb(var(--sc-accent,74_44_29))] py-4 text-sm font-bold text-[rgb(var(--sc-on-accent,251_247_240))] disabled:opacity-50"><CheckCircle2 size={18} /> {saving ? 'Enregistrement…' : 'Ajouter 1 tampon'}</button><button disabled={saving} onClick={resetCustomer} className="mt-2 flex w-full items-center justify-center gap-2 py-3 text-xs font-bold uppercase tracking-[.12em] text-[rgb(var(--sc-ink,43_26_18)/0.7)]"><ArrowLeft size={14} /> Changer de client</button></div>
              ) : (
                <>{discountPanel}<div className="rounded-[28px] border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-surface,251_247_240))] p-5 shadow-2xl"><div className="flex items-center gap-2"><ReceiptText size={16} className="text-[rgb(var(--sc-accent,74_44_29))]" /><p className="text-xs font-bold uppercase tracking-[.18em] text-[rgb(var(--sc-accent,74_44_29))]">Nouvelle visite</p></div><label className="mt-5 block text-xs font-bold uppercase tracking-[.12em] text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Montant de l’achat · {settings.currency === 'MAD' ? 'DH' : settings.currency}<input autoFocus type="number" min="0" step="0.01" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="500" className="mt-2 h-14 w-full rounded-2xl border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-bg,244_235_221))] px-4 text-lg font-semibold text-[rgb(var(--sc-ink,43_26_18))] outline-none placeholder:text-[rgb(var(--sc-ink,43_26_18)/0.6)] focus:border-[rgb(var(--sc-accent,74_44_29)/0.45)]" /></label><label className="mt-4 block text-xs font-bold uppercase tracking-[.12em] text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Numéro de facture <span className="font-normal normal-case tracking-normal text-[rgb(var(--sc-ink,43_26_18)/0.7)]">(optionnel)</span><input value={invoiceNumber} onChange={e => setInvoiceNumber(e.target.value)} placeholder="FAC-2026-001" className="mt-2 h-12 w-full rounded-2xl border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-bg,244_235_221))] px-4 text-sm text-[rgb(var(--sc-ink,43_26_18))] outline-none placeholder:text-[rgb(var(--sc-ink,43_26_18)/0.6)] focus:border-[rgb(var(--sc-accent,74_44_29)/0.45)]" /></label>{amount && Number(amount) > 0 && <div className="mt-4 flex items-center justify-between rounded-2xl border border-[rgb(var(--sc-accent,74_44_29)/0.15)] bg-[rgb(var(--sc-accent,74_44_29)/.05)] px-4 py-3"><span className="text-xs text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Points générés</span><strong className="text-sm text-[rgb(var(--sc-accent,74_44_29))]">+{Math.floor(Number(amount) * Number(settings.points_per_currency))} pts</strong></div>}<button disabled={saving} onClick={addPoints} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[rgb(var(--sc-accent,74_44_29))] py-4 text-sm font-bold text-[rgb(var(--sc-on-accent,251_247_240))] disabled:opacity-50"><CheckCircle2 size={18} /> {saving ? 'Enregistrement…' : Number(amount) > 0 ? `Ajouter +${Math.floor(Number(amount) * Number(settings.points_per_currency))} points` : 'Ajouter les points'}</button><button disabled={saving} onClick={resetCustomer} className="mt-2 flex w-full items-center justify-center gap-2 py-3 text-xs font-bold uppercase tracking-[.12em] text-[rgb(var(--sc-ink,43_26_18)/0.7)]"><ArrowLeft size={14} /> Changer de client</button></div><PointsAdjust key={customer.customer_id} scannerToken={scannerToken} customerId={customer.customer_id} balance={customer.points_balance} onChanged={balance => setCustomer(current => current && { ...current, points_balance: balance })} /></>
              )}
            </section>
          )}
        </main>
        {showScanner && <div className="fixed inset-0 z-50 bg-[rgb(var(--sc-bg,244_235_221)/0.9)] p-3 backdrop-blur-md sm:p-5"><div className="mx-auto flex h-full w-full max-w-lg items-center justify-center"><div className="w-full overflow-hidden rounded-[28px] border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-surface,251_247_240))] shadow-2xl"><div className="flex items-center justify-between border-b border-[rgb(var(--sc-line,230_217_196))] px-4 py-4 sm:px-5"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-[rgb(var(--sc-accent,74_44_29))]">Lecture QR</p><h2 className="mt-1 text-lg font-semibold text-[rgb(var(--sc-ink,43_26_18))]">Scanner la carte</h2></div><button type="button" onClick={() => setShowScanner(false)} className="grid h-9 w-9 place-items-center rounded-xl border border-[rgb(var(--sc-line,230_217_196))] text-[rgb(var(--sc-ink,43_26_18)/0.7)]"><X size={17} /></button></div><div className="p-3 sm:p-5"><div className="overflow-hidden rounded-2xl bg-black"><QrScanner onScan={loadCustomerFromCard} onClose={() => setShowScanner(false)} /></div><p className="mt-3 text-center text-xs leading-5 text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Cadrez le QR de la carte client ou celui d’une récompense.</p>{searching && <p className="mt-2 text-center text-xs font-semibold text-[rgb(var(--sc-accent,74_44_29))]">Lecture en cours…</p>}</div></div></div></div>}
        {pendingReward && <div className="fixed inset-0 z-[60] grid place-items-center bg-[rgb(var(--sc-bg,244_235_221)/0.9)] p-3 backdrop-blur-md sm:p-5"><div className="w-full max-w-md rounded-[28px] border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-surface,251_247_240))] p-5 shadow-2xl sm:p-6"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-[rgb(var(--sc-accent,74_44_29))]">Récompense</p><h2 className="mt-1 text-2xl font-semibold text-[rgb(var(--sc-ink,43_26_18))]">{pendingReward.reward_name}</h2></div><button type="button" onClick={() => setPendingReward(null)} disabled={redeemingReward} className="grid h-9 w-9 place-items-center rounded-xl border border-[rgb(var(--sc-line,230_217_196))] text-[rgb(var(--sc-ink,43_26_18)/0.7)]"><X size={16} /></button></div><div className="mt-5 rounded-2xl border border-[rgb(var(--sc-accent,74_44_29)/0.15)] bg-[rgb(var(--sc-accent,74_44_29)/.05)] p-4"><div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[rgb(var(--sc-accent,74_44_29)/0.1)] text-[rgb(var(--sc-accent,74_44_29))]"><Gift size={18} /></div><div><p className="text-sm font-semibold text-[rgb(var(--sc-ink,43_26_18))]">{pendingReward.reward_type === 'DISCOUNT' ? 'Réduction de ' + pendingReward.discount_percent + '%' : 'Récompense à valider'}</p><p className="mt-1 text-xs leading-5 text-[rgb(var(--sc-ink,43_26_18)/0.7)]">{pendingReward.points_required > 0 ? pendingReward.points_required + ' points seront déduits du compte client.' : 'Le cadeau sera validé et les tampons seront remis à zéro.'}</p></div></div>{pendingReward.discount_max_amount && <p className="mt-3 text-xs font-semibold text-[rgb(var(--sc-accent,74_44_29))]">Plafond de réduction : {pendingReward.discount_max_amount} MAD</p>}</div>{pendingReward.reward_type === 'DISCOUNT' && <label className="mt-4 block text-xs font-bold uppercase tracking-[.12em] text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Montant de la facture · MAD<input autoFocus type="number" min="0" step="0.01" value={rewardInvoiceAmount} onChange={e => setRewardInvoiceAmount(e.target.value)} placeholder="500" className="mt-2 h-13 w-full rounded-2xl border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-bg,244_235_221))] px-4 text-lg font-semibold text-[rgb(var(--sc-ink,43_26_18))] outline-none placeholder:text-[rgb(var(--sc-ink,43_26_18)/0.6)] focus:border-[rgb(var(--sc-accent,74_44_29)/0.45)]" />{rewardInvoiceAmount && Number(rewardInvoiceAmount) > 0 && <span className="mt-2 block rounded-xl bg-[rgb(var(--sc-accent,74_44_29)/.05)] px-3 py-2 text-xs text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Réduction estimée : <strong className="text-[rgb(var(--sc-accent,74_44_29))]">{Math.min(Number(rewardInvoiceAmount) * Number(pendingReward.discount_percent ?? 0) / 100, pendingReward.discount_max_amount ?? Number.POSITIVE_INFINITY).toFixed(2)} MAD</strong></span>}</label>}{pendingReward.points_required > 0 && <label className="mt-4 block text-xs font-bold uppercase tracking-[.12em] text-[rgb(var(--sc-ink,43_26_18)/0.7)]">Numéro de facture <span className="font-normal normal-case tracking-normal text-[rgb(var(--sc-ink,43_26_18)/0.7)]">(optionnel)</span><input value={rewardInvoiceNumber} onChange={e => setRewardInvoiceNumber(e.target.value)} placeholder="FAC-2026-001" className="mt-2 h-12 w-full rounded-2xl border border-[rgb(var(--sc-line,230_217_196))] bg-[rgb(var(--sc-bg,244_235_221))] px-4 text-sm text-[rgb(var(--sc-ink,43_26_18))] outline-none placeholder:text-[rgb(var(--sc-ink,43_26_18)/0.6)] focus:border-[rgb(var(--sc-accent,74_44_29)/0.45)]" /></label>}<button type="button" disabled={redeemingReward} onClick={() => void redeemPendingReward()} className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[rgb(var(--sc-accent,74_44_29))] py-4 text-sm font-bold text-[rgb(var(--sc-on-accent,251_247_240))] disabled:opacity-50"><CheckCircle2 size={18} /> {redeemingReward ? 'Validation…' : pendingReward.points_required > 0 ? 'Appliquer et déduire les points' : 'Valider le cadeau'}</button></div></div>}
        <p className="pb-2 pt-5 text-center text-xs font-semibold uppercase tracking-[.18em] text-[rgb(var(--sc-ink,43_26_18)/0.7)]">KELYANI · Scanner fidélité</p>
      </div>
    </div>
  );
}