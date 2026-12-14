import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, MessageCircle, Plus, Settings2, Sparkles, Users, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import {
  addDays,
  DEFAULT_AGENDA_TIMEZONE,
  formatDayLabel,
  localToDate,
  startOfWeek,
  toLocalDate,
  toLocalTime,
} from '@/lib/agendaTime';

// Native Kelyani agenda. Reserved to the establishment responsible: the data is
// protected by RLS (can_manage_agenda), platform admins have no access.

type Establishment = { id: string; name?: string };
type Status = 'pending' | 'confirmed' | 'cancelled' | 'completed' | 'no_show';
type Tab = 'planning' | 'services' | 'resources' | 'settings';
type WeeklyHours = Record<string, Array<[string, string]>>;

type Settings = {
  enabled: boolean;
  timezone: string;
  weekly_hours: WeeklyHours;
  slot_step_minutes: number;
  min_notice_minutes: number;
  max_days_ahead: number;
  ai_booking_enabled: boolean;
  ai_booking_mode: 'request' | 'confirm';
};

type Service = {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  buffer_minutes: number;
  price_mad: number | null;
  bookable_by_ai: boolean;
  active: boolean;
  display_order: number;
};

type Resource = { id: string; name: string; kind: 'staff' | 'room'; active: boolean; display_order: number };

type Appointment = {
  id: string;
  resource_id: string;
  service_id: string | null;
  service_name: string;
  customer_name: string;
  customer_phone: string | null;
  note: string | null;
  starts_at: string;
  ends_at: string;
  status: Status;
  source: 'manual' | 'whatsapp_ai';
};

type Draft = {
  id: string | null;
  serviceId: string;
  serviceName: string;
  resourceId: string;
  date: string;
  time: string;
  duration: number;
  customerName: string;
  customerPhone: string;
  note: string;
  status: Status;
};

const DAYS: Array<{ key: string; label: string }> = [
  { key: '1', label: 'Lundi' }, { key: '2', label: 'Mardi' }, { key: '3', label: 'Mercredi' }, { key: '4', label: 'Jeudi' },
  { key: '5', label: 'Vendredi' }, { key: '6', label: 'Samedi' }, { key: '7', label: 'Dimanche' },
];

const DEFAULT_SETTINGS: Settings = {
  enabled: false,
  timezone: DEFAULT_AGENDA_TIMEZONE,
  weekly_hours: {
    '1': [['10:00', '20:00']], '2': [['10:00', '20:00']], '3': [['10:00', '20:00']], '4': [['10:00', '20:00']],
    '5': [['10:00', '20:00']], '6': [['10:00', '20:00']], '7': [],
  },
  slot_step_minutes: 30,
  min_notice_minutes: 120,
  max_days_ahead: 30,
  ai_booking_enabled: false,
  ai_booking_mode: 'request',
};

const STATUS_LABELS: Record<Status, string> = {
  pending: 'À confirmer',
  confirmed: 'Confirmé',
  cancelled: 'Annulé',
  completed: 'Terminé',
  no_show: 'Absent',
};

const STATUS_STYLES: Record<Status, string> = {
  pending: 'border-amber-300 bg-amber-50 text-amber-800',
  confirmed: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  cancelled: 'border-stone-300 bg-stone-100 text-stone-500 line-through',
  completed: 'border-sky-300 bg-sky-50 text-sky-800',
  no_show: 'border-rose-300 bg-rose-50 text-rose-700',
};

const input = 'w-full rounded-xl border border-[#D8C7AE] bg-[#FBF7F0] px-3 py-2 text-sm text-[#2B1A12] focus:border-[#4A2C1D] focus:outline-none';
const primaryBtn = 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#4A2C1D] px-4 py-2 text-sm font-semibold text-[#F4EBDD] hover:bg-[#2B1A12] disabled:opacity-50';
const ghostBtn = 'inline-flex items-center justify-center gap-2 rounded-xl border border-[#D8C7AE] bg-[#FBF7F0] px-3 py-2 text-sm font-semibold text-[#4A2C1D] hover:bg-[#F4EBDD] disabled:opacity-50';

function friendlyError(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return '';
  if (error.code === '23P01') return 'Ce créneau chevauche un autre rendez-vous sur la même ressource.';
  if (error.code === '42501') return 'Accès refusé : seul le responsable de l’établissement peut gérer cet agenda.';
  if (error.code === '23514') return 'Certaines valeurs sont invalides (horaires, téléphone ou durée).';
  if (error.code === '23503') return 'Élément lié introuvable (prestation ou ressource supprimée).';
  return 'Une erreur est survenue. Réessaie dans un instant.';
}

