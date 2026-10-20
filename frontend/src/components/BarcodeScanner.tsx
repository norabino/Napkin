'use client';

import { useEffect, useRef, useState } from 'react';
import { CameraOff, Keyboard, Loader2, PackageSearch, PencilLine, RotateCcw, Search, WifiOff } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { ScanError, isBarcode, startBarcodeScan, type ScanErrorCode } from '@/lib/barcode';
import type { Food } from '@/lib/types';
import Empty from './Empty';

type Status =
  | { kind: 'starting' | 'scanning' }
  | { kind: 'looking'; code: string }
  | { kind: 'notfound' | 'create' | 'offline'; code: string }
  | { kind: 'error'; code: ScanErrorCode };

const secondary = 'text-sm text-slate-300 border border-slate-700 hover:bg-slate-800 rounded-lg px-3 py-1.5 flex items-center gap-1.5';

const ERRORS: Record<ScanErrorCode, string> = {
  insecure: 'La caméra n’est accessible qu’en HTTPS (ou sur localhost). Saisissez le code à la main.',
  unsupported: 'Ce navigateur ne donne pas accès à la caméra. Saisissez le code à la main.',
  denied: 'L’accès à la caméra a été refusé. Autorisez-le dans les réglages du navigateur, ou saisissez le code à la main.',
  'no-camera': 'Aucune caméra trouvée sur cet appareil. Saisissez le code à la main.',
  unknown: 'Impossible de démarrer la caméra. Saisissez le code à la main.',
};

// Scan d'un code-barres (caméra arrière) → aliment trouvé en base ou sur Open Food Facts (`?barcode=`).
// Saisie manuelle du code en secours (ordinateur sans caméra, accès refusé…).
export default function BarcodeScanner({ onFound, onCancel }: { onFound: (food: Food) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<Status>({ kind: 'starting' });
  const [attempt, setAttempt] = useState(0);
  const [manual, setManual] = useState('');
  const stopCamera = useRef<(() => void) | null>(null);
  const lookedUp = useRef(false); // code déjà traité : la caméra ne doit plus tourner

  const lookUp = async (raw: string) => {
    const code = raw.replace(/\s/g, '');
    lookedUp.current = true;
    stopCamera.current?.();
    stopCamera.current = null;
    setStatus({ kind: 'looking', code });
    try {
      const [food] = await apiFetch<Food[]>(`/api/foods/search?barcode=${encodeURIComponent(code)}`);
      if (food) onFound(food);
      else setStatus({ kind: 'notfound', code });
    } catch {
      // Panne réseau / serveur : ce n'est pas un produit introuvable, pas de création à la main
      setStatus({ kind: 'offline', code });
    }
  };

  // Caméra allumée tant que le composant est affiché (et relancée à chaque nouvel essai)
  useEffect(() => {
    let cancelled = false;
    lookedUp.current = false;
    setStatus({ kind: 'starting' });
    startBarcodeScan(video.current!, (code) => {
      navigator.vibrate?.(60);
      lookUp(code);
    })
      .then((fn) => {
        if (cancelled || lookedUp.current) return fn();
        stopCamera.current = fn;
        setStatus((s) => (s.kind === 'starting' ? { kind: 'scanning' } : s));
      })
      .catch((err) => !cancelled && setStatus({ kind: 'error', code: err instanceof ScanError ? err.code : 'unknown' }));
    return () => {
      cancelled = true;
      stopCamera.current?.();
      stopCamera.current = null;
    };
  }, [attempt]);

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (isBarcode(manual)) lookUp(manual);
  };

  const cameraVisible = status.kind === 'starting' || status.kind === 'scanning';

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto p-3 gap-3">
      <div className={cameraVisible ? 'relative aspect-[4/3] rounded-xl overflow-hidden bg-slate-950 border border-slate-800' : 'hidden'}>
        <video ref={video} muted playsInline className="absolute inset-0 w-full h-full object-cover" />
        {/* Cadre de visée */}
        <div className="absolute inset-x-[12%] top-1/2 -translate-y-1/2 h-[38%] pointer-events-none" aria-hidden="true">
          {['top-0 left-0 border-t-2 border-l-2 rounded-tl-lg', 'top-0 right-0 border-t-2 border-r-2 rounded-tr-lg', 'bottom-0 left-0 border-b-2 border-l-2 rounded-bl-lg', 'bottom-0 right-0 border-b-2 border-r-2 rounded-br-lg'].map(
            (corner) => (
              <span key={corner} className={`absolute w-6 h-6 border-emerald-400 ${corner}`} />
            )
          )}
          <span className="absolute inset-x-2 top-1/2 h-0.5 bg-rose-500/80 shadow-[0_0_8px] shadow-rose-500 motion-safe:animate-pulse" />
        </div>
        {status.kind === 'starting' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
          </div>
        )}
      </div>

      {cameraVisible && <p className="text-xs text-slate-400 text-center">Placez le code-barres du produit dans le cadre.</p>}

      {status.kind === 'looking' && (
        <div className="flex flex-col items-center gap-2 py-8 text-sm text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
          Recherche du produit {status.code}…
        </div>
      )}

      {status.kind === 'notfound' && (
        <Empty
          icon={PackageSearch}
          title="Produit introuvable"
          compact
          action={
            <>
              <button
                onClick={() => setStatus({ kind: 'create', code: status.code })}
                className="text-sm font-medium bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg px-3 py-1.5 flex items-center gap-1.5"
              >
                <PencilLine className="w-4 h-4" /> Créer le produit
              </button>
              <button onClick={() => setAttempt((n) => n + 1)} className={secondary}>
                <RotateCcw className="w-4 h-4" /> Scanner un autre
              </button>
              <button onClick={onCancel} className={secondary}>
                <Search className="w-4 h-4" /> Chercher par nom
              </button>
            </>
          }
        >
          Le code {status.code} n’est ni dans la base ni sur Open Food Facts. Vous pouvez le créer à partir de l’étiquette nutritionnelle de l’emballage.
        </Empty>
      )}

      {status.kind === 'offline' && (
        <Empty
          icon={WifiOff}
          title="Recherche impossible"
          compact
          action={
            <button onClick={() => lookUp(status.code)} className={secondary}>
              <RotateCcw className="w-4 h-4" /> Réessayer
            </button>
          }
        >
          Le serveur ou Open Food Facts ne répond pas pour le code {status.code}.
        </Empty>
      )}

      {status.kind === 'create' && <CustomFoodForm barcode={status.code} onCreated={onFound} onCancel={() => setStatus({ kind: 'notfound', code: status.code })} />}

      {status.kind === 'error' && (
        <Empty icon={CameraOff} title="Caméra indisponible" compact>
          {ERRORS[status.code]}
        </Empty>
      )}

      {status.kind !== 'looking' && status.kind !== 'create' && (
        <form onSubmit={submitManual} className="flex gap-2 mt-auto">
          <div className="relative flex-1">
            <Keyboard className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              inputMode="numeric"
              autoComplete="off"
              aria-label="Code-barres"
              placeholder="Code-barres (ex : 3017620422003)"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-2 text-sm text-slate-100 tabular-nums focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button disabled={!isBarcode(manual)} className="text-sm font-medium bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 rounded-lg px-3 disabled:opacity-50">
            Chercher
          </button>
        </form>
      )}
    </div>
  );
}

