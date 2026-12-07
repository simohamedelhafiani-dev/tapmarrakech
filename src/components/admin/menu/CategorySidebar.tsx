import { useState } from 'react';
import { CheckCircle2, CircleOff, Plus } from 'lucide-react';
import type { MenuCategory } from '@/hooks/useMenuManager';
import { friendlyError } from '@/lib/userError';

type CategorySidebarProps = {
  categories: MenuCategory[];
  selectedCategoryId: string;
  saving: boolean;
  onSelect: (categoryId: string) => void;
  onAdd: (input: { name: string; description?: string | null; active?: boolean }) => Promise<MenuCategory>;
  onToggleActive: (categoryId: string) => Promise<MenuCategory>;
};

export default function CategorySidebar({
  categories,
  selectedCategoryId,
  saving,
  onSelect,
  onAdd,
  onToggleActive,
}: CategorySidebarProps) {
  const [actionError, setActionError] = useState<string | null>(null);

  const addCategory = async () => {
    const name = window.prompt('Nom de la catégorie');
    if (!name?.trim()) return;
    setActionError(null);
    try {
      await onAdd({ name: name.trim() });
    } catch (error) {
      setActionError(friendlyError(error, 'Impossible de créer la catégorie.'));
    }
  };

  const toggleCategory = async (categoryId: string) => {
    setActionError(null);
    try {
      await onToggleActive(categoryId);
    } catch (error) {
      setActionError(friendlyError(error, 'Impossible de modifier le statut.'));
    }
  };

  return (
    <aside className="min-w-0 rounded-3xl border border-[#2B1A12]/5 bg-[#FBF7F0] shadow-sm lg:sticky lg:top-4 lg:self-start">
      <div className="border-b border-[#2B1A12]/5 p-4">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-electric">Navigation</p>
        <div className="mt-1 flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-forest">Catégories</h3>
          <button
            type="button"
            onClick={() => void addCategory()}
            disabled={saving}
            className="grid h-8 w-8 place-items-center rounded-xl bg-forest text-[#FBF7F0] disabled:opacity-40"
            title="Ajouter une catégorie"
          >
            <Plus size={15} />
          </button>
        </div>
      </div>

      {actionError && (
        <div className="mx-3 mt-3 rounded-xl bg-red-50 px-3 py-2.5 text-xs text-red-700">
          {actionError}
        </div>
      )}

      <div className="max-h-[60dvh] space-y-1 overflow-y-auto p-2 lg:max-h-[calc(100dvh-260px)]">
        {categories.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-[#2B1A12]/65">
            Aucune catégorie.
          </div>
        ) : (
          categories.map((category, index) => {
            const selected = category.id === selectedCategoryId;
            return (
              <div
                key={category.id}
                className={[
                  'flex w-full items-center gap-2 rounded-2xl px-2 py-2 transition',
                  selected
                    ? 'bg-forest text-[#FBF7F0] shadow-sm'
                    : 'text-forest hover:bg-[#2B1A12]/[.04]',
                  !category.active ? 'opacity-60' : '',
                ].join(' ')}
              >
                <button
                  type="button"
                  onClick={() => onSelect(category.id)}
                  disabled={saving}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-1 py-1 text-left"
                >
                  <span className={[
                    'grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[10px] font-bold',
                    selected ? 'bg-[#2B1A12]/10 text-[#2B1A12]' : 'bg-[#2B1A12]/[.04] text-forest',
                  ].join(' ')}>
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold">{category.name}</span>
                    <span className={selected ? 'text-[10px] text-[#2B1A12]/80' : 'text-[10px] text-[#2B1A12]/60'}>
                      {category.active ? 'Actif' : 'Inactif'}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void toggleCategory(category.id)}
                  disabled={saving}
                  title={category.active ? 'Désactiver la catégorie' : 'Activer la catégorie'}
                  aria-label={category.active ? 'Désactiver la catégorie' : 'Activer la catégorie'}
                  className={[
                    'grid h-8 w-8 shrink-0 place-items-center rounded-xl transition disabled:opacity-40',
                    selected
                      ? 'bg-[#2B1A12]/10 text-[#2B1A12] hover:bg-[#2B1A12]/20'
                      : 'bg-forest text-[#FBF7F0] shadow-sm hover:brightness-110',
                  ].join(' ')}
                >
                  {category.active ? <CircleOff size={14} /> : <CheckCircle2 size={14} />}
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
