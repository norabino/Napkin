'use client';

import { useEffect, useRef, useState } from 'react';
import { CameraOff, Keyboard, Loader2, PackageSearch, RotateCcw, Search } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { ScanError, isBarcode, startBarcodeScan, type ScanErrorCode } from '@/lib/barcode';
import type { Food } from '@/lib/types';
import Empty from './Empty';

type Status = { kind: 'starting' | 'scanning' } | { kind: 'looking'; code: string } | { kind: 'notfound'; code: string } | { kind: 'error'; code: ScanErrorCode };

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
      setStatus({ kind: 'notfound', code });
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
                onClick={() => setAttempt((n) => n + 1)}
                className="text-sm font-medium bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg px-3 py-1.5 flex items-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" /> Scanner un autre produit
              </button>
              <button onClick={onCancel} className="text-sm text-slate-300 border border-slate-700 hover:bg-slate-800 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                <Search className="w-4 h-4" /> Chercher par nom
              </button>
            </>
          }
        >
          Le code {status.code} n’est ni dans la base ni sur Open Food Facts.
        </Empty>
      )}

      {status.kind === 'error' && (
        <Empty icon={CameraOff} title="Caméra indisponible" compact>
          {ERRORS[status.code]}
        </Empty>
      )}

      {status.kind !== 'looking' && (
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