// Champs de l'étiquette nutritionnelle européenne, dans son ordre (valeurs pour 100 g)
const LABEL_FIELDS = [
  { key: 'calories', label: 'Énergie', unit: 'kcal', required: true },
  { key: 'fats', label: 'Matières grasses', unit: 'g', required: true },
  { key: 'saturatedFat', label: 'dont acides gras saturés', unit: 'g', sub: true },
  { key: 'carbs', label: 'Glucides', unit: 'g', required: true },
  { key: 'sugars', label: 'dont sucres', unit: 'g', sub: true },
  { key: 'fiber', label: 'Fibres alimentaires', unit: 'g' },
  { key: 'proteins', label: 'Protéines', unit: 'g', required: true },
  { key: 'salt', label: 'Sel', unit: 'g' },
] as const;
type LabelKey = (typeof LABEL_FIELDS)[number]['key'];

const inputClass = 'w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500';

// Produit introuvable : saisie depuis l'emballage (POST /api/foods), mémorisé avec son code-barres
export function CustomFoodForm({ barcode, onCreated, onCancel }: { barcode: string; onCreated: (food: Food) => void; onCancel: () => void }) {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [values, setValues] = useState<Record<LabelKey, string>>({ calories: '', fats: '', saturatedFat: '', carbs: '', sugars: '', fiber: '', proteins: '', salt: '' });
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const numbers = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim() === '' ? null : Number(v.replace(',', '.'))]));
      onCreated(await apiFetch<Food>('/api/foods', { method: 'POST', body: { barcode, name, brand, ...numbers } }));
    } catch (err: any) {
      setError({ message: err.message, field: err.data?.field });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h3 className="font-semibold text-slate-100">Nouveau produit</h3>
        <p className="text-xs text-slate-400">Code-barres {barcode} · recopiez l’étiquette nutritionnelle de l’emballage (pour 100 g).</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block text-xs text-slate-400 space-y-1">
          <span>Nom du produit *</span>
          <input required autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="ex : Barre céréales chocolat" className={inputClass} />
        </label>
        <label className="block text-xs text-slate-400 space-y-1">
          <span>Marque</span>
          <input maxLength={80} value={brand} onChange={(e) => setBrand(e.target.value)} className={inputClass} />
        </label>
      </div>

      <fieldset className="rounded-lg border border-slate-800 divide-y divide-slate-800">
        <legend className="sr-only">Valeurs nutritionnelles pour 100 g</legend>
        {LABEL_FIELDS.map((f) => (
          <label key={f.key} className={`flex items-center justify-between gap-3 px-3 py-1.5 text-sm ${'sub' in f ? 'pl-7 text-slate-400' : 'text-slate-200'}`}>
            <span>
              {f.label}
              {'required' in f && <span className="text-emerald-400"> *</span>}
            </span>
            <span className="flex items-center gap-1.5">
              <input
                inputMode="decimal"
                required={'required' in f}
                aria-invalid={error?.field === f.key}
                value={values[f.key]}
                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                className={`w-20 bg-slate-950 border rounded-lg px-2 py-1 text-right tabular-nums text-slate-100 focus:outline-none focus:border-emerald-500 ${
                  error?.field === f.key ? 'border-rose-500' : 'border-slate-800'
                }`}
              />
              <span className="w-8 text-xs text-slate-500">{f.unit}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {error && <p className="text-xs text-rose-400">{error.message}</p>}
      <div className="flex gap-2">
        <button disabled={saving} className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg py-2 text-sm flex items-center justify-center gap-1.5 disabled:opacity-50">
          {saving && <Loader2 className="w-4 h-4 animate-spin" />} Enregistrer le produit
        </button>
        <button type="button" onClick={onCancel} className="text-sm text-slate-400 px-3">
          Annuler
        </button>
      </div>
    </form>
  );
}
