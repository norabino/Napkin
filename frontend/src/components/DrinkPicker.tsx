'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { Info, Loader2, Minus, Plus, TriangleAlert, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/cn';
import { MEAL_LABELS, defaultMealType, type MealItem } from '@/lib/types';
import { Bone, SkeletonBlock } from '@/components/Skeleton';

// Boissons de l'hydratation (catalogue : backend/src/drinks.ts, GET /api/drinks).
// Chaque boisson ouvre une fenêtre : type, taille, lait, « 0 % de sucres », nombre de verres ou tasses.
// Validée, elle s'ajoute au journal du jour, dans le repas de l'heure (`defaultMealType`) ; seuls le café,
// le thé et l'infusion comptent dans l'hydratation.
interface DrinkSize {
  key: string;
  label?: string;
  ml: number;
  kcal?: number;
}
interface DrinkVariant {
  key: string;
  label: string;
  sizes: DrinkSize[];
  milk?: { coffeeMl: number; milkMl: number };
  addon?: { key: string; label: string; values: { kcal: number } };
}
interface Drink {
  key: string;
  label: string;
  emoji: string;
  unit: string;
  hydration: boolean;
  sugar?: boolean;
  variantLabel?: string;
  variants: DrinkVariant[];
  defaultVariant?: string;
  zero?: { label: string; values: { kcal: number } };
  note?: string;
  provisional?: boolean;
}
interface Milk {
  key: string;
  label: string;
}
interface Catalog {
  drinks: Drink[];
  milks: Milk[];
  sugarLumpGrams: number;
  maxSugarLumps: number;
  maxCount: number;
}

const fmtMl = (ml: number) => (ml >= 1000 ? `${(ml / 1000).toLocaleString('fr-FR')} L` : `${ml} ml`);
const sizeLabel = (s: DrinkSize) => (s.label ? `${s.label} · ${fmtMl(s.ml)}` : fmtMl(s.ml));
const plural = (n: number, word: string) => `${n} ${word}${n > 1 && !word.endsWith('s') ? 's' : ''}`;
// Pastilles : `ring` plutôt que `border` (le thème papier repeint les cartes .rounded-xl.border)
const chip = 'min-h-11 px-3 rounded-xl text-sm transition-colors';
const idle = 'bg-slate-900/70 ring-1 ring-inset ring-slate-700 text-slate-100 hover:ring-emerald-500';
const active = 'bg-emerald-500 ring-2 ring-inset ring-emerald-300 text-slate-950 font-semibold';

export default function DrinkPicker({
  day,
  onAdded,
  onWaterChange,
  immersive,
}: {
  day: string;
  onAdded: (items: MealItem[]) => void;
  onWaterChange: (liters: number | null) => void;
  immersive?: boolean;
}) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [selected, setSelected] = useState<Drink | null>(null);

  useEffect(() => {
    apiFetch<Catalog>('/api/drinks')
      .then(setCatalog)
      .catch((err) => toast.error(`Boissons indisponibles : ${err.message}`));
  }, []);

  const text = immersive ? 'text-slate-50 drop-shadow' : 'text-slate-300';
  const muted = immersive ? 'text-slate-50/90 drop-shadow' : 'text-slate-500';

  if (!catalog) return (
      <SkeletonBlock className="grid grid-cols-3 gap-2">
        {Array.from({ length: 9 }, (_, i) => (
          <Bone key={i} className="h-20" />
        ))}
      </SkeletonBlock>
    );

  return (
    <section className="space-y-3" aria-label="Boissons">
      <h3 className={cn('text-sm font-semibold', text)}>Boissons</h3>
      <p className={cn('text-xs', muted)}>Ajoutées au journal du jour. Le café, le thé et l&apos;infusion comptent aussi dans l&apos;hydratation.</p>
      <div className="grid grid-cols-4 gap-2">
        {catalog.drinks.map((d) => (
          <button
            key={d.key}
            type="button"
            onClick={() => setSelected(d)}
            aria-haspopup="dialog"
            className={cn('min-h-16 rounded-xl flex flex-col items-center justify-center gap-0.5 px-1 py-2 text-xs leading-tight', idle)}
          >
            <span className="text-xl" aria-hidden>
              {d.emoji}
            </span>
            {d.label}
          </button>
        ))}
      </div>

      {selected && (
        <DrinkModal
          key={selected.key}
          drink={selected}
          catalog={catalog}
          day={day}
          onClose={() => setSelected(null)}
          onDone={(res) => {
            onAdded(res.items);
            onWaterChange(res.water);
            setSelected(null);
          }}
        />
      )}
    </section>
  );
}