function whatsappLink(phone: string | null) {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}` : null;
}

function normalizeSettings(row: Partial<Settings> | null): Settings {
  if (!row) return { ...DEFAULT_SETTINGS };
  return {
    ...DEFAULT_SETTINGS,
    ...row,
    weekly_hours: (row.weekly_hours && typeof row.weekly_hours === 'object' ? row.weekly_hours : DEFAULT_SETTINGS.weekly_hours) as WeeklyHours,
    ai_booking_mode: row.ai_booking_mode === 'confirm' ? 'confirm' : 'request',
  };
}

export default function Agenda() {
  const { user } = useAuth();
  const [establishments, setEstablishments] = useState<Establishment[]>([]);
  const [establishmentId, setEstablishmentId] = useState('');
  const [tab, setTab] = useState<Tab>('planning');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [settingsExist, setSettingsExist] = useState(false);
  const [services, setServices] = useState<Service[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [pending, setPending] = useState<Appointment[]>([]);
  const [weekStart, setWeekStart] = useState(() => startOfWeek(toLocalDate(new Date(), DEFAULT_AGENDA_TIMEZONE)));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);

  const tz = settings.timezone || DEFAULT_AGENDA_TIMEZONE;
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const today = toLocalDate(new Date(), tz);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error } = await supabase.rpc('get_my_establishments');
      if (!alive) return;
      if (error) { setNotice('Impossible de charger vos établissements.'); setLoading(false); return; }
      const rows = (data ?? []) as Establishment[];
      setEstablishments(rows);
      let stored: string | null = null;
      try { stored = user?.id ? window.localStorage.getItem(`tapmarrakech:selected-establishment:${user.id}`) : null; } catch { stored = null; }
      setEstablishmentId(rows.find((row) => row.id === stored)?.id ?? rows[0]?.id ?? '');
      if (!rows.length) setLoading(false);
    })();
    return () => { alive = false; };
  }, [user?.id]);

  const loadConfig = useCallback(async (id: string) => {
    const [settingsRes, servicesRes, resourcesRes] = await Promise.all([
      supabase.from('agenda_settings').select('*').eq('establishment_id', id).maybeSingle(),
      supabase.from('agenda_services').select('*').eq('establishment_id', id).order('display_order').order('name'),
      supabase.from('agenda_resources').select('*').eq('establishment_id', id).order('display_order').order('name'),
    ]);
    if (settingsRes.error || servicesRes.error || resourcesRes.error) {
      setNotice(friendlyError(settingsRes.error ?? servicesRes.error ?? resourcesRes.error));
      return null;
    }
    const nextSettings = normalizeSettings(settingsRes.data as Partial<Settings> | null);
    setSettings(nextSettings);
    setSettingsExist(Boolean(settingsRes.data));
    setServices((servicesRes.data ?? []) as Service[]);
    setResources((resourcesRes.data ?? []) as Resource[]);
    return nextSettings;
  }, []);

  const loadAppointments = useCallback(async (id: string, start: string, timeZone: string) => {
    const from = localToDate(start, '00:00', timeZone);
    const to = localToDate(addDays(start, 7), '00:00', timeZone);
    if (!from || !to) return;
    const [weekRes, pendingRes] = await Promise.all([
      supabase.from('agenda_appointments').select('*').eq('establishment_id', id)
        .gte('starts_at', from.toISOString()).lt('starts_at', to.toISOString()).order('starts_at'),
      supabase.from('agenda_appointments').select('*').eq('establishment_id', id).eq('status', 'pending')
        .gte('starts_at', new Date().toISOString()).order('starts_at').limit(50),
    ]);
    if (weekRes.error || pendingRes.error) { setNotice(friendlyError(weekRes.error ?? pendingRes.error)); return; }
    setAppointments((weekRes.data ?? []) as Appointment[]);
    setPending((pendingRes.data ?? []) as Appointment[]);
  }, []);

  useEffect(() => {
    if (!establishmentId) return;
    let alive = true;
    (async () => {
      setLoading(true); setNotice('');
      const loaded = await loadConfig(establishmentId);
      if (alive && loaded) {
        const start = startOfWeek(toLocalDate(new Date(), loaded.timezone));
        setWeekStart(start);
        await loadAppointments(establishmentId, start, loaded.timezone);
      }
      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
  }, [establishmentId, loadConfig, loadAppointments]);

  const refreshWeek = useCallback(async (start = weekStart) => {
    if (establishmentId) await loadAppointments(establishmentId, start, tz);
  }, [establishmentId, loadAppointments, tz, weekStart]);

  const moveWeek = async (delta: number) => {
    const next = delta === 0 ? startOfWeek(today) : addDays(weekStart, delta * 7);
    setWeekStart(next);
    await refreshWeek(next);
  };

  const resourceName = (id: string) => resources.find((r) => r.id === id)?.name ?? '—';
  const activeResources = resources.filter((r) => r.active);
  const activeServices = services.filter((s) => s.active);

  // ---------------------------------------------------------------- appointments
  const openNew = (date = today) => {
    const service = activeServices[0];
    setDraft({
      id: null,
      serviceId: service?.id ?? '',
      serviceName: service?.name ?? '',
      resourceId: activeResources[0]?.id ?? '',
      date,
      time: '10:00',
      duration: service?.duration_minutes ?? 60,
      customerName: '',
      customerPhone: '',
      note: '',
      status: 'confirmed',
    });
  };

  const openEdit = (a: Appointment) => {
    const start = new Date(a.starts_at);
    setDraft({
      id: a.id,
      serviceId: a.service_id ?? '',
      serviceName: a.service_name,
      resourceId: a.resource_id,
      date: toLocalDate(start, tz),
      time: toLocalTime(start, tz),
      duration: Math.max(5, Math.round((Date.parse(a.ends_at) - Date.parse(a.starts_at)) / 60000)),
      customerName: a.customer_name,
      customerPhone: a.customer_phone ?? '',
      note: a.note ?? '',
      status: a.status,
    });
  };

  const saveDraft = async () => {
    if (!draft || !establishmentId) return;
    const start = localToDate(draft.date, draft.time, tz);
    if (!start) { setNotice('Date ou heure invalide.'); return; }
    if (!draft.resourceId) { setNotice('Ajoute d’abord une ressource (praticien ou cabine) dans l’onglet Équipe & cabines.'); return; }
    if (!draft.customerName.trim() || !draft.serviceName.trim()) { setNotice('Indique la prestation et le nom du client.'); return; }
    const phone = draft.customerPhone.replace(/[^\d+ ]/g, '').trim();
    const row = {
      establishment_id: establishmentId,
      resource_id: draft.resourceId,
      service_id: draft.serviceId || null,
      service_name: draft.serviceName.trim().slice(0, 120),
      customer_name: draft.customerName.trim().slice(0, 120),
      customer_phone: phone || null,
      note: draft.note.trim().slice(0, 1000) || null,
      starts_at: start.toISOString(),
      ends_at: new Date(start.getTime() + Math.max(5, draft.duration) * 60000).toISOString(),
      status: draft.status,
    };
    setBusy(true); setNotice('');
    const { error } = draft.id
      ? await supabase.from('agenda_appointments').update(row).eq('id', draft.id).eq('establishment_id', establishmentId)
      : await supabase.from('agenda_appointments').insert(row);
    setBusy(false);
    if (error) { setNotice(friendlyError(error)); return; }
    setDraft(null);
    await refreshWeek();
  };

  const setStatus = async (a: Appointment, status: Status) => {
    setBusy(true); setNotice('');
    const { error } = await supabase.from('agenda_appointments').update({ status }).eq('id', a.id).eq('establishment_id', establishmentId);
    setBusy(false);
    if (error) { setNotice(friendlyError(error)); return; }
    await refreshWeek();
  };

  // ---------------------------------------------------------------- settings
  const saveSettings = async (next: Settings) => {
    if (!establishmentId) return;
    setBusy(true); setNotice('');
    const { error } = await supabase.from('agenda_settings').upsert({
      establishment_id: establishmentId,
      enabled: next.enabled,
      timezone: next.timezone || DEFAULT_AGENDA_TIMEZONE,
      weekly_hours: next.weekly_hours,
      slot_step_minutes: next.slot_step_minutes,
      min_notice_minutes: next.min_notice_minutes,
      max_days_ahead: next.max_days_ahead,
      ai_booking_enabled: next.ai_booking_enabled,
      ai_booking_mode: next.ai_booking_mode,
      updated_by: user?.id ?? null,
    }, { onConflict: 'establishment_id' });
    if (!error && next.enabled && resources.length === 0) {
      // A first resource is needed to book anything.
      await supabase.from('agenda_resources').insert({ establishment_id: establishmentId, name: 'Agenda principal', kind: 'staff' });
    }
    setBusy(false);
    if (error) { setNotice(friendlyError(error)); return; }
    await loadConfig(establishmentId);
    setNotice('Réglages enregistrés.');
  };

  const setDayRange = (day: string, index: number, which: 0 | 1, value: string) => {
    setSettings((s) => {
      const ranges = [...(s.weekly_hours[day] ?? [])].map((r) => [...r] as [string, string]);
      if (!ranges[index]) return s;
      ranges[index][which] = value;
      return { ...s, weekly_hours: { ...s.weekly_hours, [day]: ranges } };
    });
  };

  const toggleDay = (day: string, open: boolean) => {
    setSettings((s) => ({ ...s, weekly_hours: { ...s.weekly_hours, [day]: open ? [['10:00', '19:00']] : [] } }));
  };

  const toggleBreak = (day: string) => {
    setSettings((s) => {
      const ranges = s.weekly_hours[day] ?? [];
      if (ranges.length >= 2) return { ...s, weekly_hours: { ...s.weekly_hours, [day]: [ranges[0]] } };
      const first = ranges[0] ?? ['10:00', '19:00'];
      return { ...s, weekly_hours: { ...s.weekly_hours, [day]: [[first[0], '13:00'], ['14:00', first[1]]] } };
    });
  };

  // ---------------------------------------------------------------- services & resources
  const [serviceForm, setServiceForm] = useState({ name: '', duration: 60, buffer: 0, price: '' });
  const addService = async () => {
    if (!serviceForm.name.trim()) return;
    setBusy(true); setNotice('');
    const price = serviceForm.price.trim() === '' ? null : Number(serviceForm.price.replace(',', '.'));
    const { error } = await supabase.from('agenda_services').insert({
      establishment_id: establishmentId,
      name: serviceForm.name.trim().slice(0, 120),
      duration_minutes: Math.min(Math.max(Math.round(serviceForm.duration), 5), 600),
      buffer_minutes: Math.min(Math.max(Math.round(serviceForm.buffer), 0), 120),
      price_mad: price !== null && Number.isFinite(price) ? price : null,
      display_order: services.length,
    });
    setBusy(false);
    if (error) { setNotice(friendlyError(error)); return; }
    setServiceForm({ name: '', duration: 60, buffer: 0, price: '' });
    await loadConfig(establishmentId);
  };

  const updateService = async (service: Service, patch: Partial<Service>) => {
    setBusy(true); setNotice('');
    const { error } = await supabase.from('agenda_services').update(patch).eq('id', service.id).eq('establishment_id', establishmentId);
    setBusy(false);
    if (error) { setNotice(friendlyError(error)); return; }
    await loadConfig(establishmentId);
  };

  const [resourceForm, setResourceForm] = useState<{ name: string; kind: 'staff' | 'room' }>({ name: '', kind: 'staff' });
  const addResource = async () => {
    if (!resourceForm.name.trim()) return;
    setBusy(true); setNotice('');
    const { error } = await supabase.from('agenda_resources').insert({
      establishment_id: establishmentId,
      name: resourceForm.name.trim().slice(0, 80),
      kind: resourceForm.kind,
      display_order: resources.length,
    });
    setBusy(false);
    if (error) { setNotice(friendlyError(error)); return; }
    setResourceForm({ name: '', kind: 'staff' });
    await loadConfig(establishmentId);
  };

  const updateResource = async (resource: Resource, patch: Partial<Resource>) => {
    setBusy(true); setNotice('');
    const { error } = await supabase.from('agenda_resources').update(patch).eq('id', resource.id).eq('establishment_id', establishmentId);
    setBusy(false);
    if (error) { setNotice(friendlyError(error)); return; }
    await loadConfig(establishmentId);
  };

  // ---------------------------------------------------------------- render
  const byDay = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const a of appointments) {
      const key = toLocalDate(new Date(a.starts_at), tz);
      map.set(key, [...(map.get(key) ?? []), a]);
    }
    return map;
  }, [appointments, tz]);

  const tabs: Array<{ key: Tab; label: string; icon: typeof CalendarDays }> = [
    { key: 'planning', label: 'Planning', icon: CalendarDays },
    { key: 'services', label: 'Prestations', icon: Sparkles },
    { key: 'resources', label: 'Équipe & cabines', icon: Users },
    { key: 'settings', label: 'Réglages', icon: Settings2 },
  ];

  if (!loading && !establishments.length) {
    return <p className="rounded-2xl border border-[#E6D9C4] bg-[#F4EBDD] p-6 text-sm text-[#2B1A12]">Aucun établissement associé à votre compte.</p>;
  }

  return (
    <section className="space-y-6">
      <header className="ky-fluid-hero ky-fluid-page-hero rounded-3xl border border-[#4A2C1D]/20 bg-gradient-to-br from-[#E6D9C4] via-[#F4EBDD] to-[#F4EBDD] p-6 sm:p-8">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#4A2C1D]/25 px-3 py-1.5 text-xs font-semibold text-[#4A2C1D]">
          <CalendarDays size={15} /> Agenda
        </div>
        <h1 className="font-display text-3xl text-[#2B1A12]">Vos rendez-vous</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#2B1A12]/75">
          Planning de l’établissement, demandes reçues par l’assistant WhatsApp et réglages des créneaux. Ces données ne sont visibles que par vous.
        </p>
        {establishments.length > 1 && (
          <select value={establishmentId} onChange={(e) => setEstablishmentId(e.target.value)} className={`${input} mt-4 max-w-sm`}>
            {establishments.map((e) => <option key={e.id} value={e.id}>{e.name ?? e.id}</option>)}
          </select>
        )}
      </header>

      <nav className="flex flex-wrap gap-2">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button key={key} type="button" onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold ${tab === key ? 'bg-[#4A2C1D] text-[#F4EBDD]' : 'border border-[#D8C7AE] bg-[#FBF7F0] text-[#4A2C1D]'}`}>
            <Icon size={16} /> {label}
            {key === 'planning' && pending.length > 0 && <span className="rounded-full bg-amber-400 px-2 text-xs text-[#2B1A12]">{pending.length}</span>}
          </button>
        ))}
      </nav>

      {notice && <p role="status" className="rounded-xl border border-[#D8C7AE] bg-[#FBF7F0] p-3 text-sm text-[#2B1A12]">{notice}</p>}
      {loading && <p className="text-sm text-[#2B1A12]/70">Chargement…</p>}

      {!loading && !settings.enabled && tab !== 'settings' && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          L’agenda n’est pas encore activé. Renseignez vos horaires dans <button type="button" className="font-semibold underline" onClick={() => setTab('settings')}>Réglages</button> puis ajoutez vos prestations.
        </div>
      )}

      {!loading && tab === 'planning' && (
        <div className="space-y-5">
          {pending.length > 0 && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-900"><MessageCircle size={16} /> Demandes à confirmer</h2>
              <ul className="space-y-2">
                {pending.map((a) => {
                  const start = new Date(a.starts_at);
                  const wa = whatsappLink(a.customer_phone);
                  return (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/70 p-3 text-sm text-[#2B1A12]">
                      <span>
                        <strong>{a.customer_name}</strong> · {a.service_name} · {formatDayLabel(toLocalDate(start, tz))} à {toLocalTime(start, tz)} · {resourceName(a.resource_id)}
                        {a.source === 'whatsapp_ai' && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">via WhatsApp IA</span>}
                      </span>
                      <span className="flex gap-2">
                        {wa && <a href={wa} target="_blank" rel="noreferrer" className={ghostBtn}><MessageCircle size={14} /> Écrire</a>}
                        <button type="button" disabled={busy} className={primaryBtn} onClick={() => setStatus(a, 'confirmed')}><Check size={14} /> Confirmer</button>
                        <button type="button" disabled={busy} className={ghostBtn} onClick={() => setStatus(a, 'cancelled')}><X size={14} /> Refuser</button>
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-xs text-amber-900/80">Pensez à prévenir le client sur WhatsApp après avoir confirmé ou refusé.</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button type="button" className={ghostBtn} onClick={() => moveWeek(-1)} aria-label="Semaine précédente"><ChevronLeft size={16} /></button>
              <button type="button" className={ghostBtn} onClick={() => moveWeek(0)}>Aujourd’hui</button>
              <button type="button" className={ghostBtn} onClick={() => moveWeek(1)} aria-label="Semaine suivante"><ChevronRight size={16} /></button>
              <span className="text-sm font-semibold text-[#2B1A12]">Semaine du {formatDayLabel(weekStart)}</span>
            </div>
            <button type="button" className={primaryBtn} onClick={() => openNew()} disabled={!activeResources.length}><Plus size={16} /> Rendez-vous</button>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {weekDays.map((day) => {
              const list = byDay.get(day) ?? [];
              return (
                <article key={day} className={`rounded-2xl border p-4 ${day === today ? 'border-[#4A2C1D] bg-[#FBF7F0]' : 'border-[#E6D9C4] bg-[#F4EBDD]'}`}>
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-semibold capitalize text-[#2B1A12]">{formatDayLabel(day)}</h3>
                    <button type="button" className="text-xs font-semibold text-[#4A2C1D]" onClick={() => openNew(day)} disabled={!activeResources.length}>+ Ajouter</button>
                  </div>
                  {list.length === 0 ? (
                    <p className="text-xs text-[#2B1A12]/50">Aucun rendez-vous</p>
                  ) : (
                    <ul className="space-y-2">
                      {list.map((a) => (
                        <li key={a.id}>
                          <button type="button" onClick={() => openEdit(a)} className={`w-full rounded-xl border px-3 py-2 text-left text-sm ${STATUS_STYLES[a.status]}`}>
                            <span className="font-semibold">{toLocalTime(new Date(a.starts_at), tz)}–{toLocalTime(new Date(a.ends_at), tz)}</span> · {a.customer_name}
                            <span className="block text-xs opacity-80">{a.service_name} · {resourceName(a.resource_id)} · {STATUS_LABELS[a.status]}{a.source === 'whatsapp_ai' ? ' · WhatsApp IA' : ''}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {!loading && tab === 'services' && (
        <div className="space-y-4">
          <div className="grid gap-2 rounded-2xl border border-[#E6D9C4] bg-[#F4EBDD] p-4 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]">
            <input className={input} placeholder="Prestation (ex. Massage relaxant)" value={serviceForm.name} onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })} />
            <label className="text-xs text-[#2B1A12]/70">Durée (min)<input type="number" min={5} max={600} className={input} value={serviceForm.duration} onChange={(e) => setServiceForm({ ...serviceForm, duration: Number(e.target.value) })} /></label>
            <label className="text-xs text-[#2B1A12]/70">Pause après (min)<input type="number" min={0} max={120} className={input} value={serviceForm.buffer} onChange={(e) => setServiceForm({ ...serviceForm, buffer: Number(e.target.value) })} /></label>
            <label className="text-xs text-[#2B1A12]/70">Prix (MAD)<input inputMode="decimal" className={input} value={serviceForm.price} onChange={(e) => setServiceForm({ ...serviceForm, price: e.target.value })} /></label>
            <button type="button" className={`${primaryBtn} self-end`} disabled={busy || !serviceForm.name.trim()} onClick={addService}><Plus size={16} /> Ajouter</button>
          </div>
          <ul className="space-y-2">
            {services.map((s) => (
              <li key={s.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6D9C4] p-3 text-sm ${s.active ? 'bg-[#FBF7F0]' : 'bg-stone-100 opacity-70'}`}>
                <span className="text-[#2B1A12]"><strong>{s.name}</strong> · {s.duration_minutes} min{s.buffer_minutes ? ` (+${s.buffer_minutes} min)` : ''}{s.price_mad !== null ? ` · ${s.price_mad} MAD` : ''}</span>
                <span className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-2 text-xs text-[#2B1A12]">
                    <input type="checkbox" checked={s.bookable_by_ai} onChange={(e) => updateService(s, { bookable_by_ai: e.target.checked })} /> Réservable par l’IA
                  </label>
                  <button type="button" className={ghostBtn} disabled={busy} onClick={() => updateService(s, { active: !s.active })}>{s.active ? 'Désactiver' : 'Réactiver'}</button>
                </span>
              </li>
            ))}
            {!services.length && <li className="text-sm text-[#2B1A12]/60">Aucune prestation pour l’instant.</li>}
          </ul>
        </div>
      )}

      {!loading && tab === 'resources' && (
        <div className="space-y-4">
          <p className="text-sm text-[#2B1A12]/70">Chaque rendez-vous occupe une ressource : un praticien, une cabine ou un fauteuil. Deux rendez-vous ne peuvent pas se chevaucher sur la même ressource.</p>
          <div className="flex flex-wrap gap-2 rounded-2xl border border-[#E6D9C4] bg-[#F4EBDD] p-4">
            <input className={`${input} max-w-xs`} placeholder="Nom (ex. Fatima, Cabine 2)" value={resourceForm.name} onChange={(e) => setResourceForm({ ...resourceForm, name: e.target.value })} />
            <select className={`${input} max-w-[160px]`} value={resourceForm.kind} onChange={(e) => setResourceForm({ ...resourceForm, kind: e.target.value === 'room' ? 'room' : 'staff' })}>
              <option value="staff">Praticien</option>
              <option value="room">Cabine / poste</option>
            </select>
            <button type="button" className={primaryBtn} disabled={busy || !resourceForm.name.trim()} onClick={addResource}><Plus size={16} /> Ajouter</button>
          </div>
          <ul className="space-y-2">
            {resources.map((r) => (
              <li key={r.id} className={`flex items-center justify-between gap-3 rounded-xl border border-[#E6D9C4] p-3 text-sm ${r.active ? 'bg-[#FBF7F0]' : 'bg-stone-100 opacity-70'}`}>
                <span className="text-[#2B1A12]"><strong>{r.name}</strong> · {r.kind === 'room' ? 'Cabine / poste' : 'Praticien'}</span>
                <button type="button" className={ghostBtn} disabled={busy} onClick={() => updateResource(r, { active: !r.active })}>{r.active ? 'Désactiver' : 'Réactiver'}</button>
              </li>
            ))}
            {!resources.length && <li className="text-sm text-[#2B1A12]/60">Aucune ressource. Une ressource « Agenda principal » est créée à l’activation.</li>}
          </ul>
        </div>
      )}

      {!loading && tab === 'settings' && (
        <div className="space-y-5 rounded-2xl border border-[#E6D9C4] bg-[#F4EBDD] p-5">
          <label className="flex items-center gap-3 text-sm font-semibold text-[#2B1A12]">
            <input type="checkbox" checked={settings.enabled} onChange={(e) => setSettings({ ...settings, enabled: e.target.checked })} /> Activer l’agenda
          </label>

          <div>
            <h2 className="mb-2 text-sm font-semibold text-[#2B1A12]">Horaires de prise de rendez-vous</h2>
            <div className="space-y-2">
              {DAYS.map(({ key, label }) => {
                const ranges = settings.weekly_hours[key] ?? [];
                return (
                  <div key={key} className="flex flex-wrap items-center gap-2 text-sm text-[#2B1A12]">
                    <label className="flex w-32 items-center gap-2"><input type="checkbox" checked={ranges.length > 0} onChange={(e) => toggleDay(key, e.target.checked)} /> {label}</label>
                    {ranges.length === 0 && <span className="text-xs text-[#2B1A12]/50">Fermé</span>}
                    {ranges.map((range, i) => (
                      <span key={i} className="flex items-center gap-1">
                        <input type="time" className={`${input} w-28`} value={range[0]} onChange={(e) => setDayRange(key, i, 0, e.target.value)} />
                        –
                        <input type="time" className={`${input} w-28`} value={range[1]} onChange={(e) => setDayRange(key, i, 1, e.target.value)} />
                      </span>
                    ))}
                    {ranges.length > 0 && <button type="button" className="text-xs font-semibold text-[#4A2C1D] underline" onClick={() => toggleBreak(key)}>{ranges.length > 1 ? 'Sans pause' : 'Ajouter une pause'}</button>}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs text-[#2B1A12]/70">Intervalle des créneaux
              <select className={input} value={settings.slot_step_minutes} onChange={(e) => setSettings({ ...settings, slot_step_minutes: Number(e.target.value) })}>
                {[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} min</option>)}
              </select>
            </label>
            <label className="text-xs text-[#2B1A12]/70">Délai minimum avant un RDV (heures)
              <input type="number" min={0} max={168} className={input} value={Math.round(settings.min_notice_minutes / 60)} onChange={(e) => setSettings({ ...settings, min_notice_minutes: Math.min(Math.max(Number(e.target.value), 0), 168) * 60 })} />
            </label>
            <label className="text-xs text-[#2B1A12]/70">Réservation jusqu’à (jours)
              <input type="number" min={1} max={180} className={input} value={settings.max_days_ahead} onChange={(e) => setSettings({ ...settings, max_days_ahead: Math.min(Math.max(Number(e.target.value), 1), 180) })} />
            </label>
          </div>

          <div className="space-y-3 rounded-xl border border-[#D8C7AE] bg-[#FBF7F0] p-4">
            <label className="flex items-center gap-3 text-sm font-semibold text-[#2B1A12]">
              <input type="checkbox" checked={settings.ai_booking_enabled} onChange={(e) => setSettings({ ...settings, ai_booking_enabled: e.target.checked })} />
              L’assistant WhatsApp peut proposer des créneaux et prendre des rendez-vous
            </label>
            <div className="space-y-2 pl-7 text-sm text-[#2B1A12]">
              <label className="flex items-start gap-2">
                <input type="radio" name="ai-mode" checked={settings.ai_booking_mode === 'request'} onChange={() => setSettings({ ...settings, ai_booking_mode: 'request' })} />
                <span><strong>Demande à confirmer</strong> (recommandé) : l’IA bloque le créneau, vous confirmez ici.</span>
              </label>
              <label className="flex items-start gap-2">
                <input type="radio" name="ai-mode" checked={settings.ai_booking_mode === 'confirm'} onChange={() => setSettings({ ...settings, ai_booking_mode: 'confirm' })} />
                <span><strong>Réservation directe</strong> : quand l’assistant est en envoi automatique, le rendez-vous est confirmé tout de suite.</span>
              </label>
              <p className="text-xs text-[#2B1A12]/60">L’IA ne voit que les créneaux libres, jamais les noms des autres clients. Les annulations et modifications sont transmises à votre équipe.</p>
            </div>
          </div>

          <button type="button" className={primaryBtn} disabled={busy} onClick={() => saveSettings(settings)}>
            {settingsExist ? 'Enregistrer' : 'Enregistrer et créer l’agenda'}
          </button>
        </div>
      )}

      {draft && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-modal="true">
          <div className="max-h-[90dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-[#FBF7F0] p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#2B1A12]">{draft.id ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous'}</h2>
              <button type="button" onClick={() => setDraft(null)} aria-label="Fermer"><X size={18} /></button>
            </div>
            <label className="block text-xs text-[#2B1A12]/70">Prestation
              <select className={input} value={draft.serviceId} onChange={(e) => {
                const s = services.find((x) => x.id === e.target.value);
                setDraft({ ...draft, serviceId: e.target.value, serviceName: s?.name ?? draft.serviceName, duration: s?.duration_minutes ?? draft.duration });
              }}>
                <option value="">Autre (saisie libre)</option>
                {activeServices.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.duration_minutes} min</option>)}
              </select>
            </label>
            {!draft.serviceId && <input className={input} placeholder="Nom de la prestation" value={draft.serviceName} onChange={(e) => setDraft({ ...draft, serviceName: e.target.value })} />}
            <label className="block text-xs text-[#2B1A12]/70">Ressource
              <select className={input} value={draft.resourceId} onChange={(e) => setDraft({ ...draft, resourceId: e.target.value })}>
                {resources.filter((r) => r.active || r.id === draft.resourceId).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-xs text-[#2B1A12]/70">Date<input type="date" className={input} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></label>
              <label className="text-xs text-[#2B1A12]/70">Heure<input type="time" step={300} className={input} value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} /></label>
              <label className="text-xs text-[#2B1A12]/70">Durée (min)<input type="number" min={5} max={720} className={input} value={draft.duration} onChange={(e) => setDraft({ ...draft, duration: Number(e.target.value) })} /></label>
            </div>
            <input className={input} placeholder="Nom du client" value={draft.customerName} onChange={(e) => setDraft({ ...draft, customerName: e.target.value })} />
            <input className={input} placeholder="Téléphone / WhatsApp (ex. +212 6…)" inputMode="tel" value={draft.customerPhone} onChange={(e) => setDraft({ ...draft, customerPhone: e.target.value })} />
            <textarea className={input} rows={2} placeholder="Note (optionnel)" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
            <label className="block text-xs text-[#2B1A12]/70">Statut
              <select className={input} value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as Status })}>
                {(Object.keys(STATUS_LABELS) as Status[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
              </select>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className={ghostBtn} onClick={() => setDraft(null)}>Annuler</button>
              <button type="button" className={primaryBtn} disabled={busy} onClick={saveDraft}>Enregistrer</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
