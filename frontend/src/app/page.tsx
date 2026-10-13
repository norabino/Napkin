'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Search, Utensils, Loader2, Plus, RotateCcw, Trash2, X, Calculator, PieChart, Lightbulb, ChefHat } from 'lucide-react';

interface Food {
  id: string;
  name: string;
  brand?: string;
  calories: number;
  proteins: number;
  carbs: number;
  fats: number;
  source: string;
}

interface LoggedItem {
  id: string;
  foodId: string;
  name: string;
  grams: number;
  calories: number;
  proteins: number;
  carbs: number;
  fats: number;
}

export default function Dashboard() {
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState<Food[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loggedItems, setLoggedItems] = useState<LoggedItem[]>([]);
  
  // États de la modal
  const [selectedFood, setSelectedFood] = useState<Food | null>(null);
  const [inputGrams, setInputGrams] = useState<string>('100');
  const [calculatedGrams, setCalculatedGrams] = useState<number | null>(100);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const targets = { calories: 2400, proteins: 160, carbs: 280, fats: 70 };

  const current = loggedItems.reduce(
    (acc, item) => ({
      calories: Math.round(acc.calories + item.calories),
      proteins: Number((acc.proteins + item.proteins).toFixed(1)),
      carbs: Number((acc.carbs + item.carbs).toFixed(1)),
      fats: Number((acc.fats + item.fats).toFixed(1)),
    }),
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
        const res = await fetch(`/api/foods/search?q=${encodeURIComponent(searchQuery)}`);
        if (!res.ok) throw new Error(`Erreur HTTP ${res.status}`);
        const data = await res.json();
        setResults(data);
      } catch (err) {
        console.error('Erreur lors de la recherche:', err);
      } finally {
        setIsLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleOpenModal = (food: Food) => {
    setSelectedFood(food);
    setInputGrams('100');
    setCalculatedGrams(100);
    setErrorMessage(null);
  };

  const handleCalculate = () => {
    const parsed = parseFloat(inputGrams);
    if (isNaN(parsed) || parsed <= 0) {
      setErrorMessage('Saisis une quantité valide supérieure à 0 g.');
      setCalculatedGrams(null);
      return false;
    }
    setErrorMessage(null);
    setCalculatedGrams(parsed);
    return true;
  };

  const handleAddFood = () => {
    const parsed = parseFloat(inputGrams);
    if (isNaN(parsed) || parsed <= 0) {
      setErrorMessage('Saisis une quantité valide supérieure à 0 g.');
      setCalculatedGrams(null);
      return;
    }

    if (!selectedFood) return;

    const ratio = parsed / 100;
    const newItem: LoggedItem = {
      id: Date.now().toString(),
      foodId: selectedFood.id,
      name: selectedFood.name,
      grams: parsed,
      calories: Math.round(selectedFood.calories * ratio),
      proteins: Number((selectedFood.proteins * ratio).toFixed(1)),
      carbs: Number((selectedFood.carbs * ratio).toFixed(1)),
      fats: Number((selectedFood.fats * ratio).toFixed(1)),
    };

    setLoggedItems((prev) => [newItem, ...prev]);
    setSelectedFood(null);
  };

  const handleRemoveItem = (id: string) => {
    setLoggedItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleReset = () => {
    setLoggedItems([]);
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex justify-between items-center">
        <h1 className="text-xl font-bold text-slate-100">Synthèse du jour</h1>
        <div className="flex gap-2">
          <Link
            href="/login"
            className="text-xs font-medium bg-slate-800 text-slate-300 hover:bg-slate-700 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5"
          >
            Se Connecter (Diét)
          </Link>
          <Link
            href="/register"
            className="text-xs font-medium bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 border border-blue-500/20 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5"
          >
            Tester Inscription
          </Link>
          <Link
            href="/recipes/create"
            className="text-xs font-medium bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/20 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5"
          >
            <ChefHat className="w-3.5 h-3.5" /> Créer Recette
          </Link>
          <button
            onClick={handleReset}
            className="text-xs font-medium bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 border border-rose-500/20 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Réinitialiser (Debug)
          </button>
        </div>
      </div>

      {/* Rappel de la diététicienne (Exemple Mocké) */}
      <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-4 rounded-xl flex items-start gap-3">
        <Lightbulb className="w-5 h-5 flex-shrink-0 mt-0.5" />
        <div>
          <h3 className="font-semibold text-sm">Conseil de votre diététicienne</h3>
          <p className="text-sm text-slate-300 mt-1">
            "N'oublie pas de bien mâcher tes aliments aujourd'hui et de boire au moins 1.5L d'eau ! Bon courage 💪"
          </p>
        </div>
      </div>

      {/* Cards de Macros */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <MacroCard label="Calories" current={current.calories} target={targets.calories} unit="kcal" color="bg-emerald-500" />
        <MacroCard label="Protéines" current={current.proteins} target={targets.proteins} unit="g" color="bg-blue-500" />
        <MacroCard label="Glucides" current={current.carbs} target={targets.carbs} unit="g" color="bg-amber-500" />
        <MacroCard label="Lipides" current={current.fats} target={targets.fats} unit="g" color="bg-rose-500" />
      </section>

      {/* Section Camembert SVG */}
      <MacroPieSection current={current} targetCalories={targets.calories} />

      {/* Barre de Recherche */}
      <section className="bg-slate-900 p-4 rounded-xl border border-slate-800 space-y-4">
        <h2 className="text-lg font-semibold flex items-center gap-2 text-slate-100">
          <Utensils className="w-5 h-5 text-emerald-400" /> Ajouter un aliment
        </h2>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            placeholder="Chercher un aliment (ex: Poulet, Riz, Dessert)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-10 pr-10 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
          />
          {isLoading && (
            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-emerald-400 animate-spin" />
          )}
        </div>

        {results.length > 0 && (
          <div className="divide-y divide-slate-800 border-t border-slate-800 pt-2 max-h-80 overflow-y-auto">
            {results.map((food) => (
              <div
                key={food.id}
                onClick={() => handleOpenModal(food)}
                className="py-3 px-2 flex justify-between items-center hover:bg-slate-800/50 rounded-lg transition-colors cursor-pointer group"
              >
                <div>
                  <div className="font-medium text-sm text-slate-100 group-hover:text-emerald-400 transition-colors">
                    {food.name}
                  </div>
                  <div className="text-xs text-slate-400">
                    {food.calories} kcal | P: {food.proteins}g • G: {food.carbs}g • L: {food.fats}g (pour 100g)
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                    {food.source}
                  </span>
                  <button className="p-1 rounded bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 border border-emerald-500/20">
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modal de sélection */}
      {selectedFood && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 max-w-md w-full space-y-5">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-semibold text-lg text-slate-100">{selectedFood.name}</h3>
                <p className="text-xs text-slate-400">Valeurs de référence (100g) : {selectedFood.calories} kcal</p>
              </div>
              <button onClick={() => setSelectedFood(null)} className="text-slate-400 hover:text-slate-200">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="text-xs text-slate-400 font-medium block">Quantité (en grammes)</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Ex: 200"
                  value={inputGrams}
                  onChange={(e) => {
                    setInputGrams(e.target.value);
                    setErrorMessage(null);
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-emerald-500 text-sm"
                />
                <button
                  type="button"
                  onClick={handleCalculate}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs font-semibold rounded-lg border border-slate-700 flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Calculator className="w-4 h-4" />
                  Calculer
                </button>
              </div>

              {errorMessage && (
                <p className="text-xs text-rose-400 font-medium pt-1">{errorMessage}</p>
              )}
            </div>

            <div className="bg-slate-950 p-4 rounded-lg border border-slate-800/80 text-xs text-slate-300 grid grid-cols-4 gap-2 text-center">
              <div>
                <span className="text-slate-500 block mb-1">Calories</span>
                <span className="font-bold text-sm text-slate-100">
                  {calculatedGrams !== null ? `${Math.round((selectedFood.calories * calculatedGrams) / 100)} kcal` : '--'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block mb-1">Protéines</span>
                <span className="font-bold text-sm text-slate-100">
                  {calculatedGrams !== null ? `${((selectedFood.proteins * calculatedGrams) / 100).toFixed(1)}g` : '--'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block mb-1">Glucides</span>
                <span className="font-bold text-sm text-slate-100">
                  {calculatedGrams !== null ? `${((selectedFood.carbs * calculatedGrams) / 100).toFixed(1)}g` : '--'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block mb-1">Lipides</span>
                <span className="font-bold text-sm text-slate-100">
                  {calculatedGrams !== null ? `${((selectedFood.fats * calculatedGrams) / 100).toFixed(1)}g` : '--'}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setSelectedFood(null)}
                className="px-4 py-2 text-xs font-medium bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700"
              >
                Annuler
              </button>
              <button
                onClick={handleAddFood}
                disabled={calculatedGrams === null}
                className="px-4 py-2 text-xs font-bold bg-emerald-500 text-slate-950 rounded-lg hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                Ajouter au journal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Journal */}
      <section className="bg-slate-900 p-4 rounded-xl border border-slate-800 space-y-4">
        <h2 className="text-lg font-semibold text-slate-100">Aliments consommés aujourd'hui</h2>

        {loggedItems.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">Aucun aliment enregistré pour le moment.</p>
        ) : (
          <div className="divide-y divide-slate-800">
            {loggedItems.map((item) => (
              <div key={item.id} className="py-3 flex justify-between items-center">
                <div>
                  <div className="font-medium text-sm text-slate-200">
                    {item.name} <span className="text-xs text-emerald-400">({item.grams}g)</span>
                  </div>
                  <div className="text-xs text-slate-400">
                    {item.calories} kcal | P: {item.proteins}g • G: {item.carbs}g • L: {item.fats}g
                  </div>
                </div>
                <button
                  onClick={() => handleRemoveItem(item.id)}
                  className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function MacroPieSection({
  current,
  targetCalories,
}: {
  current: { calories: number; proteins: number; carbs: number; fats: number };
  targetCalories: number;
}) {
  const p = current?.proteins || 0;
  const c = current?.carbs || 0;
  const f = current?.fats || 0;

  const pKcal = p * 4;
  const cKcal = c * 4;
  const fKcal = f * 9;
  const consumedKcal = pKcal + cKcal + fKcal;
  const target = targetCalories > 0 ? targetCalories : 2400;

  let pRatio = pKcal / target;
  let cRatio = cKcal / target;
  let fRatio = fKcal / target;

  const totalRatio = pRatio + cRatio + fRatio;
  if (totalRatio > 1) {
    pRatio = pRatio / totalRatio;
    cRatio = cRatio / totalRatio;
    fRatio = fRatio / totalRatio;
  }

  const pPct = Math.round(pRatio * 100);
  const cPct = Math.round(cRatio * 100);
  const fPct = Math.round(fRatio * 100);
  const remainingPct = Math.max(0, 100 - (pPct + cPct + fPct));

  const getSlicePath = (startAngle: number, endAngle: number) => {
    if (endAngle - startAngle >= 360) {
      return 'M 100 0 A 100 100 0 1 1 99.99 0 Z';
    }
    const rad1 = ((startAngle - 90) * Math.PI) / 180;
    const rad2 = ((endAngle - 90) * Math.PI) / 180;

    const x1 = 100 + 100 * Math.cos(rad1);
    const y1 = 100 + 100 * Math.sin(rad1);
    const x2 = 100 + 100 * Math.cos(rad2);
    const y2 = 100 + 100 * Math.sin(rad2);

    const largeArc = endAngle - startAngle > 180 ? 1 : 0;

    return `M 100 100 L ${x1.toFixed(2)} ${y1.toFixed(2)} A 100 100 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
  };

  const a1 = pRatio * 360;
  const a2 = a1 + cRatio * 360;
  const a3 = a2 + fRatio * 360;

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
      <h2 className="text-lg font-semibold flex items-center gap-2 text-slate-100">
        <PieChart className="w-5 h-5 text-emerald-400" /> Répartition calorique de la journée
      </h2>

      <div className="flex flex-col sm:flex-row items-center justify-around gap-6 pt-2">
        <div className="relative w-48 h-48 flex-shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 200 200" className="w-full h-full rounded-full overflow-hidden">
            <circle cx="100" cy="100" r="100" fill="#1e293b" />
            {pRatio > 0 && <path d={getSlicePath(0, a1)} fill="#3b82f6" />}
            {cRatio > 0 && <path d={getSlicePath(a1, a2)} fill="#f59e0b" />}
            {fRatio > 0 && <path d={getSlicePath(a2, a3)} fill="#f43f5e" />}
          </svg>

          {consumedKcal === 0 && (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-500 font-medium text-center px-4">
              Journée vide (0%)
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4 w-full max-w-sm text-sm">
          <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-3 h-3 rounded-full bg-blue-500 inline-block" />
              <span className="text-xs text-slate-400 font-medium">Protéines</span>
            </div>
            <span className="text-base font-bold text-slate-100">{pPct}%</span>
            <span className="text-xs text-slate-500 block">{Math.round(pKcal)} kcal</span>
          </div>

          <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" />
              <span className="text-xs text-slate-400 font-medium">Glucides</span>
            </div>
            <span className="text-base font-bold text-slate-100">{cPct}%</span>
            <span className="text-xs text-slate-500 block">{Math.round(cKcal)} kcal</span>
          </div>

          <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-3 h-3 rounded-full bg-rose-500 inline-block" />
              <span className="text-xs text-slate-400 font-medium">Lipides</span>
            </div>
            <span className="text-base font-bold text-slate-100">{fPct}%</span>
            <span className="text-xs text-slate-500 block">{Math.round(fKcal)} kcal</span>
          </div>

          <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800/80">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-3 h-3 rounded-full bg-slate-800 inline-block border border-slate-600" />
              <span className="text-xs text-slate-400 font-medium">Restant</span>
            </div>
            <span className="text-base font-bold text-slate-100">{remainingPct}%</span>
            <span className="text-xs text-slate-500 block">{Math.max(0, target - Math.round(consumedKcal))} kcal</span>
          </div>
        </div>
      </div>
    </section>
  );
}

interface MacroCardProps {
  label: string;
  current: number;
  target: number;
  unit: string;
  color: string;
}

function MacroCard({ label, current, target, unit, color }: MacroCardProps) {
  const percentage = Math.min(Math.round((current / target) * 100), 100);

  return (
    <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl space-y-3">
      <div className="flex justify-between items-baseline">
        <span className="text-xs text-slate-400 font-medium">{label}</span>
        <span className="text-xs text-slate-500">{percentage}%</span>
      </div>
      <div className="text-xl font-bold text-slate-100">
        {current} <span className="text-xs font-normal text-slate-400">/ {target} {unit}</span>
      </div>
      <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden">
        <div className={`h-full ${color} transition-all duration-300`} style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
}