import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Lightbulb,
  Search,
  SlidersHorizontal,
  Sparkles,
  Target,
  X,
} from 'lucide-react';

import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import type { Review } from '@/lib/types';
import { Stars } from '@/components/Stars';
import { friendlyError } from '@/lib/userError';

type SatisfactionFeedback = { id: string; customer_name: string | null; rating: number; comment: string | null; points_awarded: number; created_at: string; };
type SatisfactionSummary = { average_rating: number; total_feedback: number; negative_count: number; };
type AIRecurringIssue = {
  topic: string;
  frequency: string;
  priority: string;
  explanation: string;
};

type AIRecommendation = {
  priority: string;
  action: string;
  reason: string;
};

type AIPriorityAction = {
  priority: string;
  action: string;
  reason: string;
  impact: string;
};

type AIAnalysis = {
  summary: string;
  sentiment: string;
  satisfaction_score: number;
  strengths: string[];
  weaknesses: string[];
  recurring_issues: AIRecurringIssue[];
  recommendations: AIRecommendation[];
  actions_prioritaires: AIPriorityAction[];
};

type AIResponse = {
  success: boolean;
  statistics?: {
    total_reviews: number;
    average_rating: number;
    positive_reviews: number;
    negative_reviews: number;
    rating_distribution: {
      1: number;
      2: number;
      3: number;
      4: number;
      5: number;
    };
  };
  analysis?: AIAnalysis;
  error?: string;
};

