'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { ChefHat, Loader2, Plus, Send, Trash2, UserRound, type LucideIcon } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Recipe } from '@/lib/types';
import RecipeCard from '@/components/RecipeCard';

// Onglet Recettes.
// - Clara : ses recettes, à partager aux patients depuis l'onglet Discussions ;
// - patient : ses recettes et celles envoyées par Clara, consommables directement (journal du jour).
export default function RecipesPage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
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
      {isDietitian ? (
        <>
          <p className="text-sm text-slate-400">
            Partagez une recette depuis l&apos;onglet Discussions (bouton toque sous le fil) : le patient la voit avec ses valeurs nutritionnelles et peut
            l&apos;ajouter à son journal.
          </p>
          <RecipeGrid recipes={recipes} empty="Aucune recette pour le moment." deletable onDeleted={onDeleted} />
        </>
      ) : (
        <>
          <RecipeSection title="Envoyées par Clara" Icon={Send}>
            <RecipeGrid recipes={recipes.filter((r) => r.creatorId !== meId)} empty="Clara ne vous a pas encore envoyé de recette." canLog />
          </RecipeSection>
          <RecipeSection title="Mes recettes" Icon={UserRound}>
            <RecipeGrid recipes={recipes.filter((r) => r.creatorId === meId)} empty="Vous n'avez pas encore créé de recette." canLog deletable onDeleted={onDeleted} />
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

function RecipeGrid({
  recipes,
  empty,
  canLog = false,
  deletable = false,
  onDeleted,
}: {
  recipes: Recipe[];
  empty: string;
  canLog?: boolean;
  deletable?: boolean;
  onDeleted?: (id: string) => void;
}) {
  if (recipes.length === 0) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 items-start">
      {recipes.map((r) => (
        <RecipeCard
          key={r.id}
          recipe={r}
          canLog={canLog}
          actions={deletable && onDeleted ? <DeleteButton recipe={r} onDeleted={() => onDeleted(r.id)} /> : undefined}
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
