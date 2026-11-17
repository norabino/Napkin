'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Loader2, Minus, Plus, TriangleAlert } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/cn';
import { defaultMealType, type MealItem } from '@/lib/types';

// Boissons de l'hydratation (catalogue : backend/src/drinks.ts, GET /api/drinks).
// Une boisson ajoute son volume à l'hydratation (sauf l'alcool) et ses aliments CIQUAL au journal du jour.
interface DrinkVariant {
  key: string;
  label: string;
  ciqualCode: string;
  doseMl?: number;
}
interface Drink {
  key: string;
  label: string;
  emoji: string;
  kind: 'volume' | 'doses';
  defaultMl?: number;
  sizes?: number[];
  sugar?: boolean;
  hydration: boolean;
  variants: DrinkVariant[];
  variantLabel?: string;
  provisional?: boolean;
}
interface Catalog {
  drinks: Drink[];
  sugarLumpGrams: number;
  maxSugarLumps: number;
  maxDoses: number;
  maxMl: number;
}

const fmtMl = (ml: number) => (ml >= 1000 ? `${(ml / 1000).toLocaleString('fr-FR')} L` : `${ml} ml`);
// Pastilles : `ring` plutôt que `border` (le thème papier repeint les cartes .rounded-xl.border)
const chip = 'min-h-11 px-3 rounded-xl text-sm transition-colors';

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
  const [variant, setVariant] = useState('');
  const [ml, setMl] = useState(250);
  const [doses, setDoses] = useState(1);
  const [sugar, setSugar] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<Catalog>('/api/drinks')
      .then(setCatalog)
      .catch((err) => toast.error(`Boissons indisponibles : ${err.message}`));
  }, []);

  const choose = (d: Drink) => {
    if (selected?.key === d.key) return setSelected(null);
    setSelected(d);
    setVariant(d.variants[0]!.key);
    setMl(d.defaultMl ?? 250);
    setDoses(1);
    setSugar(0);
  };

  const add = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ items: MealItem[]; water: number | null }>(`/api/logs/${day}/drinks`, {
        method: 'POST',
        body: {
          drink: selected.key,
          variant,
          mealType: defaultMealType(),
          ...(selected.kind === 'doses' ? { doses } : { ml }),
          ...(selected.sugar && sugar ? { sugar } : {}),
        },
      });
      onAdded(res.items);
      onWaterChange(res.water);
      const v = selected.variants.find((x) => x.key === variant);
      toast.success(`${v && selected.variants.length > 1 ? v.label : selected.label} ajouté au journal`);
      setSelected(null);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const text = immersive ? 'text-slate-50 drop-shadow' : 'text-slate-300';
  const muted = immersive ? 'text-slate-50/90 drop-shadow' : 'text-slate-500';
  const idle = 'bg-slate-900/70 ring-1 ring-inset ring-slate-700 text-slate-100 hover:ring-emerald-500';
  const active = 'bg-emerald-500 ring-2 ring-inset ring-emerald-300 text-slate-950 font-semibold';

  if (!catalog) return <Loader2 className="w-5 h-5 animate-spin text-emerald-400 mx-auto" />;
  const v = selected?.variants.find((x) => x.key === variant);

  return (
    <section className="space-y-3" aria-label="Boissons">
      <h3 className={cn('text-sm font-semibold', text)}>Boissons</h3>
      <p className={cn('text-xs', muted)}>Ajoutées à l&apos;hydratation et au journal du jour (valeurs CIQUAL).</p>
      <div className="grid grid-cols-4 gap-2">
        {catalog.drinks.map((d) => (
          <button
            key={d.key}
            type="button"
            onClick={() => choose(d)}
            aria-pressed={selected?.key === d.key}
            className={cn('min-h-16 rounded-xl flex flex-col items-center justify-center gap-0.5 px-1 py-2 text-xs leading-tight', selected?.key === d.key ? active : idle)}
          >
            <span className="text-xl" aria-hidden>
              {d.emoji}
            </span>
            {d.label}
          </button>
        ))}
      </div>

      {selected && (
        <div className="rounded-xl border border-slate-700 bg-slate-900/85 p-3 space-y-3">
          {selected.variants.length > 1 && (
            <div className="space-y-1.5">
              <p className="text-xs text-slate-400">{selected.variantLabel ?? 'Type'}</p>
              <div className="flex flex-wrap gap-2">
                {selected.variants.map((x) => (
                  <button key={x.key} type="button" onClick={() => setVariant(x.key)} aria-pressed={variant === x.key} className={cn(chip, variant === x.key ? active : idle)}>
                    {x.label}
                    {selected.kind === 'doses' && x.doseMl && <span className="opacity-70"> · {fmtMl(x.doseMl)}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}

          {selected.kind === 'volume' ? (
            <div className="space-y-1.5">
              <p className="text-xs text-slate-400">Quantité</p>
              <div className="flex flex-wrap gap-2">
                {(selected.sizes ?? [selected.defaultMl ?? 250]).map((size) => (
                  <button key={size} type="button" onClick={() => setMl(size)} aria-pressed={ml === size} className={cn(chip, ml === size ? active : idle)}>
                    {fmtMl(size)}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <Stepper label="Doses" value={doses} min={1} max={catalog.maxDoses} onChange={setDoses} hint={v?.doseMl ? `${doses} × ${fmtMl(v.doseMl)} = ${fmtMl(doses * v.doseMl)}` : undefined} />
          )}

          {selected.sugar && (
            <Stepper label={`Sucres (morceaux de ${catalog.sugarLumpGrams} g)`} value={sugar} min={0} max={catalog.maxSugarLumps} onChange={setSugar} />
          )}

          {selected.provisional && (
            <p className="text-xs text-amber-400 flex items-start gap-1.5">
              <TriangleAlert className="w-3.5 h-3.5 mt-0.5 shrink-0" /> Une dose = un verre standard. Volumes provisoires, à vérifier avec votre diététicienne. L&apos;alcool ne compte pas dans
              l&apos;hydratation.
            </p>
          )}

          <button
            type="button"
            onClick={add}
            disabled={saving}
            className="w-full min-h-11 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-xl px-4 text-sm flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Ajouter
            {selected.kind === 'volume' ? ` ${fmtMl(ml)}` : ` ${doses} dose${doses > 1 ? 's' : ''}`}
          </button>
        </div>
      )}
    </section>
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