export default function Reviews() {
  const { user } = useAuth();

  const [reviews, setReviews] = useState<Review[]>([]);
  const [googleReviews, setGoogleReviews] = useState<Array<{
    id: string;
    reviewer_display_name: string | null;
    star_rating: string | null;
    comment: string | null;
    owner_reply: string | null;
    review_created_at: string | null;
    owner_reply_updated_at: string | null;
    reply_status: string | null;
    reply_draft: string | null;
    reply_error: string | null;
    reply_auto_published?: boolean | null;
  }>>([]);
  const [googleFilter, setGoogleFilter] = useState<'all' | 'unanswered' | 'pending' | 'answered'>('all');
  const [replyActionId, setReplyActionId] = useState<string | null>(null);
  const [replyNotice, setReplyNotice] = useState<{ id: string; type: 'error' | 'success'; text: string } | null>(null);

  const updateGoogleReview = (id: string, patch: Partial<(typeof googleReviews)[number]>) =>
    setGoogleReviews((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const runGoogleReplyAction = async (id: string, action: 'generate' | 'save' | 'publish', reply?: string) => {
    if (action === 'publish' && !window.confirm('Publier cette réponse sur Google ? Elle sera visible publiquement.')) return;
    setReplyActionId(id);
    setReplyNotice(null);
    try {
      const { data, error } = await supabase.functions.invoke('google-business-reply', {
        body: { review_id: id, action, ...(reply !== undefined ? { reply } : {}) },
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Action impossible.');
      if (action === 'generate') {
        const draft = String(data.reply ?? data.draft ?? '');
        updateGoogleReview(id, { reply_draft: draft, reply_status: data.status ?? 'ready_to_publish', reply_error: null });
        setReplyNotice({ id, type: 'success', text: 'Réponse générée. Relisez-la puis publiez.' });
      } else if (action === 'save') {
        updateGoogleReview(id, { reply_status: 'ready_to_publish', reply_error: null });
        setReplyNotice({ id, type: 'success', text: 'Brouillon enregistré.' });
      } else {
        const published = String(reply ?? '');
        updateGoogleReview(id, {
          owner_reply: published,
          owner_reply_updated_at: new Date().toISOString(),
          reply_status: 'published',
          reply_auto_published: false,
          reply_error: null,
        });
        setReplyNotice({ id, type: 'success', text: 'Réponse publiée sur Google.' });
      }
    } catch (actionError) {
      setReplyNotice({ id, type: 'error', text: friendlyError(actionError) });
    } finally {
      setReplyActionId(null);
    }
  };
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get('q') ?? '');
  const [status, setStatus] = useState('Tous');
  const [rating, setRating] = useState('Tous');
  const [satisfactionSummary, setSatisfactionSummary] = useState<SatisfactionSummary>({ average_rating: 0, total_feedback: 0, negative_count: 0 });
  const [satisfactionFeedback, setSatisfactionFeedback] = useState<SatisfactionFeedback[]>([]);

  const [loading, setLoading] = useState(true);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiAnalysis, setAiAnalysis] =
    useState<AIAnalysis | null>(null);
  const [aiStatistics, setAiStatistics] =
    useState<AIResponse['statistics'] | null>(null);
  const reportRef = useRef<HTMLDivElement | null>(null);
  const reportHistoryPushed = useRef(false);

  // The report is part of this page, so it gets its own history entry: the phone's
  // back gesture (installed app without a browser bar) closes it instead of leaving.
  useEffect(() => {
    if (!aiAnalysis) return;
    if (!reportHistoryPushed.current) {
      window.history.pushState({ ...(window.history.state ?? {}), kelyaniReport: true }, '');
      reportHistoryPushed.current = true;
    }
    reportRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const onPopState = () => {
      reportHistoryPushed.current = false;
      setAiAnalysis(null);
      setAiStatistics(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [aiAnalysis]);

  const closeReport = useCallback(() => {
    if (reportHistoryPushed.current && (window.history.state as { kelyaniReport?: boolean } | null)?.kelyaniReport) {
      window.history.back();
      return;
    }
    reportHistoryPushed.current = false;
    setAiAnalysis(null);
    setAiStatistics(null);
  }, []);

  useEffect(() => {
    const load = async () => {
      if (!user) {
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        /*
         * Récupère les établissements accessibles
         * à l'utilisateur connecté.
         *
         * Admin       → tous les établissements
         * Responsable → établissements liés
         */
        const { data: places, error: placesError } =
          await supabase.rpc('get_my_establishments');

        if (placesError) {
          console.error(
            'Erreur récupération établissements:',
            placesError
          );

          setReviews([]);
          return;
        }

        const ids = (places ?? []).map(
          (place: { id: string }) => place.id
        );

        if (!ids.length) {
          setReviews([]);
          return;
        }

        const { data, error } = await supabase
          .from('reviews')
          .select(
            '*, establishment:establishments(name)'
          )
          .in('establishment_id', ids)
          .order('created_at', {
            ascending: false,
          });

        if (error) {
          console.error(
            'Erreur récupération avis:',
            error
          );

          setReviews([]);
          return;
        }

        setReviews((data as Review[]) ?? []);

        const feedbackResponses = await Promise.all(
          ids.map((id: string) => supabase.rpc('get_admin_satisfaction_feedback', { p_establishment_id: id, p_limit: 20 }))
        );
        const feedbackRows: SatisfactionFeedback[] = [];
        let totalFeedback = 0;
        let negativeCount = 0;
        let weightedTotal = 0;
        feedbackResponses.forEach(response => {
          const rows = (response.data ?? []) as Array<SatisfactionSummary & SatisfactionFeedback>;
          const stats = rows[0];
          if (stats) {
            totalFeedback += Number(stats.total_feedback ?? 0);
            negativeCount += Number(stats.negative_count ?? 0);
            weightedTotal += Number(stats.average_rating ?? 0) * Number(stats.total_feedback ?? 0);
          }
          rows.filter(row => row.id).forEach(row => feedbackRows.push({
            id: row.id,
            customer_name: row.customer_name,
            rating: Number(row.rating),
            comment: row.comment,
            points_awarded: Number(row.points_awarded ?? 0),
            created_at: row.created_at,
          }));
        });
        setSatisfactionSummary({
          average_rating: totalFeedback ? Number((weightedTotal / totalFeedback).toFixed(2)) : 0,
          total_feedback: totalFeedback,
          negative_count: negativeCount,
        });
        setSatisfactionFeedback(feedbackRows.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20));
        // Fiches reliées via un compte Google (mapped_establishment_id) ou via
        // l'ancienne connexion par établissement (connection_id).
        const [{ data: mappedLocations }, { data: legacyLocations }] = await Promise.all([
          supabase
            .from('google_business_locations')
            .select('id')
            .in('mapped_establishment_id', ids),
          supabase
            .from('google_business_locations')
            .select('id,google_business_connections!inner(establishment_id)')
            .in('google_business_connections.establishment_id', ids),
        ]);
        const googleLocationIds = [...new Set(
          [...(mappedLocations ?? []), ...(legacyLocations ?? [])].map((row: { id: string }) => row.id)
        )];
        if (googleLocationIds.length) {
          const { data: googleRows } = await supabase
            .from('google_business_reviews')
            .select('id,reviewer_display_name,star_rating,comment,owner_reply,review_created_at,owner_reply_updated_at,reply_status,reply_draft,reply_error,reply_auto_published')
            .in('location_id', googleLocationIds)
            .order('review_created_at', { ascending: false })
            .limit(100);
          setGoogleReviews(googleRows ?? []);
        } else {
          setGoogleReviews([]);
        }
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [user]);

  const filtered = useMemo(() => {
    return reviews.filter((review) => {
      const matchesStatus =
        status === 'Tous' ||
        review.status === status;

      const matchesRating =
        rating === 'Tous' ||
        String(review.rating) === rating;

      const searchText =
        `${review.comment ?? ''} ${
          review.name ?? ''
        } ${review.email ?? ''} ${
          review.phone ?? ''
        }`.toLowerCase();

      const matchesSearch =
        searchText.includes(
          search.toLowerCase()
        );

      return (
        matchesStatus &&
        matchesRating &&
        matchesSearch
      );
    });
  }, [reviews, status, rating, search]);

  const analyzeReviews = async () => {
    setAiLoading(true);
    setAiError('');
    setAiAnalysis(null);
    setAiStatistics(null);

    try {
      /*
       * Aucun avis ni donnée personnelle n'est envoyé
       * directement depuis le navigateur.
       *
       * L'Edge Function récupère elle-même les avis
       * selon les droits de l'utilisateur connecté.
       */
      const { data, error } =
        await supabase.functions.invoke(
          'analyze-reviews',
          {
            body: {},
          }
        );

      if (error) {
        console.error(
          'Erreur appel analyse IA:',
          error
        );

        setAiError(
          `Impossible de lancer l'analyse IA : ${friendlyError(error)}`
        );

        return;
      }

      const result =
        data as AIResponse;

      if (!result?.success || !result.analysis) {
        setAiError(
          result?.error ||
            'La réponse de l’IA est invalide.'
        );

        return;
      }

      const rawAnalysis = result.analysis;

      const normalizedAnalysis: AIAnalysis = {
        summary:
          typeof rawAnalysis.summary === 'string'
            ? rawAnalysis.summary
            : '',
        sentiment:
          typeof rawAnalysis.sentiment === 'string'
            ? rawAnalysis.sentiment
            : 'Non déterminé',
        satisfaction_score:
          typeof rawAnalysis.satisfaction_score === 'number'
            ? rawAnalysis.satisfaction_score
            : 0,
        strengths: Array.isArray(rawAnalysis.strengths)
          ? rawAnalysis.strengths.filter(
              (item): item is string =>
                typeof item === 'string'
            )
          : [],
        weaknesses: Array.isArray(rawAnalysis.weaknesses)
          ? rawAnalysis.weaknesses.filter(
              (item): item is string =>
                typeof item === 'string'
            )
          : [],
        recurring_issues: Array.isArray(
          rawAnalysis.recurring_issues
        )
          ? rawAnalysis.recurring_issues.filter(
              (item): item is AIRecurringIssue =>
                Boolean(item) &&
                typeof item === 'object' &&
                typeof item.topic === 'string' &&
                typeof item.frequency === 'string' &&
                typeof item.priority === 'string' &&
                typeof item.explanation === 'string'
            )
          : [],
        recommendations: Array.isArray(
          rawAnalysis.recommendations
        )
          ? rawAnalysis.recommendations.filter(
              (item): item is AIRecommendation =>
                Boolean(item) &&
                typeof item === 'object' &&
                typeof item.priority === 'string' &&
                typeof item.action === 'string' &&
                typeof item.reason === 'string'
            )
          : [],
        actions_prioritaires: Array.isArray(
          rawAnalysis.actions_prioritaires
        )
          ? rawAnalysis.actions_prioritaires.filter(
              (item): item is AIPriorityAction =>
                Boolean(item) &&
                typeof item === 'object' &&
                typeof item.priority === 'string' &&
                typeof item.action === 'string' &&
                typeof item.reason === 'string' &&
                typeof item.impact === 'string'
            )
          : [],
      };

      setAiAnalysis(normalizedAnalysis);
      setAiStatistics(
        result.statistics ?? null
      );
    } catch (error) {
      console.error(
        'Erreur analyse IA:',
        error
      );

      setAiError(
        'Une erreur est survenue pendant l’analyse IA.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const googleReplyState = (review: (typeof googleReviews)[number]) => {
    if (review.owner_reply?.trim()) return 'answered' as const;
    if (review.reply_status === 'failed') return 'failed' as const;
    if (review.reply_draft?.trim() && ['pending_approval', 'ready_to_publish'].includes(review.reply_status ?? '')) return 'pending' as const;
    return 'unanswered' as const;
  };
  const googleCounts = googleReviews.reduce(
    (acc, review) => {
      const state = googleReplyState(review);
      if (state === 'answered') acc.answered += 1;
      else if (state === 'pending') acc.pending += 1;
      else acc.unanswered += 1;
      return acc;
    },
    { answered: 0, pending: 0, unanswered: 0 }
  );
  const visibleGoogleReviews = googleReviews.filter((review) => {
    const state = googleReplyState(review);
    if (googleFilter === 'all') return true;
    if (googleFilter === 'unanswered') return state === 'unanswered' || state === 'failed';
    return state === googleFilter;
  });

  if (loading) {
    return (
      <div className="grid min-h-[400px] place-items-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-forest border-t-transparent" />
      </div>
    );
  }

  return (
    <div>
      {/* HEADER */}
      <div className="ky-fluid-hero ky-fluid-page-hero mb-8">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#4A2C1D]">
              Relation client
            </p>

            <h1 className="mt-2 font-display text-4xl text-forest">
              Avis reçus
            </h1>

            <p className="mt-2 text-sm text-ink/50">
              Lisez, traitez et analysez les retours de
              vos clients.
            </p>
          </div>

          <button
            onClick={analyzeReviews}
            disabled={aiLoading}
            className="flex items-center justify-center gap-2 rounded-xl bg-forest px-5 py-3 text-sm font-semibold text-[#FBF7F0] shadow-soft transition hover:bg-forest-light disabled:cursor-not-allowed disabled:opacity-50"
          >
            {aiLoading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#E6D9C4] border-t-transparent" />
                Analyse en cours...
              </>
            ) : (
              <>
                <Brain size={17} />
                Analyser mes avis avec l’IA
              </>
            )}
          </button>
        </div>
      </div>

      <section className="mb-7 overflow-hidden rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] shadow-xl">
        <div className="flex flex-col gap-4 border-b border-[#E6D9C4] p-6 md:flex-row md:items-center md:justify-between">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#4A2C1D]">Feedback fidélité</p><h2 className="mt-1 font-display text-2xl text-[#2B1A12]">Satisfaction client</h2><p className="mt-1 text-xs text-[#2B1A12]/65">Retours laissés directement depuis les cartes fidélité.</p></div>
          {satisfactionSummary.negative_count > 0 && <div className="flex items-center gap-2 rounded-xl border border-red-400/20 bg-red-400/5 px-4 py-3 text-xs font-semibold text-red-700"><AlertTriangle size={16} /> {satisfactionSummary.negative_count} retour(s) à ≤ 2/5</div>}
        </div>
        <div className="grid gap-px bg-[#EFE4D2] sm:grid-cols-3">
          <div className="bg-[#FBF7F0] p-5"><p className="text-[10px] uppercase tracking-wider text-[#2B1A12]/60">Note moyenne</p><p className="mt-1 text-2xl font-semibold text-[#4A2C1D]">{satisfactionSummary.average_rating ? satisfactionSummary.average_rating + '/5' : '—'}</p></div>
          <div className="bg-[#FBF7F0] p-5"><p className="text-[10px] uppercase tracking-wider text-[#2B1A12]/60">Retours</p><p className="mt-1 text-2xl font-semibold text-[#2B1A12]">{satisfactionSummary.total_feedback}</p></div>
          <div className="bg-[#FBF7F0] p-5"><p className="text-[10px] uppercase tracking-wider text-[#2B1A12]/60">Alertes ≤ 2</p><p className="mt-1 text-2xl font-semibold text-red-700">{satisfactionSummary.negative_count}</p></div>
        </div>
        {satisfactionFeedback.length > 0 ? <div className="divide-y divide-[#E6D9C4]">{satisfactionFeedback.slice(0, 8).map(item => <div key={item.id} className="flex flex-col gap-2 p-5 sm:flex-row sm:items-start sm:justify-between"><div><div className="flex items-center gap-2"><span className="font-semibold text-[#2B1A12]">{item.customer_name || 'Client'}</span><span className="text-[#4A2C1D]">{'★'.repeat(item.rating)}<span className="text-[#2B1A12]/45">{'★'.repeat(5 - item.rating)}</span></span></div>{item.comment && <p className="mt-1 text-sm leading-6 text-[#2B1A12]/75">{item.comment}</p>}</div><div className="shrink-0 text-[10px] text-[#2B1A12]/55">{new Date(item.created_at).toLocaleDateString('fr-FR')}</div></div>)}</div> : <div className="p-8 text-center text-xs text-[#2B1A12]/60">Aucun feedback fidélité pour le moment.</div>}
      </section>

      {/* ERREUR IA */}
      {aiError && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertTriangle
            size={18}
            className="mt-0.5 shrink-0"
          />

          <div>
            <p className="font-semibold">
              Analyse IA impossible
            </p>

            <p className="mt-1">
              {aiError}
            </p>
          </div>
        </div>
      )}

      {/* ANALYSE IA */}
      {aiAnalysis && (
        <div ref={reportRef} className="mb-7 scroll-mt-24 overflow-hidden rounded-3xl border border-ink/5 bg-[var(--kelyani-panel)] shadow-soft">
          {/* ENTÊTE IA */}
          <div className="bg-[#FBF7F0] border border-[#E6D9C4] p-6 text-[#2B1A12] md:p-8">
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
              <div>
                <div className="flex items-center gap-2 text-[#4A2C1D]">
                  <Sparkles size={18} />

                  <span className="text-xs font-semibold uppercase tracking-[0.18em]">
                    Analyse intelligente
                  </span>
                </div>

                <h2 className="mt-2 font-display text-3xl">
                  Votre réputation en résumé
                </h2>

                <p className="mt-2 max-w-2xl text-sm leading-6 text-[#2B1A12]/80">
                  Analyse automatique des avis clients
                  accessibles à votre établissement.
                </p>
              </div>

              <div className="flex items-center gap-3 self-stretch md:self-auto">
              <div className="flex-1 rounded-2xl bg-[#2B1A12]/10 px-6 py-4 text-center">
                <p className="text-xs uppercase tracking-wider text-[#2B1A12]/70">
                  Satisfaction
                </p>

                <p className="mt-1 text-3xl font-semibold text-[#4A2C1D]">
                  {Math.round(
                    aiAnalysis.satisfaction_score
                  )}
                  %
                </p>
              </div>
              <button
                type="button"
                onClick={closeReport}
                className="grid h-11 w-11 shrink-0 place-items-center self-start rounded-full border border-[#E6D9C4] bg-white/70 text-[#4A2C1D] transition hover:bg-white active:scale-95"
                aria-label="Fermer le rapport"
                title="Fermer le rapport"
              >
                <X size={20} />
              </button>
              </div>
            </div>
          </div>

          {/* STATISTIQUES */}
          {aiStatistics && (
            <div className="grid border-b border-ink/5 md:grid-cols-4">
              <div className="p-5 md:border-r border-ink/5">
                <p className="text-xs text-ink/40">
                  Avis analysés
                </p>

                <p className="mt-1 text-2xl font-semibold text-forest">
                  {aiStatistics.total_reviews}
                </p>
              </div>

              <div className="p-5 md:border-r border-ink/5">
                <p className="text-xs text-ink/40">
                  Note moyenne
                </p>

                <p className="mt-1 text-2xl font-semibold text-forest">
                  ⭐ {aiStatistics.average_rating}/5
                </p>
              </div>

              <div className="p-5 md:border-r border-ink/5">
                <p className="text-xs text-ink/40">
                  Avis positifs
                </p>

                <p className="mt-1 text-2xl font-semibold text-forest">
                  {aiStatistics.positive_reviews}
                </p>
              </div>

              <div className="p-5">
                <p className="text-xs text-ink/40">
                  Avis à surveiller
                </p>

                <p className="mt-1 text-2xl font-semibold text-forest">
                  {aiStatistics.negative_reviews}
                </p>
              </div>
            </div>
          )}

          {/* RÉSUMÉ */}
          <div className="p-6 md:p-8">
            <div className="rounded-2xl bg-[#FBF7F0] p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4A2C1D]">
                Synthèse
              </p>

              <p className="mt-3 text-sm leading-7 text-ink/70">
                {aiAnalysis.summary}
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                <span className="rounded-full bg-[var(--kelyani-panel)] px-3 py-1.5 text-xs font-semibold text-forest shadow-sm">
                  Sentiment :{' '}
                  {aiAnalysis.sentiment}
                </span>
              </div>
            </div>

            {/* POINTS FORTS / FAIBLES */}
            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <div className="rounded-2xl border border-ink/5 p-5">
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    size={18}
                    className="text-forest"
                  />

                  <h3 className="font-semibold text-forest">
                    Ce que vos clients apprécient
                  </h3>
                </div>

                {aiAnalysis.strengths.length ? (
                  <ul className="mt-4 space-y-3">
                    {aiAnalysis.strengths.map(
                      (item, index) => (
                        <li
                          key={index}
                          className="flex gap-2 text-sm leading-6 text-ink/65"
                        >
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#E6D9C4]" />

                          <span>{item}</span>
                        </li>
                      )
                    )}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm text-ink/40">
                    Pas assez de données.
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-ink/5 p-5">
                <div className="flex items-center gap-2">
                  <AlertTriangle
                    size={18}
                    className="text-[#7A6556]"
                  />

                  <h3 className="font-semibold text-forest">
                    Ce qui peut être amélioré
                  </h3>
                </div>

                {aiAnalysis.weaknesses.length ? (
                  <ul className="mt-4 space-y-3">
                    {aiAnalysis.weaknesses.map(
                      (item, index) => (
                        <li
                          key={index}
                          className="flex gap-2 text-sm leading-6 text-ink/65"
                        >
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#E6D9C4]" />

                          <span>{item}</span>
                        </li>
                      )
                    )}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm text-ink/40">
                    Aucun problème majeur détecté.
                  </p>
                )}
              </div>
            </div>

            {/* PROBLÈMES RÉCURRENTS */}
            <div className="mt-5 rounded-2xl border border-ink/5 p-5">
              <div className="flex items-center gap-2">
                <Target
                  size={18}
                  className="text-[#4A2C1D]"
                />

                <h3 className="font-semibold text-forest">
                  Problèmes récurrents
                </h3>
              </div>

              {aiAnalysis.recurring_issues.length ? (
                <div className="mt-4 space-y-3">
                  {aiAnalysis.recurring_issues.map(
                    (issue, index) => (
                      <div
                        key={index}
                        className="rounded-xl bg-[#FBF7F0] p-4"
                      >
                        <div className="flex flex-col justify-between gap-2 md:flex-row">
                          <p className="font-semibold text-forest">
                            {issue.topic}
                          </p>

                          <div className="flex flex-wrap gap-2">
                            <span className="rounded-full bg-[var(--kelyani-panel)] px-2.5 py-1 text-[11px] text-ink/55">
                              {issue.frequency}
                            </span>

                            <span className="rounded-full bg-[#f4e4e1] px-2.5 py-1 text-[11px] font-semibold text-[#7A6556]">
                              Priorité {issue.priority}
                            </span>
                          </div>
                        </div>

                        <p className="mt-2 text-sm leading-6 text-ink/60">
                          {issue.explanation}
                        </p>
                      </div>
                    )
                  )}
                </div>
              ) : (
                <p className="mt-4 text-sm text-ink/40">
                  Aucun problème récurrent clairement
                  identifié.
                </p>
              )}
            </div>

            {/* RECOMMANDATIONS */}
            <div className="mt-5 rounded-2xl bg-[#FBF7F0] p-5">
              <div className="flex items-center gap-2">
                <Lightbulb
                  size={18}
                  className="text-[#4A2C1D]"
                />

                <h3 className="font-semibold text-forest">
                  Recommandations IA
                </h3>
              </div>

              {aiAnalysis.recommendations.length ? (
                <div className="mt-4 space-y-3">
                  {aiAnalysis.recommendations.map(
                    (recommendation, index) => (
                      <div
                        key={index}
                        className="rounded-xl bg-[var(--kelyani-panel)] p-4 shadow-sm"
                      >
                        <div className="flex gap-3">
                          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-forest text-xs font-semibold text-[#FBF7F0]">
                            {index + 1}
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-forest">
                                {recommendation.action}
                              </p>

                              <span className="rounded-full bg-[#E6D9C4] px-2.5 py-1 text-[11px] font-semibold text-[#4A2C1D]">
                                {recommendation.priority}
                              </span>
                            </div>

                            <p className="mt-1 text-sm leading-6 text-ink/55">
                              {recommendation.reason}
                            </p>
                          </div>
                        </div>
                      </div>
                    )
                  )}
                </div>
              ) : (
                <p className="mt-4 text-sm text-ink/40">
                  Aucune recommandation disponible.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      <section className="mb-7 overflow-hidden rounded-3xl border border-[#E6D9C4] bg-[#FBF7F0] shadow-xl">
        <div className="border-b border-[#E6D9C4] p-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#4A2C1D]">Google Business</p>
          <h2 className="mt-1 font-display text-2xl text-[#2B1A12]">Avis Google & réponses générées</h2>
          <p className="mt-1 text-xs text-[#2B1A12]/65">L’IA prépare une réponse dès qu’un nouvel avis arrive. Relisez-la, puis publiez-la sur Google — ou laissez-la partir seule en mode automatique.</p>
          {googleReviews.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {([
                ['all', `Tous (${googleReviews.length})`],
                ['unanswered', `Sans réponse (${googleCounts.unanswered})`],
                ['pending', `En attente de validation (${googleCounts.pending})`],
                ['answered', `Répondus (${googleCounts.answered})`],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setGoogleFilter(key)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${googleFilter === key ? 'border-[#4A2C1D] bg-[#4A2C1D] text-[#FBF7F0]' : 'border-[#E6D9C4] bg-[#F4EBDD] text-[#2B1A12]/75'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="space-y-3 p-6">
          {googleReviews.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E6D9C4] p-8 text-center text-xs text-[#2B1A12]/60">Aucun avis Google synchronisé.</div>
          ) : visibleGoogleReviews.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#E6D9C4] p-8 text-center text-xs text-[#2B1A12]/60">Aucun avis dans ce filtre.</div>
          ) : visibleGoogleReviews.map((review) => {
            const replyState = googleReplyState(review);
            const badge = {
              answered: { label: 'Répondu', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
              pending: { label: 'En attente de validation', className: 'bg-amber-50 text-amber-700 border-amber-200' },
              failed: { label: 'Échec de génération', className: 'bg-red-50 text-red-700 border-red-200' },
              unanswered: { label: 'Sans réponse', className: 'bg-[#E6D9C4]/40 text-[#4A2C1D] border-[#E6D9C4]' },
            }[replyState];
            if (replyState === 'answered' && review.reply_auto_published) {
              badge.label = 'Publiée automatiquement';
            }
            const ratingMap: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
            const ratingValue = ratingMap[String(review.star_rating ?? '').toUpperCase()] ?? Number(review.star_rating ?? 0);
            return (
              <article key={review.id} className="rounded-2xl border border-[#E6D9C4] bg-[#F4EBDD] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-[#2B1A12]">{review.reviewer_display_name || 'Client Google'} <span className="ml-2 text-[#4A2C1D]">{'★'.repeat(Math.max(0, ratingValue))}</span></div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${badge.className}`}>{badge.label}</span>
                    {review.review_created_at && <span className="text-[10px] text-[#2B1A12]/55">{new Date(review.review_created_at).toLocaleDateString('fr-FR')}</span>}
                  </div>
                </div>
                <p className="mt-3 text-sm leading-6 text-[#2B1A12]/85">{review.comment || 'Avis sans commentaire.'}</p>
                <div className="mt-4 rounded-2xl border border-[#4A2C1D]/15 bg-[#E6D9C4]/5 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#4A2C1D]">
                    {replyState === 'answered'
                      ? (review.reply_auto_published ? 'Publiée automatiquement sur Google par l’IA' : 'Réponse publiée sur Google')
                      : replyState === 'pending' ? 'Réponse proposée par l’IA — relisez puis validez' : 'Réponse à préparer'}
                  </p>
                  {replyState === 'answered' ? (
                    <p className="mt-2 text-sm leading-6 text-[#2B1A12]/85">{review.owner_reply}</p>
                  ) : (
                    <>
                      <textarea
                        value={review.reply_draft ?? ''}
                        onChange={(event) => updateGoogleReview(review.id, { reply_draft: event.target.value })}
                        rows={4}
                        placeholder="Générez une réponse avec l’IA ou rédigez-la ici…"
                        className="mt-2 w-full rounded-xl border border-[#E6D9C4] bg-[#FBF7F0] p-3 text-sm leading-6 text-[#2B1A12] placeholder:text-[#2B1A12]/50 focus:border-[#4A2C1D]/50 focus:outline-none"
                      />
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={replyActionId === review.id}
                          onClick={() => void runGoogleReplyAction(review.id, 'generate')}
                          className="inline-flex items-center gap-2 rounded-lg border border-[#4A2C1D]/30 px-3 py-2 text-xs font-semibold text-[#4A2C1D] disabled:opacity-50"
                        >
                          <Sparkles size={13} />
                          {replyActionId === review.id ? 'Traitement…' : review.reply_draft?.trim() ? 'Régénérer avec l’IA' : 'Générer avec l’IA'}
                        </button>
                        <button
                          type="button"
                          disabled={replyActionId === review.id || !review.reply_draft?.trim()}
                          onClick={() => void runGoogleReplyAction(review.id, 'save', review.reply_draft ?? '')}
                          className="rounded-lg border border-[#2B1A12]/10 px-3 py-2 text-xs text-[#2B1A12]/85 disabled:opacity-50"
                        >
                          Enregistrer
                        </button>
                        <button
                          type="button"
                          disabled={replyActionId === review.id || !review.reply_draft?.trim()}
                          onClick={() => void runGoogleReplyAction(review.id, 'publish', review.reply_draft?.trim() ?? '')}
                          className="rounded-lg bg-[#4A2C1D] px-3 py-2 text-xs font-semibold text-[#FBF7F0] disabled:opacity-50"
                        >
                          {replyActionId === review.id ? 'Publication…' : 'Valider et publier'}
                        </button>
                      </div>
                    </>
                  )}
                  {replyNotice?.id === review.id && (
                    <p className={`mt-2 text-xs ${replyNotice.type === 'error' ? 'text-red-700' : 'text-emerald-700'}`}>{replyNotice.text}</p>
                  )}
                  {replyState === 'failed' && review.reply_error && replyNotice?.id !== review.id && <p className="mt-2 text-xs text-red-700">{review.reply_error}</p>}
                  {review.owner_reply_updated_at && <p className="mt-2 text-[10px] text-[#2B1A12]/55">{new Date(review.owner_reply_updated_at).toLocaleString('fr-FR')}</p>}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* FILTRES */}
      <div className="rounded-2xl border border-ink/5 bg-[var(--kelyani-panel)] p-4 shadow-soft">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-ink/30"
              size={17}
            />

            <input
              value={search}
              onChange={(e) =>
                setSearch(e.target.value)
              }
              placeholder="Rechercher dans les avis…"
              className="w-full rounded-xl border border-ink/10 bg-[#fbfaf7] py-3 pl-10 pr-3 text-sm outline-none focus:ring-2 focus:ring-[#4A2C1D]"
            />
          </div>

          <div className="flex gap-2 overflow-auto">
            <select
              value={status}
              onChange={(e) =>
                setStatus(e.target.value)
              }
              className="rounded-xl border border-ink/10 bg-[#fbfaf7] px-3 py-3 text-xs outline-none"
            >
              <option>Tous</option>
              <option>Nouveau</option>
              <option>En cours</option>
              <option>Traité</option>
            </select>

            <select
              value={rating}
              onChange={(e) =>
                setRating(e.target.value)
              }
              className="rounded-xl border border-ink/10 bg-[#fbfaf7] px-3 py-3 text-xs outline-none"
            >
              <option value="Tous">
                Toutes les notes
              </option>

              {[5, 4, 3, 2, 1].map((n) => (
                <option
                  key={n}
                  value={n}
                >
                  ⭐ {n}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2 text-xs text-ink/40">
          <SlidersHorizontal size={14} />

          {filtered.length} avis affiché
          {filtered.length > 1 ? 's' : ''}
        </div>
      </div>

      {/* LISTE DES AVIS */}
      <div className="mt-5 space-y-3">
        {filtered.map((review) => (
          <div
            key={review.id}
            className="rounded-2xl border border-ink/5 bg-[var(--kelyani-panel)] p-5 shadow-soft"
          >
            <div className="flex flex-col justify-between gap-3 sm:flex-row">
              <div className="flex items-center gap-3">
                <Stars rating={review.rating} />

                <span className="text-xs font-semibold text-forest">
                  {review.establishment?.name}
                </span>
              </div>

              <span className="text-xs text-ink/35">
                {new Date(
                  review.created_at
                ).toLocaleString('fr-FR', {
                  dateStyle: 'medium',
                })}
              </span>
            </div>

            <p className="mt-4 text-sm leading-6 text-ink/70">
              {review.comment ||
                'Avis positif sans commentaire.'}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ink/5 pt-3">
              <div className="text-xs text-ink/45">
                {review.name || 'Client anonyme'}

                {review.email &&
                  ` · ${review.email}`}

                {review.phone &&
                  ` · ${review.phone}`}
              </div>

              <span className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                review.status === 'Nouveau'
                  ? 'bg-[#f4e4e1] text-[#7A6556]'
                  : review.status === 'En cours'
                    ? 'bg-[#E6D9C4] text-[#4A2C1D]'
                    : 'bg-[#e5eee9] text-forest'
              }`}>{review.status}</span>
            </div>
          </div>
        ))}

        {!filtered.length && (
          <div className="rounded-2xl border border-dashed border-ink/15 py-20 text-center text-sm text-ink/40">
            Aucun avis ne correspond à vos filtres.
          </div>
        )}
      </div>
    </div>
  );
}
