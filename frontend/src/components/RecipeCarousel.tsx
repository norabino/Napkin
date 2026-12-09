'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Send, UserRound } from 'lucide-react';
import CircularGallery, { type GalleryItem } from '@/components/CircularGallery';
import { loadAuthImage } from '@/lib/authImage';
import { RECIPE_CATEGORY_LABELS, recipeTotals, type Recipe } from '@/lib/types';
import { Bone, SkeletonBlock } from '@/components/Skeleton';

// Galerie circulaire des recettes (onglet Recettes du patient) : glisser (ou ← →) pour parcourir, un clic
// centre une recette, un clic sur la recette centrale ouvre la vue détaillée. Liste finie (chaque recette
// une seule fois). Remplit son parent (h-full) ; fond transparent : la page garde ses couleurs.
// `focusId` : recette centrée au départ (sinon celle du milieu, pour remplir l'écran des deux côtés).
export default function RecipeCarousel({
  recipes,
  meId,
  label,
  focusId,
}: {
  recipes: Recipe[];
  meId: string;
  label: string;
  focusId?: string | null;
}) {
  const router = useRouter();
  const theme = useThemeColors();
  const photos = useRecipePhotos(recipes);
  const focused = focusId ? recipes.findIndex((r) => r.id === focusId) : -1;
  const start = focused >= 0 ? focused : Math.floor((recipes.length - 1) / 2);
  const [active, setActive] = useState(start);

  const items = useMemo<GalleryItem[] | null>(() => {
    if (!theme || !photos) return null;
    const placeholder = placeholderImage(theme);
    return recipes.map((r) => ({ image: photos.get(r.id) ?? placeholder, text: r.name, alt: r.name }));
  }, [recipes, photos, theme]);

  if (!items || !theme) {
    return (
      <SkeletonBlock className="flex h-full items-center justify-center gap-4 overflow-hidden px-4"><Bone className="hidden md:block h-3/5 w-1/5 rounded-2xl" /><Bone className="h-4/5 w-3/4 md:w-2/5 rounded-2xl" /><Bone className="hidden md:block h-3/5 w-1/5 rounded-2xl" /></SkeletonBlock>
    );
  }

  const current = recipes[active % recipes.length];
  const perPortion = recipeTotals(current).calories / current.servings;

  return (
    <div className="flex h-full flex-col gap-2">
      {/* Hauteur portée par le parent : la feuille de style de la galerie impose height: 100 % ;
          ombre sous les titres, qui passent sur le décor (collines) */}
      <div className="min-h-0 flex-1 [&_.circular-gallery-label]:[text-shadow:0_1px_8px_rgb(0_0_0/0.7)]">
        <CircularGallery
          items={items}
          aria-label={label}
          textColor={theme.text}
          font={`700 26px ${theme.font}`}
          bend={2}
          borderRadius={0.06}
          openOnClick={false}
          loop={false}
          startIndex={start}
          onItemClick={(_, index) => router.push(`/recipes/${recipes[index].id}`)}
          onActiveChange={setActive}
        />
      </div>
      {/* Recette au centre : origine, catégorie, valeur par portion, lien (aussi accessible sans la galerie) ;
          pastille sombre pour rester lisible sur le décor du bas de page */}
      <div className="mx-auto mb-3 w-fit max-w-[calc(100%-2rem)] space-y-1 rounded-2xl bg-slate-950/80 px-4 py-2 shadow-lg backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-slate-300" aria-live="polite">
        <span className="inline-flex items-center gap-1">
          {current.creatorId === meId ? <UserRound className="h-4 w-4 text-emerald-400" /> : <Send className="h-4 w-4 text-emerald-400" />}
          {current.creatorId === meId ? 'Ma recette' : 'Envoyée par Clara'}
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300 bg-emerald-500/15 rounded px-1.5 py-0.5">
          {RECIPE_CATEGORY_LABELS[current.category]}
        </span>
        <span>{Math.round(perPortion)} kcal / portion</span>
        <Link href={`/recipes/${current.id}`} className="inline-flex items-center gap-1 font-medium text-emerald-400 hover:text-emerald-300">
          Voir la recette <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <p className="text-center text-xs text-slate-400">
        Glissez ou utilisez les flèches pour parcourir ; touchez une recette pour la centrer, puis encore pour l&apos;ouvrir.
      </p>
      </div>
    </div>
  );
}

// La galerie dessine en WebGL2 : sans lui, la page garde la grille de vignettes
export function useWebGL2() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    setOk(Boolean(gl));
  }, []);
  return ok;
}

type ThemeColors = { text: string; sheet: string; accent: string; font: string };

// Couleurs et police du thème, lues dans les variables CSS (le canvas n'accepte pas var())
function useThemeColors() {
  const [colors, setColors] = useState<ThemeColors | null>(null);
  useEffect(() => {
    const css = getComputedStyle(document.documentElement);
    const rgb = (name: string) => `rgb(${css.getPropertyValue(name).trim().split(/\s+/).join(', ')})`;
    setColors({
      text: rgb('--slate-100'),
      sheet: rgb('--slate-900'),
      accent: rgb('--emerald-400'),
      font: css.getPropertyValue('--font-display').trim() || 'sans-serif',
    });
  }, []);
  return colors;
}

// Photos protégées en blob ; null tant que tout n'est pas chargé (évite un flash au remplacement de la vignette)
function useRecipePhotos(recipes: Recipe[]) {
  const [photos, setPhotos] = useState<Map<string, string> | null>(null);
  // Le parent refiltre la liste à chaque rendu : on ne recharge que si les recettes ou leurs photos changent
  const key = recipes.map((r) => `${r.id}:${r.photoUpdatedAt}`).join(',');
  useEffect(() => {
    let cancelled = false;
    setPhotos(null);
    Promise.all(
      recipes.map(async (r) => [r.id, r.photoUpdatedAt ? await loadAuthImage(`/api/recipes/${r.id}/photo`, r.photoUpdatedAt) : null] as const)
    ).then((entries) => {
      if (cancelled) return;
      setPhotos(new Map(entries.filter((e): e is readonly [string, string] => Boolean(e[1]))));
    });
    return () => {
      cancelled = true;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return photos;
}

// Recette sans photo : aplat du thème avec la toque (même rendu que RecipePhoto), rastérisé en PNG
const CHEF_HAT =
  'M17 21a1 1 0 0 0 1-1v-5.35c0-.457.316-.844.727-1.041a4 4 0 0 0-2.134-7.589 5 5 0 0 0-9.186 0 4 4 0 0 0-2.134 7.588c.411.198.727.585.727 1.041V20a1 1 0 0 0 1 1Z';
const placeholders = new Map<string, string>();

function placeholderImage({ sheet, accent }: ThemeColors) {
  const key = `${sheet}|${accent}`;
  const cached = placeholders.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = sheet;
  ctx.fillRect(0, 0, 800, 600);
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 800, 600);
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.translate(400 - 12 * 7, 300 - 12 * 7);
  ctx.scale(7, 7);
  ctx.stroke(new Path2D(CHEF_HAT));
  ctx.stroke(new Path2D('M6 17h12'));
  const url = canvas.toDataURL('image/png');
  placeholders.set(key, url);
  return url;
}
