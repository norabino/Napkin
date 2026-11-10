'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ChefHat, Coffee, Cookie, Send, SlidersHorizontal, UserRound, UtensilsCrossed, X, type LucideIcon } from 'lucide-react';
import { matchesSearch } from '@/lib/search';
import { RECIPE_TAG_LABELS, type Recipe, type RecipeCategory, type RecipeTag } from '@/lib/types';

// Filtres des recettes (Clara et patient), regroupés derrière un bouton « Filtres » :
// menu déroulant sur ordinateur, panneau en bas d'écran sur téléphone. Les filtres s'appliquent en direct ;
// chaque option affiche le nombre de recettes qu'on obtiendrait en la cochant (grisée à 0).
// Règles : une catégorie à la fois ; saisons cumulées en OU (« Été ou Automne ») ;
// les autres étiquettes en ET (la recette doit toutes les avoir) ; origine pour le patient seulement.

export type CategoryFilter = 'ALL' | RecipeCategory;
export type Origin = 'ALL' | 'CLARA' | 'MINE';
// query : saisie normalisée (normalizeSearch)
export type RecipeFilterState = { category: CategoryFilter; tags: RecipeTag[]; origin: Origin; query: string };

export const EMPTY_FILTERS: Omit<RecipeFilterState, 'query'> = { category: 'ALL', tags: [], origin: 'ALL' };

const SEASONS: RecipeTag[] = ['SPRING', 'SUMMER', 'AUTUMN', 'WINTER'];
const TAG_GROUPS: { title: string; hint?: string; tags: RecipeTag[] }[] = [
  { title: 'Saison', hint: 'une au moins', tags: SEASONS },
  { title: 'Atouts nutritionnels', tags: ['PROTEIN', 'LIGHT', 'LOW_GI', 'HIGH_FIBER'] },
  { title: 'Régime et pratique', tags: ['VEGETARIAN', 'GLUTEN_FREE', 'QUICK'] },
];

const CATEGORIES: { value: CategoryFilter; label: string; Icon: LucideIcon }[] = [
  { value: 'ALL', label: 'Toutes', Icon: ChefHat },
  { value: 'BREAKFAST', label: 'Petit-déjeuner', Icon: Coffee },
  { value: 'SNACK', label: 'Collation', Icon: Cookie },
  { value: 'MEAL', label: 'Repas', Icon: UtensilsCrossed },
];

const ORIGINS: { value: Origin; label: string; Icon: LucideIcon }[] = [
  { value: 'ALL', label: 'Toutes', Icon: ChefHat },
  { value: 'CLARA', label: 'Envoyées par Clara', Icon: Send },
  { value: 'MINE', label: 'Mes recettes', Icon: UserRound },
];

// meId : patient connecté (filtre d'origine) ; absent pour Clara
export function matchesRecipe(r: Recipe, f: RecipeFilterState, meId?: string) {
  if (f.category !== 'ALL' && r.category !== f.category) return false;
  if (meId && f.origin !== 'ALL' && (r.creatorId === meId) !== (f.origin === 'MINE')) return false;
  const seasons = f.tags.filter((t) => SEASONS.includes(t));
  if (seasons.length && !seasons.some((t) => r.tags.includes(t))) return false;
  if (!f.tags.filter((t) => !SEASONS.includes(t)).every((t) => r.tags.includes(t))) return false;
  return matchesSearch(r.name, f.query);
}

export const activeFilterCount = (f: RecipeFilterState) => (f.category !== 'ALL' ? 1 : 0) + (f.origin !== 'ALL' ? 1 : 0) + f.tags.length;

const categoryLabel = (c: CategoryFilter) => CATEGORIES.find((x) => x.value === c)!.label;
const originLabel = (o: Origin) => ORIGINS.find((x) => x.value === o)!.label;

