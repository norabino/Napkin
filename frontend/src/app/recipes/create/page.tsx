'use client';

import { useState, useEffect } from 'react';
import { Search, Loader2, Plus, Trash2, ChefHat, Save, ArrowLeft, Camera } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { toCoverJpeg } from '@/lib/image';
import { AddIngredientsToShopping } from '@/components/AddToShopping';
import { useSession } from '@/lib/session';
import { RECIPE_CATEGORY_LABELS, type Food, type RecipeCategory, type RecipeTag } from '@/lib/types';
import { TagPicker } from '@/components/RecipeCard';

interface RecipeIngredient {
  food: Food;
  grams: number;
}

export default function CreateRecipe() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [name, setName] = useState('');
  const [instructions, setInstructions] = useState('');
  const [servings, setServings] = useState('1');
  const [category, setCategory] = useState<RecipeCategory>('MEAL');
  const [tags, setTags] = useState<RecipeTag[]>([]);
  const [photo, setPhoto] = useState<string | null>(null); // data URL recadrée en 4:3, facultative
  
  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState<Food[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  
  // Recipe state
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (ready && !session) router.replace('/login');
  }, [ready, session, router]);

  const backHref = '/recipes';

  // Computed total macros
  const totalMacros = ingredients.reduce(
    (acc, item) => {
      const ratio = item.grams / 100;
      return {
        calories: acc.calories + item.food.calories * ratio,
        proteins: acc.proteins + item.food.proteins * ratio,
        carbs: acc.carbs + item.food.carbs * ratio,
        fats: acc.fats + item.food.fats * ratio,
      };
    },
    { calories: 0, proteins: 0, carbs: 0, fats: 0 }
  );

  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsLoading(true);
      try {
        const data = await apiFetch<Food[]>(`/api/foods/search?q=${encodeURIComponent(searchQuery.trim())}`);
        setResults(data);
      } catch (err) {
        console.error('Erreur:', err);
      } finally {
        setIsLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const addIngredient = (food: Food) => {
    // Prevent duplicates, just increase grams or ignore? Let's just add it with 100g default
    if (ingredients.find(i => i.food.id === food.id)) return;
    setIngredients([...ingredients, { food, grams: 100 }]);
    setSearchQuery('');
    setResults([]);
  };

  const updateGrams = (foodId: string, grams: string) => {
    const val = parseFloat(grams);
    setIngredients(ingredients.map(item => 
      item.food.id === foodId ? { ...item, grams: isNaN(val) ? 0 : val } : item
    ));
  };

  const removeIngredient = (foodId: string) => {
    setIngredients(ingredients.filter(item => item.food.id !== foodId));
  };

  const saveRecipe = async () => {
    if (!name || ingredients.length === 0) return;
    const portions = Number(servings);
    if (!(Number.isInteger(portions) && portions >= 1 && portions <= 50)) {
      setSaveError('Le nombre de portions doit être un entier entre 1 et 50.');
      return;
    }
    if (ingredients.some((i) => !(i.grams > 0))) {
      setSaveError('Chaque ingrédient doit avoir une quantité supérieure à 0 g.');
      return;
    }

    setIsSaving(true);
    setSaveError('');
    try {
      // L'auteur de la recette est l'utilisateur connecté (déterminé côté serveur via le token)
      const created = await apiFetch<{ id: string }>('/api/recipes', {
        method: 'POST',
        body: {
          name,
          instructions,
          servings: portions,
          category,
          tags,
          photo: photo ?? undefined,
          ingredients: ingredients.map((i) => ({
            foodId: i.food.id,
            weightInGrams: i.grams,
          })),
        },
      });

      setSuccess(true);
      router.push(`/recipes/${created.id}`);
    } catch (err: any) {
      setSaveError(err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="w-full px-4 md:px-8 py-6 space-y-6">
      <div className="flex items-center gap-4 mb-8">
        <Link href={backHref} className="text-slate-400 hover:text-emerald-400 transition-colors p-2 bg-slate-900 rounded-lg">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
          <ChefHat className="w-6 h-6 text-emerald-400" />
          Créer une Recette
        </h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Colonne de gauche: Infos Recette */}
        <div className="space-y-6">
          <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
            <div>
              <label className="text-sm font-medium text-slate-400 block mb-1.5">Nom de la recette *</label>
              <input 
                type="text" 
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Ex: Salade césar allégée..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <span className="text-sm font-medium text-slate-400 block mb-1.5">Photo (facultative)</span>
              <div className="flex items-center gap-3">
                {photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo} alt="Aperçu de la photo" className="w-28 aspect-[4/3] object-cover rounded-lg border border-slate-800" />
                ) : (
                  <div className="w-28 aspect-[4/3] rounded-lg border border-dashed border-slate-700 flex items-center justify-center text-slate-500">
                    <Camera className="w-5 h-5" />
                  </div>
                )}
                <label className="text-sm text-emerald-400 hover:underline cursor-pointer">
                  {photo ? 'Changer' : 'Choisir une photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        setPhoto(await toCoverJpeg(file));
                      } catch (err: any) {
                        setSaveError(err.message);
                      }
                    }}
                  />
                </label>
                {photo && (
                  <button type="button" onClick={() => setPhoto(null)} className="text-xs text-slate-400 hover:text-rose-400">
                    Retirer
                  </button>
                )}
              </div>
            </div>

            <div>
              <span className="text-sm font-medium text-slate-400 block mb-1.5">Catégorie *</span>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Catégorie">
                {(Object.keys(RECIPE_CATEGORY_LABELS) as RecipeCategory[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={category === c}
                    onClick={() => setCategory(c)}
                    className={`text-sm rounded-lg px-3 py-2 border transition-colors ${
                      category === c
                        ? 'bg-emerald-500 text-slate-950 border-emerald-500 font-semibold'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-emerald-500/50'
                    }`}
                  >
                    {RECIPE_CATEGORY_LABELS[c]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="text-sm font-medium text-slate-400 block mb-1.5">Étiquettes (facultatif, pour trier vos recettes)</span>
              <TagPicker value={tags} onToggle={(t) => setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))} />
            </div>

            <div>
              <label className="text-sm font-medium text-slate-400 block mb-1.5">Nombre de portions *</label>
              <input
                type="number"
                min={1}
                max={50}
                step={1}
                value={servings}
                onChange={e => setServings(e.target.value)}
                className="w-24 bg-slate-950 border border-slate-800 rounded-lg px-4 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-sm font-medium text-slate-400 block mb-1.5">Instructions de préparation</label>
              <textarea 
                value={instructions}
                onChange={e => setInstructions(e.target.value)}
                placeholder="Étape 1: Couper le poulet en dés..."
                rows={5}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500 resize-none"
              />
            </div>
          </section>

          {/* Résumé des Macros (Total Recette) */}
          <section className="bg-emerald-500/10 border border-emerald-500/20 p-5 rounded-xl">
            <h3 className="text-emerald-400 font-semibold mb-3 text-sm">
              Valeurs nutritionnelles (totales{Number(servings) > 1 ? ` · ${Math.round(totalMacros.calories / Number(servings))} kcal par portion` : ''})
            </h3>
            <div className="grid grid-cols-4 gap-2 text-center text-sm">
              <div className="bg-slate-900/50 p-2 rounded border border-emerald-500/10">
                <span className="block text-slate-400 text-xs mb-1">Calories</span>
                <span className="font-bold text-slate-200">{Math.round(totalMacros.calories)}</span>
              </div>
              <div className="bg-slate-900/50 p-2 rounded border border-emerald-500/10">
                <span className="block text-slate-400 text-xs mb-1">Prot.</span>
                <span className="font-bold text-slate-200">{totalMacros.proteins.toFixed(1)}g</span>
              </div>
              <div className="bg-slate-900/50 p-2 rounded border border-emerald-500/10">
                <span className="block text-slate-400 text-xs mb-1">Gluc.</span>
                <span className="font-bold text-slate-200">{totalMacros.carbs.toFixed(1)}g</span>
              </div>
              <div className="bg-slate-900/50 p-2 rounded border border-emerald-500/10">
                <span className="block text-slate-400 text-xs mb-1">Lip.</span>
                <span className="font-bold text-slate-200">{totalMacros.fats.toFixed(1)}g</span>
              </div>
            </div>
          </section>

          <button 
            onClick={saveRecipe}
            disabled={!name || ingredients.length === 0 || isSaving}
            className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-3 rounded-lg flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            Enregistrer la recette
          </button>

          {session?.user.role === 'PATIENT' && (
            <AddIngredientsToShopping items={ingredients.filter((i) => i.grams > 0).map((i) => ({ foodId: i.food.id, grams: i.grams }))} />
          )}
          
          {success && (
            <p className="text-emerald-400 text-sm text-center font-medium">Recette enregistrée avec succès !</p>
          )}
          {saveError && <p className="text-rose-400 text-sm text-center font-medium">{saveError}</p>}
        </div>

        {/* Colonne de droite: Ingrédients */}
        <div className="space-y-4">
          <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
            <h2 className="text-base font-semibold text-slate-100 mb-2">Ingrédients</h2>
            
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Chercher un ingrédient..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-4 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
              />
              {isLoading && (
                <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400 animate-spin" />
              )}
            </div>

            {/* Résultats de recherche */}
            {results.length > 0 && (
              <div className="border border-slate-800 rounded-lg overflow-hidden max-h-48 overflow-y-auto">
                {results.map((food) => (
                  <div
                    key={food.id}
                    onClick={() => addIngredient(food)}
                    className="p-2 border-b border-slate-800 last:border-b-0 flex justify-between items-center hover:bg-slate-800 cursor-pointer text-sm"
                  >
                    <span className="text-slate-200 truncate pr-2">{food.name}</span>
                    <Plus className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                  </div>
                ))}
              </div>
            )}

            {/* Liste des ingrédients ajoutés */}
            <div className="mt-6 space-y-3">
              {ingredients.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-4 italic">Aucun ingrédient ajouté.</p>
              ) : (
                ingredients.map((item) => (
                  <div key={item.food.id} className="flex items-center gap-3 bg-slate-950 p-3 rounded-lg border border-slate-800">
                    <div className="flex-1 truncate">
                      <p className="text-sm font-medium text-slate-200 truncate">{item.food.name}</p>
                      <p className="text-xs text-slate-500">{item.food.calories} kcal/100g</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input 
                        type="number" 
                        value={item.grams || ''} 
                        onChange={(e) => updateGrams(item.food.id, e.target.value)}
                        className="w-16 bg-slate-900 border border-slate-700 rounded text-sm text-center py-1 text-slate-200 focus:outline-none focus:border-emerald-500"
                      />
                      <span className="text-xs text-slate-400">g</span>
                      <button onClick={() => removeIngredient(item.food.id)} className="text-slate-500 hover:text-rose-400 p-1 ml-1">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