function DrinkModal({
  drink,
  catalog,
  day,
  onClose,
  onDone,
}: {
  drink: Drink;
  catalog: Catalog;
  day: string;
  onClose: () => void;
  onDone: (res: { items: MealItem[]; water: number | null }) => void;
}) {
  const initial = drink.variants.find((v) => v.key === drink.defaultVariant) ?? drink.variants[0];
  const [variantKey, setVariantKey] = useState(initial?.key ?? '');
  const [sizeKey, setSizeKey] = useState(initial?.sizes[0]?.key ?? '');
  const [milk, setMilk] = useState(catalog.milks[0]?.key ?? '');
  const [zero, setZero] = useState(false);
  const [addon, setAddon] = useState(false);
  const [count, setCount] = useState(1);
  const [sugar, setSugar] = useState(0);
  const [saving, setSaving] = useState(false);
  // Repas déterminé par l'heure (même règle que l'ajout d'un aliment)
  const [mealType] = useState(defaultMealType);

  const variant = drink.variants.find((v) => v.key === variantKey);
  const size = variant?.sizes.find((s) => s.key === sizeKey) ?? variant?.sizes[0];

  // Échap ferme la fenêtre seule (pas le panneau « + » en dessous)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const chooseVariant = (v: DrinkVariant) => {
    setVariantKey(v.key);
    setAddon(false);
    setSizeKey(v.sizes[0]?.key ?? '');
  };

  const add = async () => {
    if (!variant || !size) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ items: MealItem[]; water: number | null }>(`/api/logs/${day}/drinks`, {
        method: 'POST',
        body: {
          drink: drink.key,
          variant: variant.key,
          size: size.key,
          count,
          mealType,
          ...(variant.milk ? { milk } : {}),
          ...(drink.zero && zero ? { zero: true } : {}),
          ...(variant.addon && addon ? { addon: true } : {}),
          ...(drink.sugar && sugar ? { sugar } : {}),
        },
      });
      toast.success(`${variant.label} ajouté au journal (${MEAL_LABELS[mealType].toLowerCase()})`);
      onDone(res);
    } catch (err: any) {
      toast.error(err.message);
      setSaving(false);
    }
  };

  // Calories de Clara pour la portion, quand elles sont données (aperçu)
  // (option cochée : ses calories s'ajoutent)
  const kcal = drink.zero && zero ? drink.zero.values.kcal : size?.kcal === undefined ? undefined : size.kcal + (variant?.addon && addon ? variant.addon.values.kcal : 0);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drink-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="touch-ui w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-slate-900 border border-slate-800 rounded-t-2xl sm:rounded-2xl p-4 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="drink-modal-title" className="text-base font-semibold text-slate-100 flex items-center gap-2">
            <span className="text-2xl" aria-hidden>
              {drink.emoji}
            </span>
            {drink.label}
          </h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-100" aria-label="Fermer" autoFocus>
            <X className="w-5 h-5" />
          </button>
        </div>

        {!variant || !size ? null : (
          <>
            {drink.variants.length > 1 && (
              <Choice label={drink.variantLabel ?? 'Type'}>
                {drink.variants.map((v) => (
                  <button key={v.key} type="button" onClick={() => chooseVariant(v)} aria-pressed={variant.key === v.key} className={cn(chip, variant.key === v.key ? active : idle)}>
                    {v.label}
                  </button>
                ))}
              </Choice>
            )}

            {variant.sizes.length > 1 ? (
              <Choice label="Taille">
                {variant.sizes.map((s) => (
                  <button key={s.key} type="button" onClick={() => setSizeKey(s.key)} aria-pressed={size.key === s.key} className={cn(chip, size.key === s.key ? active : idle)}>
                    {sizeLabel(s)}
                  </button>
                ))}
              </Choice>
            ) : (
              <p className="text-xs text-slate-400">
                {sizeLabel(size)}
                {variant.milk && ` (${variant.milk.coffeeMl} ml de café + ${variant.milk.milkMl} ml de lait)`}
              </p>
            )}

            {variant.milk && (
              <Choice label="Lait">
                {catalog.milks.map((m) => (
                  <button key={m.key} type="button" onClick={() => setMilk(m.key)} aria-pressed={milk === m.key} className={cn(chip, milk === m.key ? active : idle)}>
                    {m.label}
                  </button>
                ))}
              </Choice>
            )}

            {variant.addon && (
              <label className="flex items-center gap-3 min-h-11 text-sm text-slate-200 cursor-pointer">
                <input type="checkbox" checked={addon} onChange={(e) => setAddon(e.target.checked)} className="w-5 h-5 accent-emerald-500" />
                {variant.addon.label}
              </label>
            )}

            {drink.zero && (
              <label className="flex items-center gap-3 min-h-11 text-sm text-slate-200 cursor-pointer">
                <input type="checkbox" checked={zero} onChange={(e) => setZero(e.target.checked)} className="w-5 h-5 accent-emerald-500" />
                {drink.zero.label}
              </label>
            )}

            <Stepper
              label={`Nombre (${drink.unit}s)`}
              value={count}
              min={1}
              max={catalog.maxCount}
              onChange={setCount}
              hint={`${plural(count, drink.unit)} × ${fmtMl(size.ml)} = ${fmtMl(count * size.ml)}${kcal !== undefined ? ` · ${Math.round(kcal * count)} kcal` : ''}`}
            />

            {drink.sugar && <Stepper label={`Sucres (morceaux de ${catalog.sugarLumpGrams} g)`} value={sugar} min={0} max={catalog.maxSugarLumps} onChange={setSugar} />}

            {drink.note && (
              <p className="text-xs text-slate-400 flex items-start gap-1.5">
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {drink.note}
              </p>
            )}
            {drink.provisional && (
              <p className="text-xs text-amber-400 flex items-start gap-1.5">
                <TriangleAlert className="w-3.5 h-3.5 mt-0.5 shrink-0" /> Valeurs provisoires, à valider avec votre diététicienne. L&apos;alcool ne compte pas dans l&apos;hydratation.
              </p>
            )}

            <p className="text-xs text-slate-400">
              Ajouté au journal : <span className="text-slate-200 font-medium">{MEAL_LABELS[mealType]}</span>
              {drink.hydration && ' · compte dans l’hydratation'}
            </p>

            <button
              type="button"
              onClick={add}
              disabled={saving}
              className="w-full min-h-11 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-xl px-4 text-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Ajouter {plural(count, drink.unit)}
            </button>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}

function Choice({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-slate-400">{label}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Stepper({ label, value, min, max, onChange, hint }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void; hint?: string }) {
  const btn = 'w-11 h-11 rounded-xl border border-slate-700 bg-slate-800 text-emerald-400 flex items-center justify-center disabled:opacity-40';
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-sm text-slate-200">{label}</p>
        {hint && <p className="text-xs text-slate-500">{hint}</p>}
      </div>
      <div className="flex items-center gap-2">
        <button type="button" className={btn} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`${label} : moins`}>
          <Minus className="w-4 h-4" />
        </button>
        <span className="w-6 text-center font-semibold text-slate-100 tabular-nums" aria-live="polite">
          {value}
        </span>
        <button type="button" className={btn} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`${label} : plus`}>
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