export function RecipeFilterButton({
  recipes,
  value,
  onChange,
  meId,
}: {
  recipes: Recipe[];
  value: RecipeFilterState;
  onChange: (f: RecipeFilterState) => void;
  meId?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const active = activeFilterCount(value);
  const count = (f: RecipeFilterState) => recipes.filter((r) => matchesRecipe(r, f, meId)).length;
  const shown = count(value);

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onPointer = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleTag = (t: RecipeTag) =>
    value.tags.includes(t) ? value.tags.filter((x) => x !== t) : [...value.tags, t];

  return (
    <div ref={root} className="relative shrink-0">
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className={`h-full text-sm font-medium rounded-lg px-3.5 py-2 border flex items-center gap-2 transition-colors ${
          open || active
            ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-emerald-500/50 hover:text-slate-100'
        }`}
      >
        <SlidersHorizontal className="w-4 h-4" aria-hidden />
        Filtres
        {active > 0 && (
          <span className="min-w-5 h-5 px-1.5 rounded-full bg-emerald-500 text-slate-950 text-xs font-bold inline-flex items-center justify-center">
            {active}
          </span>
        )}
      </button>

      {open && (
        <>
          {/* Téléphone : fond assombri derrière le panneau du bas */}
          <div className="sm:hidden fixed inset-0 z-40 bg-black/50" aria-hidden />
          <div
            ref={panel}
            id={panelId}
            role="dialog"
            aria-label="Filtrer les recettes"
            tabIndex={-1}
            className="fixed inset-x-0 bottom-0 z-50 max-h-[85vh] flex flex-col rounded-t-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[min(26rem,calc(100vw-2rem))] sm:max-h-[70vh] sm:rounded-xl bg-slate-900 border border-slate-800 shadow-2xl outline-none"
          >
            <div className="flex items-center justify-between px-4 pt-4 pb-2">
              <h2 className="text-sm font-semibold text-slate-100">Filtrer les recettes</h2>
              <button onClick={() => close()} className="text-slate-400 hover:text-slate-100 p-1 -m-1" aria-label="Fermer les filtres">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto px-4 pb-3 space-y-4">
              {meId && (
                <Section title="Origine">
                  {ORIGINS.map(({ value: o, label, Icon }) => (
                    <Option
                      key={o}
                      label={label}
                      Icon={Icon}
                      active={value.origin === o}
                      count={count({ ...value, origin: o })}
                      onClick={() => onChange({ ...value, origin: o })}
                    />
                  ))}
                </Section>
              )}
              <Section title="Catégorie">
                {CATEGORIES.map(({ value: c, label, Icon }) => (
                  <Option
                    key={c}
                    label={label}
                    Icon={Icon}
                    active={value.category === c}
                    count={count({ ...value, category: c })}
                    onClick={() => onChange({ ...value, category: c })}
                  />
                ))}
              </Section>
              {TAG_GROUPS.map((g) => (
                <Section key={g.title} title={g.title} hint={g.hint}>
                  {g.tags.map((t) => {
                    const on = value.tags.includes(t);
                    return (
                      <Option
                        key={t}
                        label={RECIPE_TAG_LABELS[t]}
                        active={on}
                        tone="sky"
                        // Nombre obtenu en cochant l'étiquette (inchangé si elle l'est déjà)
                        count={count({ ...value, tags: on ? value.tags : [...value.tags, t] })}
                        onClick={() => onChange({ ...value, tags: toggleTag(t) })}
                      />
                    );
                  })}
                </Section>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-slate-800 px-4 py-3">
              <button
                onClick={() => onChange({ ...value, ...EMPTY_FILTERS })}
                disabled={active === 0}
                className="text-sm text-slate-400 hover:text-slate-100 disabled:opacity-40 disabled:hover:text-slate-400"
              >
                Réinitialiser
              </button>
              <button
                onClick={() => close()}
                className="text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 rounded-lg px-4 py-2"
              >
                Voir {shown} recette{shown > 1 ? 's' : ''}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2">
        {title} {hint && <span className="normal-case font-normal tracking-normal text-slate-500">({hint})</span>}
      </legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Option({
  label,
  Icon,
  active,
  count,
  onClick,
  tone = 'emerald',
}: {
  label: string;
  Icon?: LucideIcon;
  active: boolean;
  count: number;
  onClick: () => void;
  tone?: 'emerald' | 'sky';
}) {
  const empty = count === 0 && !active;
  const on =
    tone === 'sky' ? 'bg-sky-500/20 border-sky-500/50 text-sky-200 font-semibold' : 'bg-emerald-500 border-emerald-500 text-slate-950 font-semibold';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      disabled={empty}
      className={`text-sm rounded-full px-3 py-1.5 border flex items-center gap-1.5 transition-colors ${
        active ? on : 'border-slate-700 text-slate-300 hover:border-emerald-500/50 hover:text-slate-100'
      } ${empty ? 'opacity-40 cursor-not-allowed hover:border-slate-700 hover:text-slate-300' : ''}`}
    >
      {Icon && <Icon className="w-4 h-4" aria-hidden />}
      {label}
      <span className={`text-xs ${active && tone === 'emerald' ? 'text-slate-950/70' : 'text-slate-500'}`}>{count}</span>
    </button>
  );
}

// Filtres actifs sous la barre de recherche : chacun se retire d'un clic
export function ActiveRecipeFilters({ value, onChange }: { value: RecipeFilterState; onChange: (f: RecipeFilterState) => void }) {
  if (activeFilterCount(value) === 0) return null;
  const chips: { key: string; label: string; remove: () => void }[] = [
    ...(value.origin !== 'ALL' ? [{ key: 'origin', label: originLabel(value.origin), remove: () => onChange({ ...value, origin: 'ALL' }) }] : []),
    ...(value.category !== 'ALL'
      ? [{ key: 'category', label: categoryLabel(value.category), remove: () => onChange({ ...value, category: 'ALL' }) }]
      : []),
    ...value.tags.map((t) => ({ key: t, label: RECIPE_TAG_LABELS[t], remove: () => onChange({ ...value, tags: value.tags.filter((x) => x !== t) }) })),
  ];
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Filtres actifs">
      {chips.map((c) => (
        <button
          key={c.key}
          onClick={c.remove}
          className="text-xs rounded-full pl-2.5 pr-1.5 py-1 border border-emerald-500/30 bg-emerald-500/10 text-emerald-200 inline-flex items-center gap-1 hover:border-emerald-500/60"
          aria-label={`Retirer le filtre ${c.label}`}
        >
          {c.label} <X className="w-3.5 h-3.5" aria-hidden />
        </button>
      ))}
      <button onClick={() => onChange({ ...value, ...EMPTY_FILTERS })} className="text-xs text-slate-400 hover:text-slate-200 ml-1">
        Tout effacer
      </button>
    </div>
  );
}
