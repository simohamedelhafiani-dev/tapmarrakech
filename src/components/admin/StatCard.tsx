import { TrendingDown, TrendingUp } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

type StatCardProps = {
  label: string;
  value: string | number;
  icon: LucideIcon;
  iconTone?: 'indigo' | 'emerald' | 'amber';
  trend?: number;
  trendLabel?: string;
  hint?: string;
};

const iconToneClasses: Record<NonNullable<StatCardProps['iconTone']>, string> = {
  indigo: 'bg-[#E6D9C4] text-[#4A2C1D]',
  emerald: 'bg-[#E6D9C4] text-[#4A2C1D]',
  amber: 'bg-[#E6D9C4] text-[#4A2C1D]',
};

function TrendIndicator({ value, label }: { value: number; label?: string }) {
  const positive = value >= 0;
  const Icon = positive ? TrendingUp : TrendingDown;

  return (
    <div className={['mt-3 inline-flex items-center gap-1.5 text-xs font-semibold', positive ? 'text-[#4A2C1D]' : 'text-[#7A6556]'].join(' ')}>
      <Icon size={14} strokeWidth={2.1} />
      <span>{positive ? '+' : ''}{value.toFixed(0)}%{label ? ` ${label}` : ' vs période précédente'}</span>
    </div>
  );
}

export default function StatCard({ label, value, icon: Icon, iconTone = 'indigo', trend, trendLabel, hint }: StatCardProps) {
  return (
    <article
      className="group relative overflow-hidden rounded-2xl border border-[#4A2C1D]/40 bg-[#E6D9C4] p-6 shadow-[0_18px_45px_rgba(74,44,29,0.019),0_3px_10px_rgba(74,44,29,0.016)] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:border-[#4A2C1D]/15 hover:shadow-[0_24px_55px_rgba(74,44,29,0.026),0_5px_14px_rgba(74,44,29,0.019)]"
    >
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0">
          <p className="text-sm font-medium tracking-[-0.01em] text-[#7A6556]">{label}</p>
          <p
            data-no-translate
            className="mt-3 text-[30px] font-semibold leading-none tracking-[-0.035em] text-[#2B1A12]"
          >
            {value}
          </p>
          {typeof trend === 'number' ? <TrendIndicator value={trend} label={trendLabel} /> : hint ? <p className="mt-3 text-xs font-medium text-[#7A6556]">{hint}</p> : null}
        </div>
        <div className={['grid h-11 w-11 shrink-0 place-items-center rounded-xl', iconToneClasses[iconTone]].join(' ')}>
          <Icon size={20} strokeWidth={1.9} />
        </div>
      </div>
      <div className="pointer-events-none absolute -right-10 -top-10 h-24 w-24 rounded-full bg-[#E6D9C4]/[0.025] blur-2xl transition-opacity duration-200 group-hover:opacity-100" />
    </article>
  );
}

