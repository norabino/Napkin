'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { ArrowLeft, Camera, Download, Loader2, Printer, Trash2 } from 'lucide-react';
import { downloadAuthFile, printAuthFile } from '@/lib/billing';
import { apiFetch } from '@/lib/api';
import { toCoverJpeg } from '@/lib/image';
import { useSession } from '@/lib/session';
import { portionMacros, recipeTotals, type Recipe } from '@/lib/types';
import RecipePhoto from '@/components/RecipePhoto';
import { CategoryBadge, LogRecipeForm, RecipeTags } from '@/components/RecipeCard';
import { AddRecipeToShopping } from '@/components/AddToShopping';
import { RecipeFeedbackSummary, RecipeThumbs } from '@/components/RecipeFeedback';

const fmt = (n: number, digits = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });

// Vue détaillée d'une recette : photo, valeurs par portion, ingrédients, préparation.
// Patient : ajout au journal alimentaire ; auteur : photo, catégorie, étiquettes, suppression.
export default function RecipeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session, ready } = useSession();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (ready && !session) router.replace('/login');
  }, [ready, session, router]);

  useEffect(() => {
    if (!session) return;
    apiFetch<Recipe>(`/api/recipes/${id}`)
      .then(setRecipe)
      .catch((err) => (err.status === 404 ? setNotFound(true) : toast.error(err.message)));
  }, [id, session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (notFound) {
    return (
      <div className="w-full px-4 md:px-8 py-6 text-slate-400">
        Recette introuvable.{' '}
        <Link href="/recipes" className="text-emerald-400">
          Retour aux recettes
        </Link>
      </div>
    );
  }
  if (!recipe || !session) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  const owner = recipe.creatorId === session.user.id;
  const isPatient = session.user.role === 'PATIENT';
  const total = recipeTotals(recipe);
  const fiber = recipe.ingredients.reduce((a, i) => a + portionMacros(i.food, i.weightInGrams).fiber, 0);
  const per = (n: number) => n / recipe.servings;

  return (
    <div className="w-full px-4 md:px-8 pb-10 space-y-6">
      <Link href="/recipes" className="text-sm text-slate-400 hover:text-emerald-400 inline-flex items-center gap-1">
        <ArrowLeft className="w-4 h-4" /> Recettes
      </Link>

      <div className="grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] xl:grid-cols-[minmax(0,36rem)_minmax(0,1fr)] gap-6 items-start">
        <div className="space-y-2">
          <RecipePhoto recipe={recipe} className="w-full aspect-[4/3] rounded-xl" />
          {recipe.photoCredit && (
            <p className="text-[11px] text-slate-500">
              Photo :{' '}
              {recipe.photoCredit.source ? (
                <a href={recipe.photoCredit.source} target="_blank" rel="noopener noreferrer" className="underline hover:text-emerald-400">
                  {recipe.photoCredit.author}
                </a>
              ) : (
                recipe.photoCredit.author
              )}
              ,{' '}
              {recipe.photoCredit.licenseUrl ? (
                <a href={recipe.photoCredit.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-emerald-400">
                  {recipe.photoCredit.license}
                </a>
              ) : (
                recipe.photoCredit.license
              )}
              {recipe.photoCredit.license.includes('BY') && ' (recadrée)'}
            </p>
          )}
          {owner && <PhotoControls recipe={recipe} onChange={setRecipe} />}
        </div>

        <div className="space-y-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-100">{recipe.name}</h1>
            <p className="text-sm text-slate-400 flex flex-wrap items-center gap-2 mt-2">
              <CategoryBadge recipe={recipe} onChange={owner ? setRecipe : undefined} />
              <span>
                {recipe.servings} portion{recipe.servings > 1 ? 's' : ''} · {fmt(total.calories)} kcal au total
              </span>
            </p>
            {owner ? (
              <div className="mt-3 space-y-1.5">
                <p className="text-xs text-slate-500">Étiquettes (touchez pour ajouter ou retirer)</p>
                <RecipeTags recipe={recipe} onChange={setRecipe} />
              </div>
            ) : (
              recipe.tags.length > 0 && (
                <div className="mt-3">
                  <RecipeTags recipe={recipe} />
                </div>
              )
            )}
          </div>

          <div>
            <p className="text-xs text-slate-500 mb-1.5">Valeurs par portion</p>
            <div className="grid grid-cols-5 gap-2 text-center">
              {(
                [
                  ['kcal', per(total.calories), 0, ''],
                  ['Protéines', per(total.proteins), 1, ' g'],
                  ['Glucides', per(total.carbs), 1, ' g'],
                  ['Lipides', per(total.fats), 1, ' g'],
                  ['Fibres', per(fiber), 1, ' g'],
                ] as const
              ).map(([label, value, digits, unit]) => (
                <div key={label} className="bg-slate-900 border border-slate-800 rounded-lg py-2">
                  <span className="block text-[11px] text-slate-400">{label}</span>
                  <span className="font-bold text-slate-100">
                    {fmt(value, digits)}
                    {unit}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <RecipePdfButtons recipe={recipe} />

          {isPatient && (
            <div className="space-y-2">
              {/* Avis sur les recettes reçues de Clara (pas sur les siennes) */}
              {!owner && <RecipeThumbs recipe={recipe} />}
              <LogRecipeForm recipe={recipe} />
              <AddRecipeToShopping recipe={recipe} />
            </div>
          )}
          {!isPatient && owner && <RecipeFeedbackSummary recipeId={recipe.id} />}
          {owner && <DeleteRecipe recipe={recipe} onDeleted={() => router.push('/recipes')} />}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6 items-start">
        <section className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-3">
          <h2 className="text-lg font-semibold text-slate-100">Ingrédients</h2>
          <ul className="divide-y divide-slate-800 text-sm">
            {recipe.ingredients.map((i) => (
              <li key={i.id} className="flex items-center gap-3 py-2">
                <span className="flex-1 min-w-0 text-slate-200">{i.food.name}</span>
                <span className="text-slate-300 shrink-0">{fmt(i.weightInGrams, 1)} g</span>
                {recipe.servings > 1 && <span className="text-xs text-slate-500 shrink-0 w-24 text-right">{fmt(per(i.weightInGrams), 1)} g / portion</span>}
              </li>
            ))}
          </ul>
        </section>
        <section className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-3">
          <h2 className="text-lg font-semibold text-slate-100">Préparation</h2>
          {recipe.instructions ? (
            <p className="text-sm text-slate-300 whitespace-pre-line leading-relaxed">{recipe.instructions}</p>
          ) : (
            <p className="text-sm text-slate-500">Pas d&apos;instructions pour cette recette.</p>
          )}
        </section>
      </div>
    </div>
  );
}

function PhotoControls({ recipe, onChange }: { recipe: Recipe; onChange: (r: Recipe) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);

  const save = async (photo: string | null) => {
    setSaving(true);
    try {
      onChange(await apiFetch<Recipe>(`/api/recipes/${recipe.id}/photo`, { method: 'PUT', body: { photo } }));
      toast.success(photo ? 'Photo enregistrée' : 'Photo retirée');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex items-center gap-3 text-xs">
      <button onClick={() => input.current?.click()} disabled={saving} className="text-emerald-400 hover:underline flex items-center gap-1 disabled:opacity-50">
        {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
        {recipe.photoUpdatedAt ? 'Changer la photo' : 'Ajouter une photo'}
      </button>
      {recipe.photoUpdatedAt && (
        <button onClick={() => save(null)} disabled={saving} className="text-slate-400 hover:text-rose-400">
          Retirer
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          try {
            save(await toCoverJpeg(file));
          } catch (err: any) {
            toast.error(err.message);
          }
        }}
      />
    </div>
  );
}

// Suppression en deux temps (pas de boîte de dialogue)
function DeleteRecipe({ recipe, onDeleted }: { recipe: Recipe; onDeleted: () => void }) {
  const [armed, setArmed] = useState(false);
  const remove = async () => {
    if (!armed) {
      setArmed(true);
      setTimeout(() => setArmed(false), 3000);
      return;
    }
    try {
      await apiFetch(`/api/recipes/${recipe.id}`, { method: 'DELETE' });
      toast.success('Recette supprimée');
      onDeleted();
    } catch (err: any) {
      toast.error(err.message);
    }
  };
  return (
    <button onClick={remove} className="text-xs text-rose-400 hover:bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
      <Trash2 className="w-3.5 h-3.5" /> {armed ? 'Confirmer la suppression ?' : 'Supprimer la recette'}
    </button>
  );
}

// « Télécharger / Imprimer » (Clara et patient) : PDF de la recette (titre, ingrédients et grammages, étapes)
function RecipePdfButtons({ recipe }: { recipe: Recipe }) {
  const [busy, setBusy] = useState<'download' | 'print' | null>(null);
  const path = `/api/recipes/${recipe.id}/pdf`;
  const run = async (kind: 'download' | 'print') => {
    setBusy(kind);
    try {
      if (kind === 'download') await downloadAuthFile(path, `Recette-${recipe.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sans-titre'}.pdf`);
      else await printAuthFile(path);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };
  const btn = 'text-sm text-slate-300 border border-slate-700 hover:bg-slate-800 rounded-lg px-3 py-1.5 flex items-center gap-1.5 disabled:opacity-50';
  return (
    <div className="flex flex-wrap gap-2">
      <button onClick={() => run('download')} disabled={busy !== null} className={btn}>
        {busy === 'download' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Télécharger (PDF)
      </button>
      <button onClick={() => run('print')} disabled={busy !== null} className={btn}>
        {busy === 'print' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />} Imprimer
      </button>
    </div>
  );
}
