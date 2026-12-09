'use client';

import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { ChefHat, Loader2, Plus, Search, SearchX, UtensilsCrossed, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { normalizeSearch, useDebounced } from '@/lib/search';
import { RECIPE_CATEGORY_LABELS, RECIPE_TAGS, RECIPE_TAG_LABELS, recipeTotals, type Recipe } from '@/lib/types';
import RecipePhoto from '@/components/RecipePhoto';
import Empty from '@/components/Empty';
import RecipeCarousel, { useWebGL2 } from '@/components/RecipeCarousel';
import DietitianFoods from '@/components/DietitianFoods';
import { ActiveRecipeFilters, EMPTY_FILTERS, RecipeFilterButton, activeFilterCount, matchesRecipe, type RecipeFilterState } from '@/components/RecipeFilters';

// Onglet Recettes.
// - Clara (« Mes recettes et aliments ») : deux vues, ?vue=aliments pour ses aliments (components/DietitianFoods) ;
//   ses recettes, à partager aux patients depuis l'onglet Discussions ; vignettes, un clic ouvre la vue détaillée /recipes/[id] ;
// - patient : ses recettes et celles apprises de Clara, en galerie circulaire plein écran (RecipeCarousel ;
//   vignettes si le navigateur n'a pas WebGL2).
// ?recipe=<id> (patient) : la galerie s'ouvre centrée sur cette recette (redirection après « Apprendre la recette »).
// Recherche par nom (sans accents ni casse, appliquée après un court délai : la galerie est remontée à chaque
// changement de filtre) + bouton « Filtres » (components/RecipeFilters : origine pour le patient, catégorie,
// saisons, atouts nutritionnels, régime), les filtres actifs s'affichent en pastilles retirables.
export default function RecipesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center p-12">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
        </div>
      }
    >
      <Recipes />
    </Suspense>
  );
}

