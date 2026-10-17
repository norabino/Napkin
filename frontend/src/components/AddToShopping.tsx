'use client';

import { useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { Loader2, ShoppingCart } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { Recipe } from '@/lib/types';

const field = 'bg-slate-900 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-100 focus:border-emerald-500 outline-none';
const outline = 'w-full border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/10 rounded-lg py-1.5 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50';

const addedToast = () =>
  toast.success(
    <span>
      Ajouté à votre liste de courses ·{' '}
      <Link href="/shopping" className="underline">
        voir
      </Link>
    </span>
  );

// « Ajouter à ma liste de courses » : ingrédients d'une recette enregistrée (au prorata des portions)…
export function AddRecipeToShopping({ recipe }: { recipe: Recipe }) {
  const [open, setOpen] = useState(false);
  const [portions, setPortions] = useState(String(recipe.servings));
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number.parseFloat(portions.replace(',', '.'));
    if (!(n > 0)) return toast.error('Nombre de portions invalide.');
    setSaving(true);
    try {
      await apiFetch(`/api/shopping/recipes/${recipe.id}`, { method: 'POST', body: { portions: n } });
      addedToast();
      setOpen(false);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className={outline}>
        <ShoppingCart className="w-3.5 h-3.5" /> Ajouter à ma liste de courses
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <label className="text-[11px] text-slate-400">
        Pour combien de portions ?
        <input inputMode="decimal" value={portions} onChange={(e) => setPortions(e.target.value)} className={`${field} block w-20 mt-0.5`} autoFocus />
      </label>
      <button disabled={saving} className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-1.5 text-xs disabled:opacity-50 flex items-center gap-1">
        {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Ajouter à la liste
      </button>
      <button type="button" onClick={() => setOpen(false)} className="text-xs text-slate-400 px-2 py-1.5">
        Annuler
      </button>
    </form>
  );
}

// … ou les ingrédients en cours d'édition (éditeur de recette, avant enregistrement)
export function AddIngredientsToShopping({ items, disabled }: { items: { foodId: string; grams: number }[]; disabled?: boolean }) {
  const [saving, setSaving] = useState(false);
  const add = async () => {
    setSaving(true);
    try {
      await apiFetch('/api/shopping', { method: 'POST', body: { items } });
      addedToast();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <button type="button" onClick={add} disabled={disabled || saving || items.length === 0} className={outline}>
      {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShoppingCart className="w-3.5 h-3.5" />} Ajouter à ma liste de courses
    </button>
  );
}
