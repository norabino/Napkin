'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, ChefHat, GlassWater, Clock, CornerDownLeft, Loader2, PackageSearch, PencilLine, Plus, ScanBarcode, Search, SearchX, TriangleAlert, Utensils, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { isBarcode } from '@/lib/barcode';
import BarcodeScanner, { CustomFoodForm } from './BarcodeScanner';
import Empty from './Empty';
import HydrationCard from './HydrationCard';
import DrinkPicker from './DrinkPicker';
import LiquidFill from './LiquidFill';
import { SkeletonBlock, SkeletonRows } from '@/components/Skeleton';
import {
  HYDRATION_GOAL,
  MEAL_LABELS,
  RECIPE_CATEGORY_LABELS,
  defaultMealType,
  portionMacros,
  recipeTotals,
  type Food,
  type MealItem,
  type MealType,
  type Recipe,
} from '@/lib/types';

type Tab = 'foods' | 'water';

const parseNum = (v: string) => parseFloat(v.replace(',', '.'));
const fmt = (n: number, digits = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });
// Largeur du panneau (ordinateur) : réglable en tirant son bord gauche, mémorisée par navigateur
const WIDTH_KEY = 'napkin_add_panel_width';
const MIN_WIDTH = 360;
const maxWidth = () => Math.max(MIN_WIDTH, window.innerWidth - 48);
const clampWidth = (w: number) => Math.round(Math.min(Math.max(w, MIN_WIDTH), maxWidth()));
const field = 'w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500';

