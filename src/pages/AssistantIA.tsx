import { ArrowUpRight, BrainCircuit, Gift, MessageSquareText, UtensilsCrossed } from 'lucide-react';
import { Link } from 'react-router-dom';

const tools = [
  {
    to: '/dashboard/menu',
    title: 'Menu assisté par IA',
    description: 'Accédez à la création et à l’amélioration de votre menu.',
    icon: UtensilsCrossed,
    label: 'Ouvrir le menu',
  },
  {
    to: '/dashboard/promotions',
    title: 'Promotions intelligentes',
    description: 'Préparez vos offres et campagnes de promotion.',
    icon: Gift,
    label: 'Gérer les promotions',
  },
  {
    to: '/dashboard/reviews',
    title: 'Avis clients',
    description: 'Consultez les retours clients pour identifier les sujets à traiter.',
    icon: MessageSquareText,
    label: 'Consulter les avis',
  },
];

export default function AssistantIA() {
  return (
    <section className="space-y-8">
      <header className="ky-fluid-hero ky-fluid-page-hero rounded-3xl border border-[#4A2C1D]/20 bg-gradient-to-br from-[#E6D9C4] via-[#F4EBDD] to-[#F4EBDD] p-6 sm:p-9">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#4A2C1D]/25 bg-[#E6D9C4]/10 px-3 py-1.5 text-xs font-semibold text-[#4A2C1D]">
          <BrainCircuit size={15} /> Espace IA
        </div>
        <h1 className="max-w-2xl font-display text-3xl text-[#2B1A12] sm:text-4xl">Votre espace d’outils intelligents</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#2B1A12]/75">
          Retrouvez ici les outils KELYANI qui vous aident à travailler sur votre menu,
          vos promotions et les retours de vos clients.
        </p>
      </header>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {tools.map(({ to, title, description, icon: Icon, label }) => (
          <article key={to} className="flex min-h-[220px] flex-col rounded-2xl border border-[#E6D9C4] bg-[#F4EBDD] p-5">
            <div className="mb-5 grid h-11 w-11 place-items-center rounded-xl border border-[#4A2C1D]/20 bg-[#4A2C1D]/10 text-[#4A2C1D]">
              <Icon size={20} />
            </div>
            <h2 className="text-lg font-semibold text-[#2B1A12]">{title}</h2>
            <p className="mt-2 flex-1 text-sm leading-6 text-[#2B1A12]/70">{description}</p>
            <Link to={to} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#4A2C1D] hover:text-[#4A2C1D]">
              {label} <ArrowUpRight size={16} />
            </Link>
          </article>
        ))}
      </div>
    </section>
  );
}
