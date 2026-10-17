'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { ChefHat, Coffee, Cookie, Loader2, Plus, Send, Trash2, UserRound, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Recipe, RecipeCategory } from '@/lib/types';
import RecipeCard from '@/components/RecipeCard';

// Onglet Recettes.
// - Clara : ses recettes, à partager aux patients depuis l'onglet Discussions ;
// - patient : ses recettes et celles envoyées par Clara, consommables directement (journal du jour).
export default function RecipesPage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const isDietitian = session?.user.role === 'DIETITIAN';

  useEffect(() => {
    if (ready && !session) router.replace('/login');
  }, [ready, session, router]);

  const load = useCallback(async () => {
    try {
      setRecipes(await apiFetch<Recipe[]>('/api/recipes'));
    } catch (err: any) {
      toast.error(err.message);
    }
  }, []);

  useEffect(() => {
    if (session) load();
  }, [session?.user.id, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const meId = session?.user.id;
  const onDeleted = (id: string) => setRecipes((l) => l?.filter((x) => x.id !== id) ?? l);
  const onChanged = (recipe: Recipe) => setRecipes((l) => l?.map((x) => (x.id === recipe.id ? recipe : x)) ?? l);

  if (!recipes || !session) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 pb-10 space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <ChefHat className="w-6 h-6 text-emerald-400" /> {isDietitian ? 'Mes recettes' : 'Recettes'}
        </h1>
        <Link
          href="/recipes/create"
          className="text-sm font-medium bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 px-4 py-2 rounded-lg border border-emerald-500/20 flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Créer une recette
        </Link>
      </div>
      <FilterBar recipes={recipes} value={filter} onChange={setFilter} />

      {isDietitian ? (
        <>
          <p className="text-sm text-slate-400">
            Partagez une recette depuis l&apos;onglet Discussions (bouton toque sous le fil) : le patient la voit avec ses valeurs nutritionnelles et peut
            l&apos;ajouter à son journal.
          </p>
          <RecipeGrid recipes={recipes} filter={filter} empty="Aucune recette pour le moment." owned onDeleted={onDeleted} onChanged={onChanged} />
        </>
      ) : (
        <>
          <RecipeSection title="Envoyées par Clara" Icon={Send}>
            <RecipeGrid recipes={recipes.filter((r) => r.creatorId !== meId)} filter={filter} empty="Clara ne vous a pas encore envoyé de recette." canLog />
          </RecipeSection>
          <RecipeSection title="Mes recettes" Icon={UserRound}>
            <RecipeGrid
              recipes={recipes.filter((r) => r.creatorId === meId)}
              filter={filter}
              empty="Vous n'avez pas encore créé de recette."
              canLog
              owned
              onDeleted={onDeleted}
              onChanged={onChanged}
            />
          </RecipeSection>
        </>
      )}
    </div>
  );
}

function RecipeSection({ title, Icon, children }: { title: string; Icon: LucideIcon; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400 flex items-center gap-2">
        <Icon className="w-4 h-4 text-emerald-400" /> {title}
      </h2>
      {children}
    </section>
  );
}

type Filter = 'ALL' | RecipeCategory;

const FILTERS: { value: Filter; label: string; Icon: LucideIcon }[] = [
  { value: 'ALL', label: 'Toutes', Icon: ChefHat },
  { value: 'BREAKFAST', label: 'Petit-déjeuner', Icon: Coffee },
  { value: 'SNACK', label: 'Collations', Icon: Cookie },
  { value: 'MEAL', label: 'Repas', Icon: UtensilsCrossed },
];

// Pastilles de filtre par catégorie, avec le nombre de recettes de chacune
function FilterBar({ recipes, value, onChange }: { recipes: Recipe[]; value: Filter; onChange: (f: Filter) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par catégorie">
      {FILTERS.map(({ value: v, label, Icon }) => {
        const count = v === 'ALL' ? recipes.length : recipes.filter((r) => r.category === v).length;
        const active = value === v;
        return (
          <button
            key={v}
            onClick={() => onChange(v)}
            aria-pressed={active}
            className={`text-sm rounded-full px-3.5 py-1.5 border flex items-center gap-1.5 transition-colors ${
              active
                ? 'bg-emerald-500 text-slate-950 border-emerald-500 font-semibold'
                : 'border-slate-700 text-slate-300 hover:border-emerald-500/50 hover:text-slate-100'
            }`}
          >
            <Icon className="w-4 h-4" /> {label}
            <span className={`text-xs ${active ? 'text-slate-950/70' : 'text-slate-500'}`}>{count}</span>
          </button>
        );
      })}
    </div>
  );
}

function RecipeGrid({
  recipes,
  filter,
  empty,
  canLog = false,
  owned = false,
  onDeleted,
  onChanged,
}: {
  recipes: Recipe[];
  filter: Filter;
  empty: string;
  canLog?: boolean;
  owned?: boolean; // recettes de l'utilisateur : suppression et changement de catégorie
  onDeleted?: (id: string) => void;
  onChanged?: (recipe: Recipe) => void;
}) {
  if (recipes.length === 0) return <p className="text-sm text-slate-500">{empty}</p>;
  const shown = filter === 'ALL' ? recipes : recipes.filter((r) => r.category === filter);
  if (shown.length === 0) return <p className="text-sm text-slate-500">Aucune recette dans cette catégorie.</p>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 items-start">
      {shown.map((r) => (
        <RecipeCard
          key={r.id}
          recipe={r}
          canLog={canLog}
          onCategoryChange={owned ? onChanged : undefined}
          actions={owned && onDeleted ? <DeleteButton recipe={r} onDeleted={() => onDeleted(r.id)} /> : undefined}
        />
      ))}
    </div>
  );
}

// Suppression en deux temps (pas de boîte de dialogue)
function DeleteButton({ recipe, onDeleted }: { recipe: Recipe; onDeleted: () => void }) {
  const [armed, setArmed] = useState(false);
  const remove = async () => {
    if (!armed) {
      setArmed(true);
      setTimeout(() => setArmed(false), 3000);
      return;
    }
    try {
      await apiFetch(`/api/recipes/${recipe.id}`, { method: 'DELETE' });
      onDeleted();
      toast.success('Recette supprimée');
    } catch (err: any) {
      toast.error(err.message);
    }
  };
  return (
    <button onClick={remove} className="text-xs text-rose-400 hover:bg-rose-500/10 rounded-lg px-2 py-1 shrink-0 flex items-center gap-1" title="Supprimer la recette">
      <Trash2 className="w-3.5 h-3.5" /> {armed ? 'Confirmer ?' : ''}
    </button>
  );
}
