'use client';

import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { ChefHat, Coffee, Cookie, Loader2, Plus, Search, SearchX, Send, Tag, UserRound, UtensilsCrossed, X, type LucideIcon } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { matchesSearch, normalizeSearch, useDebounced } from '@/lib/search';
import { RECIPE_CATEGORY_LABELS, RECIPE_TAGS, RECIPE_TAG_LABELS, recipeTotals, type Recipe, type RecipeCategory, type RecipeTag } from '@/lib/types';
import RecipePhoto from '@/components/RecipePhoto';
import Empty from '@/components/Empty';
import RecipeCarousel, { useWebGL2 } from '@/components/RecipeCarousel';

// Onglet Recettes.
// - Clara : ses recettes, à partager aux patients depuis l'onglet Discussions ; vignettes, un clic ouvre la vue détaillée /recipes/[id] ;
// - patient : ses recettes et celles apprises de Clara, en galerie circulaire plein écran (RecipeCarousel ;
//   vignettes si le navigateur n'a pas WebGL2), filtrables par origine.
// ?recipe=<id> (patient) : la galerie s'ouvre centrée sur cette recette (redirection après « Apprendre la recette »).
// Filtres : recherche par nom (sans accents ni casse, appliquée après un court délai : la galerie est remontée
// à chaque changement de filtre), catégorie (une seule) et étiquettes (la recette doit les avoir toutes).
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
  const [category, setCategory] = useState<Filter>('ALL');
  const [tags, setTags] = useState<RecipeTag[]>([]);
  const [search, setSearch] = useState('');
  const query = useDebounced(normalizeSearch(search));
  const isDietitian = session?.user.role === 'DIETITIAN';
  const webgl = useWebGL2();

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
  const filter = { category, tags, query };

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
        <ChefHat className="w-6 h-6 text-emerald-400" /> {isDietitian ? 'Mes recettes' : 'Recettes'}
      </h1>
      <Link
        href="/recipes/create"
        className="text-sm font-medium bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 px-4 py-2 rounded-lg border border-emerald-500/20 flex items-center gap-1.5"
      >
        <Plus className="w-4 h-4" /> Créer une recette
      </Link>
    </div>
  );

  if (!isDietitian && meId) {
    return (
      <PatientRecipes
        recipes={recipes}
        meId={meId}
        focusId={params.get('recipe')}
        filter={filter}
        search={search}
        onSearch={setSearch}
        onCategory={setCategory}
        onTags={setTags}
        webgl={webgl}
      >
        {heading}
      </PatientRecipes>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 pb-10 space-y-5">
      {heading}
      <SearchBox value={search} onChange={setSearch} />
      <FilterBar recipes={recipes} value={category} onChange={setCategory} />
      <TagFilterBar recipes={recipes} value={tags} onChange={setTags} />
      <p className="text-sm text-slate-400">
        Touchez une recette pour la voir en détail. Partagez-la depuis l&apos;onglet Discussions (bouton toque sous le fil) : le patient la retrouve dans
        ses recettes.
      </p>
      <RecipeGrid recipes={recipes} filter={filter} empty="Aucune recette pour le moment" />
    </div>
  );
}

type Origin = 'ALL' | 'CLARA' | 'MINE';

