'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { CalendarDays, Check, ChefHat, Loader2, ShoppingCart, Trash2, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import Empty from '@/components/Empty';
import { AISLES, AISLE_LABELS, formatGrams, type ShoppingItem } from '@/lib/types';

// Onglet Liste de courses (patient) : alimentée par les recettes (« Ajouter à ma liste de courses »),
// une ligne par aliment, rangée par rayon (Protéines, Légumes, Fruits, Épicerie, Crémerie, Autres) ; cocher, retirer, vider.
export default function ShoppingPage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [items, setItems] = useState<ShoppingItem[] | null>(null);
  const [armed, setArmed] = useState(false);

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
    <div className="max-w-3xl mx-auto px-4 pb-10 space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <ShoppingCart className="w-6 h-6 text-emerald-400" /> Liste de courses
        </h1>
        {items.length > 0 && (
          <button onClick={() => clear(false)} className="text-xs text-rose-400 hover:bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
            <Trash2 className="w-3.5 h-3.5" /> {armed ? 'Confirmer ?' : 'Vider la liste'}
          </button>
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
      ) : (
        <>
          <section className="bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">À acheter ({toBuy.length})</h2>
            {toBuy.length === 0 ? (
              <p className="text-sm text-slate-500">Tout est dans le panier.</p>
            ) : (
              AISLES.map((aisle) => {
                const ofAisle = toBuy.filter((i) => i.food.aisle === aisle);
                if (ofAisle.length === 0) return null;
                return (
                  <div key={aisle} className="pt-2">
                    <h3 className="text-xs font-semibold text-emerald-400">{AISLE_LABELS[aisle]}</h3>
                    <ItemList items={ofAisle} onToggle={toggle} onRemove={remove} />
                  </div>
                );
              })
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
        </>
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
