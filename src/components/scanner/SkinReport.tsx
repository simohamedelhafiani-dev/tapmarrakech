import { Printer } from 'lucide-react';
import SkinRadar from '@/components/scanner/SkinRadar';

export type SkinResult = {
  resume: string;
  criteres: { nom: string; niveau: number; note: string }[];
  soins: { nom: string; pourquoi: string }[];
  dermatologue: boolean;
};

const LEVELS = ['Très léger', 'Léger', 'Modéré', 'Marqué', 'Très marqué'];
const TONE = ['#3F7D62', '#6E8F4E', '#B58A2B', '#C0662F', '#A8402F'];

/** 100 = aucun des critères n'est visible ; calculé à partir des niveaux de 1 à 5. */
export const skinScore = (criteres: { niveau: number }[]) =>
  criteres.length ? Math.round(100 - (criteres.reduce((sum, c) => sum + c.niveau - 1, 0) / (criteres.length * 4)) * 100) : 0;

/** Compte rendu d'un scan, présenté comme une fiche de cabinet et imprimable. */
export default function SkinReport({ id, date, name, result, previous, portrait, mirrored }: {
  id: string; date: string; name: string; result: SkinResult; previous?: SkinResult; portrait?: string; mirrored?: boolean;
}) {
  const score = skinScore(result.criteres);
  const delta = previous ? score - skinScore(previous.criteres) : null;
  const print = (button: HTMLElement) => {
    const report = button.closest('.skin-report');
    if (!report) return;
    report.classList.add('skin-printing');
    window.addEventListener('afterprint', () => report.classList.remove('skin-printing'), { once: true });
    window.print();
  };
  return (
    <div className="skin-report overflow-hidden rounded-2xl border border-[#D5DEDC] bg-white text-[#14262B]">
      <header className="flex flex-wrap items-end justify-between gap-2 bg-[#123036] px-4 py-4 text-white">
        <div>
          <h3 className="text-lg font-semibold">Compte rendu d’analyse de peau</h3>
          <p className="text-sm text-white/75">{name}, {new Date(date).toLocaleDateString('fr-FR', { dateStyle: 'long' })}</p>
        </div>
        <p className="text-xs tabular-nums text-white/60">Réf. {id.slice(0, 8).toUpperCase()}</p>
      </header>

      <div className="space-y-5 p-4">
        <div className="flex flex-wrap items-center justify-center gap-5">
          {portrait && <img src={portrait} alt="Photo de face" className={`aspect-[3/4] w-32 rounded-xl object-cover ${mirrored ? '-scale-x-100' : ''}`} />}
          <div className="text-center">
            <p className="text-6xl font-light tabular-nums">{score}<span className="text-xl text-[#14262B]/50">/100</span></p>
            <p className="text-sm font-semibold">Indice de peau</p>
            {delta !== null && <p className="text-xs text-[#14262B]/60">{delta === 0 ? 'Stable' : `${delta > 0 ? '+' : ''}${delta} points`} depuis le dernier scan</p>}
          </div>
          <p className="min-w-[220px] max-w-prose flex-1 text-base">{result.resume}</p>
        </div>

        <section>
          <h4 className="border-b border-[#D5DEDC] pb-1 font-semibold">Mesures visuelles</h4>
          <ul>
            {[...result.criteres].sort((a, b) => b.niveau - a.niveau).map((c) => (
              <li key={c.nom} className="grid grid-cols-[1fr_auto] gap-x-3 border-b border-[#EDF1F0] py-2.5">
                <p className="text-sm font-semibold">{c.nom}</p>
                <p className="text-sm font-semibold" style={{ color: TONE[c.niveau - 1] }}>{LEVELS[c.niveau - 1]} ({c.niveau}/5)</p>
                <div className="col-span-2 my-1.5 flex gap-0.5" aria-hidden>
                  {[1, 2, 3, 4, 5].map((n) => <span key={n} className="h-1.5 flex-1" style={{ background: n <= c.niveau ? TONE[c.niveau - 1] : '#E5ECEA' }} />)}
                </div>
                <p className="col-span-2 text-xs text-[#14262B]/70">{c.note}</p>
              </li>
            ))}
          </ul>
        </section>

        <SkinRadar current={result.criteres} previous={previous?.criteres} />
        {previous && <p className="text-center text-xs text-[#14262B]/60">En pointillés : le scan précédent.</p>}

        <section>
          <h4 className="border-b border-[#D5DEDC] pb-1 font-semibold">Protocole conseillé</h4>
          <ol className="mt-2 space-y-2">
            {result.soins.map((s, i) => (
              <li key={s.nom} className="flex gap-3 rounded-lg bg-[#EFF4F3] p-3 text-sm">
                <span className="font-semibold tabular-nums">{i + 1}.</span>
                <span><b className="block">{s.nom}</b>{s.pourquoi}</span>
              </li>
            ))}
          </ol>
        </section>

        {result.dermatologue && <p className="rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm">Un point mérite l’avis d’un dermatologue avant tout soin.</p>}
        <footer className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-prose text-xs text-[#14262B]/60">Analyse visuelle par intelligence artificielle, à visée cosmétique. Elle ne remplace pas l’avis d’un dermatologue.</p>
          <button type="button" onClick={(e) => print(e.currentTarget)} className="skin-no-print flex items-center gap-2 rounded-lg border border-[#123036] px-3 py-2 text-sm font-semibold">
            <Printer size={16} /> Imprimer ou PDF
          </button>
        </footer>
      </div>
    </div>
  );
}