// Patient : la galerie occupe toute la largeur et le reste de la hauteur de l'écran ; elle est remontée à
// chaque filtre pour repartir de la recette du milieu (ou de la recette demandée par ?recipe=)
function PatientRecipes({
  recipes,
  meId,
  focusId,
  filter,
  search,
  onSearch,
  onCategory,
  onTags,
  webgl,
  children,
}: {
  recipes: Recipe[];
  meId: string;
  focusId: string | null;
  filter: Filters;
  search: string;
  onSearch: (search: string) => void;
  onCategory: (f: Filter) => void;
  onTags: (tags: RecipeTag[]) => void;
  webgl: boolean | null;
  children: ReactNode;
}) {
  const [origin, setOrigin] = useState<Origin>('ALL');
  const ref = useRef<HTMLDivElement>(null);
  const height = useFillHeight(ref);
  const mine = recipes.filter((r) => r.creatorId === meId);
  const fromClara = recipes.filter((r) => r.creatorId !== meId);
  const byOrigin = origin === 'ALL' ? recipes : origin === 'MINE' ? mine : fromClara;
  const shown = byOrigin.filter((r) => matches(r, filter));
  const label = origin === 'MINE' ? 'Mes recettes' : origin === 'CLARA' ? 'Recettes envoyées par Clara' : 'Recettes';

  let body: ReactNode;
  if (byOrigin.length === 0) {
    const title =
      origin === 'MINE'
        ? 'Vous n’avez pas encore créé de recette'
        : origin === 'CLARA'
          ? 'Aucune recette de Clara pour le moment : « Apprendre la recette » dans les Discussions l’ajoute ici'
          : 'Aucune recette pour le moment';
    body = <Empty icon={ChefHat} title={title} compact />;
  } else if (shown.length === 0) {
    body = <NoMatch filter={filter} />;
  } else if (webgl === false) {
    body = <RecipeGrid recipes={byOrigin} filter={filter} empty="" />;
  } else if (webgl) {
    body = (
      <div className="h-full w-screen ml-[calc(50%-50vw)]">
        <RecipeCarousel
          key={`${origin}-${filter.category}-${filter.tags.join(',')}-${filter.query}`}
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
        <SearchBox value={search} onChange={onSearch} />
        <PillGroup<Origin>
          label="Filtrer par origine"
          value={origin}
          onChange={setOrigin}
          options={[
            { value: 'ALL', label: 'Toutes', Icon: ChefHat, count: recipes.length },
            { value: 'CLARA', label: 'Envoyées par Clara', Icon: Send, count: fromClara.length },
            { value: 'MINE', label: 'Mes recettes', Icon: UserRound, count: mine.length },
          ]}
        />
        {/* « Toutes » une seule fois à l'écran : la 2e rangée dit « Toutes catégories » */}
        <FilterBar recipes={byOrigin} value={filter.category} onChange={onCategory} allLabel="Toutes catégories" />
        <TagFilterBar recipes={byOrigin} value={filter.tags} onChange={onTags} />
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

type Filter = 'ALL' | RecipeCategory;
// query : saisie normalisée (normalizeSearch)
type Filters = { category: Filter; tags: RecipeTag[]; query: string };

const matches = (r: Recipe, { category, tags, query }: Filters) =>
  (category === 'ALL' || r.category === category) && tags.every((t) => r.tags.includes(t)) && matchesSearch(r.name, query);

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative max-w-md">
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

// Aucun résultat : la recherche, ou les pastilles
function NoMatch({ filter }: { filter: Filters }) {
  return filter.query ? (
    <Empty icon={SearchX} title="Aucune recette ne correspond à votre recherche" compact>
      Vérifiez l&apos;orthographe ou retirez des filtres.
    </Empty>
  ) : (
    <Empty icon={UtensilsCrossed} title="Aucune recette ne correspond à ces filtres" compact />
  );
}

const FILTERS: { value: Filter; label: string; Icon: LucideIcon }[] = [
  { value: 'ALL', label: 'Toutes', Icon: ChefHat },
  { value: 'BREAKFAST', label: 'Petit-déjeuner', Icon: Coffee },
  { value: 'SNACK', label: 'Collations', Icon: Cookie },
  { value: 'MEAL', label: 'Repas', Icon: UtensilsCrossed },
];

// Pastilles de filtre par catégorie, avec le nombre de recettes de chacune
function FilterBar({ recipes, value, onChange, allLabel }: { recipes: Recipe[]; value: Filter; onChange: (f: Filter) => void; allLabel?: string }) {
  return (
    <PillGroup
      label="Filtrer par catégorie"
      value={value}
      onChange={onChange}
      options={FILTERS.map((f) => ({
        ...f,
        label: f.value === 'ALL' && allLabel ? allLabel : f.label,
        count: f.value === 'ALL' ? recipes.length : recipes.filter((r) => r.category === f.value).length,
      }))}
    />
  );
}

function PillGroup<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; Icon: LucideIcon; count: number }[];
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map(({ value: v, label, Icon, count }) => {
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

// Pastilles des étiquettes présentes dans les recettes (plusieurs à la fois : la recette doit toutes les avoir)
function TagFilterBar({ recipes, value, onChange }: { recipes: Recipe[]; value: RecipeTag[]; onChange: (tags: RecipeTag[]) => void }) {
  const used = RECIPE_TAGS.filter((t) => value.includes(t) || recipes.some((r) => r.tags.includes(t)));
  if (used.length === 0) return null;
  const toggle = (t: RecipeTag) => onChange(value.includes(t) ? value.filter((x) => x !== t) : [...value, t]);
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrer par étiquette">
      <Tag className="w-4 h-4 text-slate-500 mr-0.5" aria-hidden />
      {used.map((t) => {
        const active = value.includes(t);
        const count = recipes.filter((r) => r.tags.includes(t)).length;
        return (
          <button
            key={t}
            onClick={() => toggle(t)}
            aria-pressed={active}
            className={`text-xs rounded-full px-2.5 py-1 border transition-colors ${
              active ? 'bg-sky-500/20 border-sky-500/50 text-sky-200 font-semibold' : 'border-slate-700 text-slate-400 hover:border-sky-500/50 hover:text-slate-200'
            }`}
          >
            {RECIPE_TAG_LABELS[t]} <span className="opacity-70">{count}</span>
          </button>
        );
      })}
      {value.length > 0 && (
        <button onClick={() => onChange([])} className="text-xs text-slate-400 hover:text-slate-200 inline-flex items-center gap-0.5 ml-1">
          <X className="w-3.5 h-3.5" /> Effacer
        </button>
      )}
    </div>
  );
}

function RecipeGrid({ recipes, filter, empty }: { recipes: Recipe[]; filter: Filters; empty: string }) {
  if (recipes.length === 0) return <Empty icon={ChefHat} title={empty} compact />;
  const shown = recipes.filter((r) => matches(r, filter));
  if (shown.length === 0) return <NoMatch filter={filter} />;
  return (
    <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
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
