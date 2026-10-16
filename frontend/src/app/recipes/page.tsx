'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { ChefHat, Loader2, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Recipe } from '@/lib/types';
import RecipeCard from '@/components/RecipeCard';

// Recettes de Clara, à partager aux patients depuis l'onglet Discussions
export default function RecipesPage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const isDietitian = session?.user.role === 'DIETITIAN';

  useEffect(() => {
    if (ready && !session) router.replace('/login');
    else if (ready && !isDietitian) router.replace('/');
  }, [ready, session, isDietitian, router]);

  const load = useCallback(async () => {
    try {
      setRecipes(await apiFetch<Recipe[]>('/api/recipes'));
    } catch (err: any) {
      toast.error(err.message);
    }
  }, []);

  useEffect(() => {
    if (isDietitian) load();
  }, [isDietitian, load]);

  if (!recipes) {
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
          <ChefHat className="w-6 h-6 text-emerald-400" /> Mes recettes
        </h1>
        <Link
          href="/recipes/create"
          className="text-sm font-medium bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 px-4 py-2 rounded-lg border border-emerald-500/20 flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Créer une recette
        </Link>
      </div>
      <p className="text-sm text-slate-400">
        Partagez une recette depuis l&apos;onglet Discussions (bouton « Recette » sous le fil) : le patient la voit avec ses valeurs nutritionnelles et peut l&apos;ajouter à son journal.
      </p>

      {recipes.length === 0 ? (
        <p className="text-sm text-slate-500">Aucune recette pour le moment.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {recipes.map((r) => (
            <RecipeCard key={r.id} recipe={r} actions={<DeleteButton recipe={r} onDeleted={() => setRecipes((l) => l?.filter((x) => x.id !== r.id) ?? l)} />} />
          ))}
        </div>
      )}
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