function Recipes() {
  const router = useRouter();
  const params = useSearchParams();
  const { session, ready } = useSession();
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [filters, setFilters] = useState<Omit<RecipeFilterState, 'query'>>(EMPTY_FILTERS);
  const [search, setSearch] = useState('');
  const query = useDebounced(normalizeSearch(search));
  const isDietitian = session?.user.role === 'DIETITIAN';
  const webgl = useWebGL2();
  // Clara : vue « Aliments » gardée dans l'URL (?vue=aliments)
  const foodsView = params.get('vue') === 'aliments';
  const setView = (foods: boolean) => router.replace(foods ? '/recipes?vue=aliments' : '/recipes', { scroll: false });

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
  const filter: RecipeFilterState = { ...filters, query };
  const setFilter = ({ query: _q, ...f }: RecipeFilterState) => setFilters(f);

  if (!recipes || !session) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  const heading = (
    <div className="flex flex-wrap justify-between items-center gap-3">
      <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
        <ChefHat className="w-6 h-6 text-emerald-400" /> {isDietitian ? 'Mes recettes et aliments' : 'Recettes'}
      </h1>
      {!(isDietitian && foodsView) && (
      <Link
        href="/recipes/create"
        className="text-sm font-medium bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 px-4 py-2 rounded-lg border border-emerald-500/20 flex items-center gap-1.5"
      >
        <Plus className="w-4 h-4" /> Créer une recette
      </Link>
      )}
    </div>
  );

  if (!isDietitian && meId) {
    return (
      <PatientRecipes
        recipes={recipes}
        meId={meId}
        focusId={params.get('recipe')}
        filter={filter}
        onFilter={setFilter}
        search={search}
        onSearch={setSearch}
        webgl={webgl}
      >
        {heading}
      </PatientRecipes>
    );
  }

  const views = (
    <div role="tablist" aria-label="Recettes ou aliments" className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-1 gap-1">
      {(
        [
          [false, 'Recettes'],
          [true, 'Aliments'],
        ] as const
      ).map(([foods, label]) => (
        <button
          key={label}
          role="tab"
          aria-selected={foodsView === foods}
          onClick={() => setView(foods)}
          className={`text-sm px-3 py-1.5 rounded-md ${foodsView === foods ? 'bg-emerald-500/15 text-emerald-300' : 'text-slate-400 hover:text-slate-100'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (foodsView) {
    return (
      <div className="w-full px-4 md:px-8 pb-10 space-y-5">
        {heading}
        {views}
        <DietitianFoods />
      </div>
    );
  }

  return (
    <div className="w-full px-4 md:px-8 pb-10 space-y-5">
      {heading}
      {views}
      <div className="space-y-2">
        <Toolbar search={search} onSearch={setSearch}>
          <RecipeFilterButton recipes={recipes} value={filter} onChange={setFilter} />
        </Toolbar>
        <ActiveRecipeFilters value={filter} onChange={setFilter} />
      </div>
      <p className="text-sm text-slate-400">
        Touchez une recette pour la voir en détail. Partagez-la depuis l&apos;onglet Discussions (bouton toque sous le fil) : le patient la retrouve dans
        ses recettes.
      </p>
      <RecipeGrid recipes={recipes} filter={filter} empty="Aucune recette pour le moment" onFilter={setFilter} />
    </div>
  );
}

// Patient : la galerie occupe toute la largeur et le reste de la hauteur de l'écran ; elle est remontée à
// chaque filtre pour repartir de la recette du milieu (ou de la recette demandée par ?recipe=)
function PatientRecipes({
  recipes,
  meId,
  focusId,
  filter,
  onFilter,
  search,
  onSearch,
  webgl,
  children,
}: {
  recipes: Recipe[];
  meId: string;
  focusId: string | null;
  filter: RecipeFilterState;
  onFilter: (f: RecipeFilterState) => void;
  search: string;
  onSearch: (search: string) => void;
  webgl: boolean | null;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const height = useFillHeight(ref);
  const shown = recipes.filter((r) => matchesRecipe(r, filter, meId));
  const label = filter.origin === 'MINE' ? 'Mes recettes' : filter.origin === 'CLARA' ? 'Recettes envoyées par Clara' : 'Recettes';

  let body: ReactNode;
  if (recipes.length === 0) {
    body = <Empty icon={ChefHat} title="Aucune recette pour le moment : « Apprendre la recette » dans les Discussions ajoute ici celles de Clara" compact />;
  } else if (shown.length === 0) {
    body = <NoMatch filter={filter} onReset={() => onFilter({ ...filter, ...EMPTY_FILTERS })} />;
  } else if (webgl === false) {
    body = <RecipeGrid recipes={recipes} filter={filter} meId={meId} empty="" onFilter={onFilter} />;
  } else if (webgl) {
    body = (
      <div className="h-full w-screen ml-[calc(50%-50vw)]">
        <RecipeCarousel
          key={`${filter.origin}-${filter.category}-${filter.tags.join(',')}-${filter.query}`}
          recipes={shown}
          meId={meId}
          focusId={focusId}
          label={label}
        />
      </div>
    );
  }

  return (
    <div ref={ref} style={height ? { height } : undefined} className="flex flex-col">
      <div className="px-4 pb-2 space-y-3">
        {children}
        <div className="space-y-2">
          <Toolbar search={search} onSearch={onSearch}>
            <RecipeFilterButton recipes={recipes} value={filter} onChange={onFilter} meId={meId} />
          </Toolbar>
          <ActiveRecipeFilters value={filter} onChange={onFilter} />
        </div>
      </div>
      <div className={`min-h-0 flex-1 ${webgl === false ? 'overflow-y-auto px-4 pb-6' : ''}`}>{body}</div>
    </div>
  );
}

// Hauteur restante entre le haut de l'élément et le bas de la fenêtre (420 px au minimum)
function useFillHeight(ref: RefObject<HTMLElement>) {
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const update = () => {
      const el = ref.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      setHeight(Math.max(420, window.innerHeight - top));
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [ref]);
  return height;
}

// Recherche + bouton « Filtres » sur une ligne
function Toolbar({ search, onSearch, children }: { search: string; onSearch: (v: string) => void; children: ReactNode }) {
  return (
    <div className="flex items-stretch gap-2 max-w-xl">
      <div className="min-w-0 flex-1">
        <SearchBox value={search} onChange={onSearch} />
      </div>
      {children}
    </div>
  );
}

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Rechercher une recette…"
        aria-label="Rechercher une recette par son nom"
        className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-9 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
      />
      {value && (
        <button onClick={() => onChange('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-100" aria-label="Effacer la recherche">
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

// Aucun résultat : la recherche, ou les filtres (avec un raccourci pour les retirer)
function NoMatch({ filter, onReset }: { filter: RecipeFilterState; onReset: () => void }) {
  const action = activeFilterCount(filter) > 0 && (
    <button onClick={onReset} className="text-sm font-medium text-emerald-400 hover:text-emerald-300">
      Retirer les filtres
    </button>
  );
  return filter.query ? (
    <Empty icon={SearchX} title="Aucune recette ne correspond à votre recherche" action={action} compact>
      Vérifiez l&apos;orthographe ou retirez des filtres.
    </Empty>
  ) : (
    <Empty icon={UtensilsCrossed} title="Aucune recette ne correspond à ces filtres" action={action} compact />
  );
}

function RecipeGrid({
  recipes,
  filter,
  meId,
  empty,
  onFilter,
}: {
  recipes: Recipe[];
  filter: RecipeFilterState;
  meId?: string;
  empty: string;
  onFilter: (f: RecipeFilterState) => void;
}) {
  if (recipes.length === 0) return <Empty icon={ChefHat} title={empty} compact />;
  const shown = recipes.filter((r) => matchesRecipe(r, filter, meId));
  if (shown.length === 0) return <NoMatch filter={filter} onReset={() => onFilter({ ...filter, ...EMPTY_FILTERS })} />;
  return (
    <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
      {shown.map((r) => (
        <RecipeTile key={r.id} recipe={r} />
      ))}
    </div>
  );
}

// Vignette de la liste : un clic ouvre la vue détaillée
function RecipeTile({ recipe }: { recipe: Recipe }) {
  const perPortion = recipeTotals(recipe).calories / recipe.servings;
  return (
    <Link
      href={`/recipes/${recipe.id}`}
      className="group bg-slate-900 border border-slate-800 rounded-xl overflow-hidden hover:border-emerald-500/50 transition-colors flex flex-col"
    >
      <RecipePhoto recipe={recipe} className="w-full aspect-[4/3]" />
      <span className="p-3 space-y-1">
        <span className="block text-sm font-semibold text-slate-100 group-hover:text-emerald-400 line-clamp-2">{recipe.name}</span>
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-400">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300 bg-emerald-500/15 rounded px-1.5 py-0.5">
            {RECIPE_CATEGORY_LABELS[recipe.category]}
          </span>
          {Math.round(perPortion)} kcal / portion
        </span>
        {recipe.tags.length > 0 && (
          <span className="block text-[11px] text-sky-300/90 line-clamp-1">
            {RECIPE_TAGS.filter((t) => recipe.tags.includes(t))
              .map((t) => RECIPE_TAG_LABELS[t])
              .join(' · ')}
          </span>
        )}
      </span>
    </Link>
  );
}