// Journal du patient : bouton flottant « + » qui ouvre la recherche d'aliments
// à ajouter au journal du jour, et la saisie de l'hydratation. Le panneau reste ouvert après un ajout
// (plusieurs saisies d'affilée).
export default function AddToJournal({
  day,
  onAdded,
  water,
  onWaterChange,
}: {
  day: string;
  onAdded: (items: MealItem[]) => void;
  water: number | null;
  onWaterChange: (liters: number | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('foods');
  const [picked, setPicked] = useState<Food | null>(null);
  const [mounted, setMounted] = useState(false);
  const [width, setWidth] = useState<number | null>(null); // null = largeur par défaut (max-w-md)
  const [resizing, setResizing] = useState(false);

  // Rendu dans document.body (portail) : hors du flux et des marges de la page
  useEffect(() => {
    setMounted(true);
    try {
      const saved = Number(localStorage.getItem(WIDTH_KEY));
      if (saved > 0) setWidth(clampWidth(saved));
    } catch {}
  }, []);

  const saveWidth = (w: number) => {
    setWidth(w);
    try {
      localStorage.setItem(WIDTH_KEY, String(w));
    } catch {}
  };

  // Poignée du bord gauche : glisser (souris / doigt) ou flèches du clavier ; double-clic = largeur par défaut
  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setResizing(true);
  };
  const onResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (resizing) setWidth(clampWidth(window.innerWidth - e.clientX));
  };
  const endResize = () => {
    if (!resizing) return;
    setResizing(false);
    if (width !== null) saveWidth(width);
  };
  const resetWidth = () => {
    setWidth(null);
    try {
      localStorage.removeItem(WIDTH_KEY);
    } catch {}
  };

  // Ctrl/⌘ + K : ouvre directement la recherche d'aliments
  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'k' || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      setTab('foods');
      setPicked(null);
      setOpen(true);
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (picked ? setPicked(null) : setOpen(false));
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, picked]);

  const added = (items: MealItem[], label: string) => {
    onAdded(items);
    toast.success(`${label} ajouté au journal`);
    setPicked(null);
  };

  if (!mounted) return null;

  return createPortal(
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg flex items-center justify-center transition-transform hover:scale-105"
        aria-label="Ajouter au journal alimentaire"
        aria-keyshortcuts="Control+K Meta+K"
        title="Ajouter au journal alimentaire (Ctrl + K)"
      >
        <Plus className="w-7 h-7" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/70 backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-label="Ajouter au journal alimentaire"
            onClick={(e) => e.stopPropagation()}
            style={width === null ? undefined : ({ '--panel-w': `${width}px` } as React.CSSProperties)}
            className={`touch-ui relative overflow-hidden w-full h-full bg-slate-900 border-l border-slate-800 flex flex-col ${
              width === null ? 'sm:max-w-md' : 'sm:w-[var(--panel-w)] sm:max-w-none'
            } ${resizing ? 'select-none' : ''}`}
          >
            {/* Poignée de redimensionnement (bord gauche, à partir de sm) */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Redimensionner le panneau"
              aria-valuenow={width ?? undefined}
              tabIndex={0}
              title="Glisser pour agrandir ou réduire (double-clic : largeur par défaut)"
              onPointerDown={startResize}
              onPointerMove={onResizeMove}
              onPointerUp={endResize}
              onPointerCancel={endResize}
              onDoubleClick={resetWidth}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                e.preventDefault();
                const current = width ?? e.currentTarget.parentElement!.getBoundingClientRect().width;
                saveWidth(clampWidth(current + (e.key === 'ArrowLeft' ? 32 : -32)));
              }}
              className="group hidden sm:flex absolute inset-y-0 left-0 z-20 w-2 cursor-col-resize items-center justify-center outline-none"
            >
              <span
                className={`h-12 w-1 rounded-full transition-colors ${
                  resizing ? 'bg-emerald-400' : 'bg-slate-700 group-hover:bg-emerald-400 group-focus-visible:bg-emerald-400'
                }`}
              />
            </div>
            {/* Onglet Hydratation : tout le panneau se remplit d'eau (100 % = objectif) */}
            {!picked && tab === 'water' && <LiquidFill level={(water ?? 0) / HYDRATION_GOAL} />}
            <div className="relative flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-800">
              {picked ? (
                <button onClick={() => setPicked(null)} className="text-sm text-slate-400 hover:text-slate-100 flex items-center gap-1.5">
                  <ArrowLeft className="w-4 h-4" /> Retour
                </button>
              ) : (
                <h2 className="text-base font-semibold text-slate-100">Ajouter au journal</h2>
              )}
              <button onClick={() => setOpen(false)} className="text-slate-400 hover:text-slate-100" aria-label="Fermer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {picked ? (
              <FoodQuantity day={day} food={picked} onAdded={(item) => added([item], picked.name)} />
            ) : (
              <>
                <div className="relative flex gap-1 p-2 border-b border-slate-800" role="tablist">
                  {(
                    [
                      ['foods', 'Aliments', Utensils],
                      ['water', 'Hydratation', GlassWater],
                    ] as const
                  ).map(([key, label, Icon]) => (
                    <button
                      key={key}
                      role="tab"
                      aria-selected={tab === key}
                      onClick={() => setTab(key)}
                      className={`flex-1 text-sm rounded-lg py-2 flex items-center justify-center gap-1.5 ${
                        tab === key ? 'bg-slate-800 text-slate-100 font-semibold' : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4" /> {label}
                    </button>
                  ))}
                </div>
                {tab === 'foods' ? (
                  <FoodSearch onPick={setPicked} />
                ) : (
                  <div className="relative flex-1 overflow-y-auto">
                    <HydrationCard liters={water} day={day} onChange={onWaterChange} immersive className="bg-transparent border-0 rounded-none p-4" />
                    <div className="px-4 pb-6">
                      <DrinkPicker day={day} onAdded={onAdded} onWaterChange={onWaterChange} immersive />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>,
    document.body
  );
}

// Recherche d'aliments et liste de recettes : réutilisées par le planning (app/planning)
// Aliments choisis récemment (par navigateur), proposés avant toute saisie
const RECENT_KEY = 'napkin_recent_foods';
const RECENT_MAX = 8;
function readRecent(): Food[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
function pushRecent(food: Food) {
  try {
    const list = [food, ...readRecent().filter((f) => f.id !== food.id)].slice(0, RECENT_MAX);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // stockage indisponible (navigation privée…) : pas de récents
  }
}

type FoodGroup = { label: string; foods: Food[] };
function groupFoods(results: Food[]): FoodGroup[] {
  const groups: FoodGroup[] = [
    { label: 'Aliments créés par Clara', foods: results.filter((f) => f.source === 'DIETITIAN') },
    { label: 'Aliments génériques (CIQUAL)', foods: results.filter((f) => !['OPEN_FOOD_FACTS', 'CUSTOM', 'DIETITIAN'].includes(f.source)) },
    { label: 'Produits du commerce (Open Food Facts)', foods: results.filter((f) => f.source === 'OPEN_FOOD_FACTS') },
    // Produits saisis à la main après un scan (code-barres introuvable) : visibles par leur seul auteur
    { label: 'Mes produits', foods: results.filter((f) => f.source === 'CUSTOM') },
  ];
  return groups.filter((g) => g.foods.length > 0);
}

// Palette de recherche d'aliments (façon ⌘K) : flèches pour naviguer, Entrée pour choisir,
// résultats groupés par source, aliments récents tant que rien n'est tapé.
export function FoodSearch({ onPick }: { onPick: (food: Food) => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Food[]>([]);
  const [recent, setRecent] = useState<Food[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [creating, setCreating] = useState<string | null>(null); // code-barres tapé, introuvable : saisie à la main
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    input.current?.focus();
    setRecent(readRecent());
  }, []);

  const searching = query.trim().length >= 2;
  const groups = searching ? groupFoods(results) : recent.length > 0 ? [{ label: 'Récents', foods: recent }] : [];
  const flat = groups.flatMap((g) => g.foods);

  useEffect(() => setActive(0), [results, searching]);

  // Garde l'option active visible pendant la navigation au clavier
  useEffect(() => {
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const choose = (food: Food) => {
    pushRecent(food);
    onPick(food);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (flat.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (i + 1) % flat.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i - 1 + flat.length) % flat.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(flat[Math.min(active, flat.length - 1)]);
    }
  };

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        // Un code-barres tapé (ou collé) est cherché comme tel
        const q = query.trim();
        setResults(await apiFetch<Food[]>(isBarcode(q) ? `/api/foods/search?barcode=${q.replace(/\s/g, '')}` : `/api/foods/search?q=${encodeURIComponent(q)}`));
      } catch (err: any) {
        toast.error(err.message);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex gap-2 p-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-expanded={flat.length > 0}
            aria-controls="food-search-list"
            aria-activedescendant={flat.length > 0 ? `food-option-${active}` : undefined}
            placeholder="Chercher un aliment (ex : poulet, riz, yaourt)…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setScanning(false);
              setCreating(null);
            }}
            onKeyDown={onKeyDown}
            className={`${field} pl-9 pr-9`}
          />
          {loading && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400 animate-spin" />}
        </div>
        <button
          type="button"
          onClick={() => {
            setScanning((v) => !v);
            setCreating(null);
          }}
          aria-pressed={scanning}
          aria-label="Scanner un code-barres"
          title="Scanner un code-barres"
          className={`shrink-0 w-10 rounded-lg border flex items-center justify-center transition-colors ${
            scanning ? 'border-emerald-500 bg-emerald-500 text-slate-950' : 'border-slate-800 bg-slate-950 text-emerald-400 hover:border-emerald-500'
          }`}
        >
          <ScanBarcode className="w-5 h-5" />
        </button>
      </div>
      {creating ? (
        <div className="flex-1 overflow-y-auto p-3">
          <CustomFoodForm barcode={creating} onCreated={choose} onCancel={() => setCreating(null)} />
        </div>
      ) : scanning ? (
        <BarcodeScanner
          onFound={choose}
          onCancel={() => {
            setScanning(false);
            input.current?.focus();
          }}
        />
      ) : (
        <>
          <div ref={list} id="food-search-list" role="listbox" aria-label="Aliments" className="flex-1 overflow-y-auto px-3 pb-3">
            {searching && !loading && results.length === 0 && isBarcode(query.trim()) ? (
              <Empty
                icon={PackageSearch}
                title="Produit introuvable"
                compact
                action={
                  <button
                    onClick={() => setCreating(query.replace(/\s/g, ''))}
                    className="text-sm font-medium bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg px-3 py-1.5 flex items-center gap-1.5"
                  >
                    <PencilLine className="w-4 h-4" /> Créer le produit
                  </button>
                }
              >
                Ce code-barres n’est ni dans la base ni sur Open Food Facts. Vous pouvez le créer à partir de l’étiquette nutritionnelle de l’emballage.
              </Empty>
            ) : searching && !loading && results.length === 0 ? (
              <Empty icon={SearchX} title="Aucun aliment trouvé" compact>
                Essayez un mot plus court ou sans marque (ex : « yaourt » plutôt que « yaourt nature bio »).
              </Empty>
            ) : !searching && flat.length === 0 ? (
              <Empty icon={Search} title="Que voulez-vous ajouter ?" compact>
                Tapez au moins 2 lettres. Les aliments choisis récemment apparaîtront ici.
              </Empty>
            ) : (
              groups.map((group) => (
                <div key={group.label} role="group" aria-label={group.label} className="pb-2">
                  <p className="sticky top-0 z-10 bg-slate-900 px-1 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                    {group.label === 'Récents' && <Clock className="w-3 h-3" />} {group.label}
                  </p>
                  {group.foods.map((food) => {
                    const index = flat.indexOf(food);
                    const selected = index === active;
                    return (
                      <button
                        key={food.id}
                        id={`food-option-${index}`}
                        data-index={index}
                        role="option"
                        aria-selected={selected}
                        tabIndex={-1}
                        onClick={() => choose(food)}
                        onMouseMove={() => setActive(index)}
                        className={`w-full text-left py-2.5 px-2 rounded-lg flex items-center gap-3 ${selected ? 'bg-slate-800' : ''}`}
                      >
                        <span className="flex-1 min-w-0">
                          <span className={`block text-sm truncate ${selected ? 'text-emerald-400' : 'text-slate-100'}`}>
                            {food.name}
                            {food.brand && <span className="text-xs text-slate-500"> · {food.brand}</span>}
                            {food.obsolete && <span className="ml-1.5 text-[10px] uppercase tracking-wide text-amber-400">obsolète</span>}
                          </span>
                          <span className="block text-xs text-slate-400">
                            {food.calories} kcal · P {food.proteins} · G {food.carbs} · L {food.fats} (100 g)
                          </span>
                        </span>
                        {selected ? <CornerDownLeft className="w-4 h-4 text-emerald-400 shrink-0" /> : <Plus className="w-4 h-4 text-slate-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
          <div className="hidden sm:flex items-center gap-3 px-4 py-2 border-t border-slate-800 text-[11px] text-slate-500">
            <span>
              <Kbd>↑</Kbd> <Kbd>↓</Kbd> naviguer
            </span>
            <span>
              <Kbd>Entrée</Kbd> choisir
            </span>
            <span>
              <Kbd>Échap</Kbd> fermer
            </span>
          </div>
        </>
      )}
    </div>
  );
}

// Avertissement sur la fiche d'un aliment : fiche Open Food Facts obsolète, ou produit saisi à la main
export function FoodNotice({ food }: { food: Food }) {
  if (!food.obsolete && food.source !== 'CUSTOM') return null;
  return (
    <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2 flex gap-2">
      <TriangleAlert className="w-4 h-4 shrink-0" />
      {food.obsolete
        ? 'Fiche marquée obsolète sur Open Food Facts (produit retiré de la vente ou recette modifiée) : vérifiez les valeurs sur l’emballage.'
        : 'Produit saisi à la main depuis son emballage : valeurs non vérifiées.'}
    </p>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="inline-block min-w-[1.25rem] text-center rounded border border-slate-700 bg-slate-800 px-1 font-sans text-[10px] text-slate-300">{children}</kbd>;
}

function FoodQuantity({ day, food, onAdded }: { day: string; food: Food; onAdded: (item: MealItem) => void }) {
  const [grams, setGrams] = useState('100');
  const [mealType, setMealType] = useState<MealType>(defaultMealType());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const g = parseNum(grams);
  const m = g > 0 ? portionMacros(food, g) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(g > 0)) return setError('Saisissez une quantité supérieure à 0 g.');
    setSaving(true);
    setError('');
    try {
      onAdded(await apiFetch<MealItem>(`/api/logs/${day}/items`, { method: 'POST', body: { foodId: food.id, weightInGrams: g, mealType } }));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="p-4 space-y-4 overflow-y-auto">
      <div>
        <h3 className="font-semibold text-slate-100">{food.name}</h3>
        <p className="text-xs text-slate-400">{food.calories} kcal pour 100 g</p>
      </div>
      <FoodNotice food={food} />
      <label className="block text-xs text-slate-400 space-y-1">
        <span>Quantité (g)</span>
        <input autoFocus inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} className={field} />
      </label>
      <MealSelect value={mealType} onChange={setMealType} />
      <MacroPreview m={m} />
      {error && <p className="text-xs text-rose-400">{error}</p>}
      <SubmitButton saving={saving} />
    </form>
  );
}

export function RecipeList({ onPick }: { onPick: (recipe: Recipe) => void }) {
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    apiFetch<Recipe[]>('/api/recipes')
      .then(setRecipes)
      .catch((err) => toast.error(err.message));
  }, []);

  if (!recipes) return (
      <SkeletonBlock className="p-4">
        <SkeletonRows rows={4} />
      </SkeletonBlock>
    );
  const q = query.trim().toLowerCase();
  const shown = q ? recipes.filter((r) => r.name.toLowerCase().includes(q)) : recipes;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="relative p-3">
        <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input type="text" placeholder="Filtrer les recettes…" value={query} onChange={(e) => setQuery(e.target.value)} className={`${field} pl-9`} />
      </div>
      <div className="flex-1 overflow-y-auto px-3 pb-3 divide-y divide-slate-800">
        {shown.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-6">{recipes.length === 0 ? 'Aucune recette : créez-en une dans l’onglet Recettes.' : 'Aucune recette trouvée.'}</p>
        ) : (
          shown.map((r) => {
            const perPortion = recipeTotals(r).calories / r.servings;
            return (
              <button key={r.id} onClick={() => onPick(r)} className="w-full text-left py-2.5 px-1 hover:bg-slate-800/50 rounded-lg flex items-center gap-3 group">
                <ChefHat className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm text-slate-100 group-hover:text-emerald-400 truncate">{r.name}</span>
                  <span className="block text-xs text-slate-400">
                    {RECIPE_CATEGORY_LABELS[r.category]} · {fmt(perPortion)} kcal / portion
                  </span>
                </span>
                <Plus className="w-4 h-4 text-emerald-400 shrink-0" />
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export function MealSelect({ value, onChange }: { value: MealType; onChange: (m: MealType) => void }) {
  return (
    <label className="block text-xs text-slate-400 space-y-1">
      <span>Repas</span>
      <select value={value} onChange={(e) => onChange(e.target.value as MealType)} className={field}>
        {(Object.keys(MEAL_LABELS) as MealType[]).map((t) => (
          <option key={t} value={t}>
            {MEAL_LABELS[t]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function MacroPreview({ m }: { m: { calories: number; proteins: number; carbs: number; fats: number } | null }) {
  const cells = [
    ['Calories', m ? `${fmt(m.calories)} kcal` : '—'],
    ['Protéines', m ? `${fmt(m.proteins, 1)} g` : '—'],
    ['Glucides', m ? `${fmt(m.carbs, 1)} g` : '—'],
    ['Lipides', m ? `${fmt(m.fats, 1)} g` : '—'],
  ];
  return (
    <div className="grid grid-cols-4 gap-2 text-center bg-slate-950 p-3 rounded-lg border border-slate-800">
      {cells.map(([label, value]) => (
        <div key={label}>
          <span className="block text-[10px] text-slate-500">{label}</span>
          <span className="text-sm font-bold text-slate-100">{value}</span>
        </div>
      ))}
    </div>
  );
}

function SubmitButton({ saving }: { saving: boolean }) {
  return (
    <button
      disabled={saving}
      className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg py-2.5 text-sm flex items-center justify-center gap-2 disabled:opacity-50"
    >
      {saving && <Loader2 className="w-4 h-4 animate-spin" />} Ajouter au journal alimentaire
    </button>
  );
}
