import { useEffect, useState } from 'react';
import { Check, ImagePlus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { MenuCategory, MenuItem } from '@/hooks/useMenuManager';

type ItemEditorProps = {
  establishmentId: string;
  categories: MenuCategory[];
  category: MenuCategory | null;
  items: MenuItem[];
  saving: boolean;
  onAdd: (input: { category_id: string; name: string; description?: string | null; price: number; image_url?: string | null; active?: boolean }) => Promise<MenuItem>;
  onUpdate: (itemId: string, input: { name?: string; description?: string | null; price?: number; image_url?: string | null; active?: boolean }) => Promise<MenuItem>;
  onMove: (itemId: string, categoryId: string) => Promise<MenuItem>;
  onToggleActive: (itemId: string) => Promise<MenuItem>;
  onDelete: (itemId: string) => Promise<boolean>;
};

export default function ItemEditor({
  establishmentId,
  categories,
  category,
  items,
  saving,
  onAdd,
  onUpdate,
  onMove,
  onToggleActive,
  onDelete,
}: ItemEditorProps) {
  const activeCategories = categories.filter(c => c.active);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', price: '', image_url: '' });
  const [formCategoryId, setFormCategoryId] = useState(category?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!category) {
      setEditingId(null);
      setAdding(false);
      setFormCategoryId('');
      return;
    }
    if (!editingId && !adding) setFormCategoryId(category.id);
  }, [category, editingId, adding]);

  const reset = () => {
    setEditingId(null);
    setAdding(false);
    setForm({ name: '', description: '', price: '', image_url: '' });
    setFormCategoryId(category?.id ?? '');
    setError(null);
  };

  const startEdit = (item: MenuItem) => {
    setEditingId(item.id);
    setAdding(false);
    setFormCategoryId(item.category_id);
    setForm({
      name: item.name,
      description: item.description ?? '',
      price: String(item.price ?? ''),
      image_url: item.image_url ?? '',
    });
    setError(null);
  };

  const startAdd = () => {
    if (!category) return;
    reset();
    setAdding(true);
    setFormCategoryId(category.id);
  };

  const upload = async (file: File) => {
    if (!editingId) {
      setError('Enregistre d’abord l’article avant d’ajouter une photo.');
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      if (!['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
        throw new Error('Format image accepté : JPG, PNG ou WebP.');
      }
      if (file.size > 5 * 1024 * 1024) throw new Error('Image trop lourde : 5 Mo maximum.');
      const path = establishmentId + '/' + editingId + '-' + Date.now() + '.' + ext;
      const { error: uploadError } = await supabase.storage
        .from('menu-images')
        .upload(path, file, { upsert: true, contentType: file.type, cacheControl: '31536000' });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from('menu-images').getPublicUrl(path);
      setForm(current => ({ ...current, image_url: data.publicUrl }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Impossible d’envoyer la photo.');
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setError(null);
    try {
      const name = form.name.trim();
      const price = Number(form.price);
      if (!name) throw new Error('Le nom de l’article est obligatoire.');
      if (!Number.isFinite(price) || price < 0) throw new Error('Le prix doit être positif ou nul.');
      if (!formCategoryId) throw new Error('Sélectionne une catégorie active.');

      if (editingId) {
        const current = items.find(item => item.id === editingId);
        if (!current) throw new Error('Article introuvable.');
        await onUpdate(editingId, {
          name,
          description: form.description,
          price,
          image_url: form.image_url || null,
        });
        if (current.category_id !== formCategoryId) {
          await onMove(editingId, formCategoryId);
        }
      } else {
        await onAdd({
          category_id: formCategoryId,
          name,
          description: form.description,
          price,
          image_url: form.image_url || null,
        });
      }

      reset();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Impossible d’enregistrer l’article.');
    }
  };

  if (!category) {
    return (
      <section className="min-w-0 rounded-3xl border border-dashed border-[#2B1A12]/10 bg-[#2B1A12]/[.03] p-8 text-center">
        <p className="text-sm font-semibold text-[#2B1A12]">Sélectionne une catégorie</p>
        <p className="mt-1 text-xs text-[#2B1A12]/65">Les articles apparaîtront ici.</p>
      </section>
    );
  }

  return (
    <section className="min-w-0 rounded-3xl border border-[#2B1A12]/5 bg-[#FBF7F0] shadow-sm">
      <div className="border-b border-[#2B1A12]/5 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#4A2C1D]">Édition</p>
            <h3 className="mt-1 text-xl font-semibold text-[#2B1A12]">{category.name}</h3>
            <p className="mt-1 text-xs text-[#2B1A12]/65">
              {items.length} article{items.length > 1 ? 's' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={startAdd}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-forest px-3 py-2 text-[11px] font-semibold text-[#FBF7F0] disabled:opacity-40"
          >
            <Plus size={14} /> Ajouter
          </button>
        </div>
      </div>

      {error && (
        <div className="mx-5 mt-4 rounded-xl border border-red-400/20 bg-red-50/40 px-4 py-3 text-xs text-red-700">{error}</div>
      )}

      {(adding || editingId) && (
        <div className="mx-5 mt-5 rounded-2xl border border-forest/10 bg-[#FBF7F0] p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-forest">
              {editingId ? 'Modifier l’article' : 'Nouvel article'}
            </h4>
            <button type="button" onClick={reset} className="text-[#2B1A12]/70"><X size={16} /></button>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Nom de l’article" className="rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] px-4 py-3 text-sm text-[#2B1A12] placeholder:text-[#2B1A12]/55" />
            <input value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} placeholder="Prix (DH)" type="number" min="0" className="rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] px-4 py-3 text-sm text-[#2B1A12] placeholder:text-[#2B1A12]/55" />
            <textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Description" className="min-h-24 rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] px-4 py-3 text-sm text-[#2B1A12] placeholder:text-[#2B1A12]/55 focus:border-[#4A2C1D] focus:outline-none md:col-span-2" />
            <select value={formCategoryId} onChange={e => setFormCategoryId(e.target.value)} className="rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] px-4 py-3 text-sm text-[#2B1A12] placeholder:text-[#2B1A12]/55">
              {activeCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {editingId && (
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => e.target.files?.[0] && void upload(e.target.files[0])} disabled={uploading} className="rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] px-3 py-2 text-xs text-[#2B1A12]" />
            )}
          </div>

          {form.image_url && <img src={form.image_url} alt="" className="mt-3 h-24 w-24 rounded-xl object-cover" />}

          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={reset} className="rounded-xl bg-[#FBF7F0] px-4 py-2.5 text-xs font-semibold">Annuler</button>
            <button type="button" onClick={() => void save()} disabled={saving || uploading} className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2.5 text-xs font-semibold text-[#FBF7F0] disabled:opacity-40">
              <Check size={14} /> Enregistrer
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2 p-5">
        {items.length === 0 && !adding && (
          <div className="rounded-2xl border border-dashed border-[#2B1A12]/10 bg-[#FBF7F0] p-8 text-center text-xs text-[#2B1A12]/65">
            Aucun article dans cette catégorie.
          </div>
        )}

        {items.map((item, index) => (
          <div key={item.id} className="flex flex-col gap-3 rounded-2xl border border-[#2B1A12]/5 bg-[#FBF7F0] p-4 md:flex-row md:items-center">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#EFE4D2] text-xs font-bold text-forest">{index + 1}</div>
            {item.image_url ? (
              <img src={item.image_url} alt="" className="h-12 w-12 rounded-xl object-cover" />
            ) : (
              <div className="grid h-12 w-12 place-items-center rounded-xl bg-[#EFE4D2] text-[#2B1A12]/55"><ImagePlus size={17} /></div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-forest">{item.name}</p>
              <p className="text-[11px] text-[#2B1A12]/65">{item.price} DH · {item.active ? 'Actif' : 'Inactif'}</p>
              {item.description && <p className="mt-1 truncate text-xs text-[#2B1A12]/70">{item.description}</p>}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => startEdit(item)} disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-[#E6D9C4] px-3 py-2 text-[11px] font-semibold text-[#2B1A12] disabled:opacity-40">
                <Pencil size={13} /> Modifier
              </button>
              <button type="button" onClick={() => void onToggleActive(item.id)} disabled={saving} className={item.active ? 'rounded-full bg-[#E6D9C4]/10 px-3 py-1.5 text-[10px] font-semibold text-[#4A2C1D]' : 'rounded-full bg-ink/10 px-3 py-1.5 text-[10px] font-semibold text-[#2B1A12]/70'}>
                {item.active ? 'Actif' : 'Inactif'}
              </button>
              <button type="button" onClick={() => void onDelete(item.id)} disabled={saving} className="grid h-8 w-8 place-items-center rounded-lg bg-[#EFE4D2] text-[#2B1A12]/70 hover:text-red-700 disabled:opacity-40">
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

