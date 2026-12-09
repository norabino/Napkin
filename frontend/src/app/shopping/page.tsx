'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { CalendarDays, Check, ChefHat, LayoutList, Loader2, Minus, Plus, ShoppingCart, Store, Trash2, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import Empty from '@/components/Empty';
import { AISLES, AISLE_LABELS, formatGrams, type ShoppingItem } from '@/lib/types';

// Onglet Liste de courses (patient) : alimentée par les recettes (« Ajouter à ma liste de courses »)
// et le planning, une ligne par aliment, rangée par rayon (Protéines, Légumes, Fruits, Épicerie, Crémerie,
// Autres) ; cocher, retirer, vider. « Trier par repas » : mêmes articles regroupés par repas d'origine,
// quantités ajustables (+/−) — cela ne change que la liste, jamais le planning.
const SORT_KEY = 'napkin_shopping_sort';

// Pas du +/− selon la quantité
const stepOf = (g: number) => (g < 100 ? 10 : g < 500 ? 25 : 50);

type MealGroup = { key: string; label: string; order: string; lines: { item: ShoppingItem; grams: number }[] };

function groupByMeal(items: ShoppingItem[]): MealGroup[] {
  const groups = new Map<string, MealGroup>();
  for (const item of items) {
    const sources = item.sources?.length ? item.sources : [{ key: 'other', label: 'Autres ajouts', order: 'z', grams: item.grams }];
    for (const src of sources) {
      const g = groups.get(src.key) ?? { key: src.key, label: src.label, order: src.order, lines: [] };
      g.lines.push({ item, grams: src.grams });
      groups.set(src.key, g);
    }
  }
  return Array.from(groups.values()).sort((a, b) => a.order.localeCompare(b.order) || a.label.localeCompare(b.label, 'fr'));
}
export default function ShoppingPage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [items, setItems] = useState<ShoppingItem[] | null>(null);
  const [armed, setArmed] = useState(false);
  const [byMeal, setByMeal] = useState(false);

  // Mode de tri retenu par navigateur
  useEffect(() => {
    try {
      setByMeal(window.localStorage.getItem(SORT_KEY) === 'meal');
    } catch {}
  }, []);
  const toggleSort = () =>
    setByMeal((v) => {
      try {
        window.localStorage.setItem(SORT_KEY, v ? 'aisle' : 'meal');
      } catch {}
      return !v;
    });

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role === 'DIETITIAN') router.replace('/diet-dashboard');
  }, [ready, session, router]);

  useEffect(() => {
    if (!session) return;
    apiFetch<ShoppingItem[]>('/api/shopping')
      .then(setItems)
      .catch((err) => toast.error(err.message));
  }, [session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (request: () => Promise<ShoppingItem[] | undefined>, optimistic?: ShoppingItem[]) => {
    const previous = items;
    if (optimistic) setItems(optimistic);
    try {
      const fresh = await request();
      if (fresh) setItems(fresh);
    } catch (err: any) {
      setItems(previous);
      toast.error(err.message);
    }
  };

  if (!items || !session) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  const toBuy = items.filter((i) => !i.checked);
  const inCart = items.filter((i) => i.checked);

  const toggle = (item: ShoppingItem) =>
    run(
      () => apiFetch<ShoppingItem[]>(`/api/shopping/${item.id}`, { method: 'PATCH', body: { checked: !item.checked } }),
      items.map((i) => (i.id === item.id ? { ...i, checked: !i.checked } : i))
    );
  const remove = (item: ShoppingItem) =>
    run(async () => {
      await apiFetch(`/api/shopping/${item.id}`, { method: 'DELETE' });
      return undefined;
    }, items.filter((i) => i.id !== item.id));
  // Quantité d'un aliment pour un repas (0 = retiré de ce repas) : la liste seule change, pas le planning
  const adjust = (item: ShoppingItem, key: string, grams: number) => {
    const next = Math.max(0, Math.round(grams * 10) / 10);
    const optimistic = items.flatMap((i) => {
      if (i.id !== item.id) return [i];
      const sources = (i.sources?.length ? i.sources : [{ key: 'other', label: 'Autres ajouts', order: 'z', grams: i.grams }])
        .map((s) => (s.key === key ? { ...s, grams: next } : s))
        .filter((s) => s.grams > 0);
      const total = sources.reduce((sum, s) => sum + s.grams, 0);
      return total > 0 ? [{ ...i, sources, grams: total }] : [];
    });
    run(() => apiFetch<ShoppingItem[]>(`/api/shopping/${item.id}/sources`, { method: 'PATCH', body: { key, grams: next } }), optimistic);
  };
  const clear = (onlyChecked: boolean) => {
    if (!onlyChecked && !armed) {
      setArmed(true);
      setTimeout(() => setArmed(false), 3000);
      return;
    }
    setArmed(false);
    run(() => apiFetch<ShoppingItem[]>(`/api/shopping${onlyChecked ? '?checked=true' : ''}`, { method: 'DELETE' }));
  };

  return (
    <div className="touch-ui w-full px-4 md:px-8 pb-10 space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <ShoppingCart className="w-6 h-6 text-emerald-400" /> Liste de courses
        </h1>
        {items.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={toggleSort}
              aria-pressed={byMeal}
              className="min-h-10 text-sm text-slate-200 border border-slate-700 hover:bg-slate-800 rounded-lg px-3 flex items-center gap-1.5"
            >
              {byMeal ? <Store className="w-4 h-4" /> : <LayoutList className="w-4 h-4" />} {byMeal ? 'Trier par rayon' : 'Trier par repas'}
            </button>
            <button onClick={() => clear(false)} className="min-h-10 text-sm text-rose-400 hover:bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 flex items-center gap-1.5">
              <Trash2 className="w-4 h-4" /> {armed ? 'Confirmer ?' : 'Vider la liste'}
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <section className="bg-slate-900 rounded-xl border border-slate-800">
          <Empty
            icon={ShoppingCart}
            title="Votre liste est vide"
            action={
              <>
                <Link href="/recipes" className="text-sm font-medium bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                  <ChefHat className="w-4 h-4" /> Voir les recettes
                </Link>
                <Link href="/planning" className="text-sm text-slate-300 border border-slate-700 hover:bg-slate-800 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4" /> Ouvrir le planning
                </Link>
              </>
            }
          >
            Touchez « Ajouter à ma liste de courses » sur une recette, ou envoyez les repas de la semaine depuis le planning : les ingrédients s&apos;ajoutent ici,
            regroupés par aliment.
          </Empty>
        </section>
      ) : byMeal ? (
        <MealView items={items} onToggle={toggle} onAdjust={adjust} />
      ) : (
        <div className={`grid gap-5 items-start ${inCart.length > 0 ? 'xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''}`}>
          <section className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">À acheter ({toBuy.length})</h2>
            {toBuy.length === 0 ? (
              <p className="text-sm text-slate-500">Tout est dans le panier.</p>
            ) : (
              // Rayons en colonnes sur grand écran
              <div className="grid gap-x-6 lg:grid-cols-2 2xl:grid-cols-3">
                {AISLES.map((aisle) => {
                  const ofAisle = toBuy.filter((i) => i.food.aisle === aisle);
                  if (ofAisle.length === 0) return null;
                  return (
                    <div key={aisle} className="pt-2 min-w-0">
                      <h3 className="text-xs font-semibold text-emerald-400">{AISLE_LABELS[aisle]}</h3>
                      <ItemList items={ofAisle} onToggle={toggle} onRemove={remove} />
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          {inCart.length > 0 && (
            <section className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-2">
              <div className="flex justify-between items-center gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Dans le panier ({inCart.length})</h2>
                <button onClick={() => clear(true)} className="text-xs text-slate-400 hover:text-rose-400">
                  Retirer les articles cochés
                </button>
              </div>
              <ItemList items={inCart} onToggle={toggle} onRemove={remove} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function ItemList({ items, onToggle, onRemove }: { items: ShoppingItem[]; onToggle: (i: ShoppingItem) => void; onRemove: (i: ShoppingItem) => void }) {
  return (
    <ul className="divide-y divide-slate-800">
      {items.map((item) => (
        <li key={item.id} className="flex items-center gap-3 py-2">
          <button
            onClick={() => onToggle(item)}
            role="checkbox"
            aria-checked={item.checked}
            aria-label={`${item.food.name} : ${item.checked ? 'dans le panier' : 'à acheter'}`}
            className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${item.checked ? 'bg-emerald-500 border-emerald-500 text-slate-950' : 'border-slate-600 hover:border-emerald-500'}`}
          >
            {item.checked && <Check className="w-3.5 h-3.5" />}
          </button>
          <span className={`flex-1 min-w-0 text-sm ${item.checked ? 'line-through text-slate-500' : 'text-slate-200'}`}>
            {item.food.name}
            {item.food.brand && <span className="text-xs text-slate-500"> · {item.food.brand}</span>}
          </span>
          <span className={`text-sm shrink-0 ${item.checked ? 'text-slate-600' : 'text-slate-300'}`}>{formatGrams(item.grams)}</span>
          <button onClick={() => onRemove(item)} className="p-1 text-slate-500 hover:text-rose-400" aria-label={`Retirer ${item.food.name}`}>
            <X className="w-4 h-4" />
          </button>
        </li>
      ))}
    </ul>
  );
}

// Vue « Trier par repas » : un bloc par repas d'origine (planning, recette), quantités ajustables
function MealView({
  items,
  onToggle,
  onAdjust,
}: {
  items: ShoppingItem[];
  onToggle: (i: ShoppingItem) => void;
  onAdjust: (i: ShoppingItem, key: string, grams: number) => void;
}) {
  const groups = groupByMeal(items);
  const btn = 'w-10 h-10 rounded-lg border border-slate-700 bg-slate-800 text-emerald-400 flex items-center justify-center hover:bg-slate-700';
  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">Les quantités modifiées ici ne changent que la liste de courses, pas votre planning.</p>
      {/* Repas en colonnes sur grand écran */}
      <div className="grid gap-4 items-start lg:grid-cols-2 2xl:grid-cols-3">
        {groups.map((g) => (
          <section key={g.key} className="bg-slate-900 p-4 rounded-xl border border-slate-800 space-y-1">
            <h2 className="text-sm font-semibold text-emerald-400 first-letter:uppercase">{g.label}</h2>
            <ul className="divide-y divide-slate-800">
              {g.lines.map(({ item, grams }) => (
                <li key={item.id} className="flex items-center gap-3 py-2">
                  <button
                    onClick={() => onToggle(item)}
                    role="checkbox"
                    aria-checked={item.checked}
                    aria-label={`${item.food.name} : ${item.checked ? 'dans le panier' : 'à acheter'}`}
                    className={`w-6 h-6 rounded border flex items-center justify-center shrink-0 ${item.checked ? 'bg-emerald-500 border-emerald-500 text-slate-950' : 'border-slate-600 hover:border-emerald-500'}`}
                  >
                    {item.checked && <Check className="w-4 h-4" />}
                  </button>
                  <span className={`flex-1 min-w-0 text-sm ${item.checked ? 'line-through text-slate-500' : 'text-slate-200'}`}>{item.food.name}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button className={btn} onClick={() => onAdjust(item, g.key, grams - stepOf(grams - 1))} aria-label={`Moins de ${item.food.name}`}>
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-16 text-center text-sm text-slate-100 tabular-nums">{formatGrams(grams)}</span>
                    <button className={btn} onClick={() => onAdjust(item, g.key, grams + stepOf(grams))} aria-label={`Plus de ${item.food.name}`}>
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
