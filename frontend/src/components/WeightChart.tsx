'use client';

import { useEffect, useRef, useState } from 'react';
import type { WeightEntry } from '@/lib/types';

const HEIGHT = 200;
const PAD = { top: 16, right: 16, bottom: 28, left: 40 };

// Mesures affichables : poids (kg) ou mensurations (cm), choisies au-dessus du graphique (WeightPanel)
export type Metric = 'weight' | 'waist' | 'hips';
export const METRICS: { key: Metric; label: string; unit: string; noun: string }[] = [
  { key: 'weight', label: 'Poids', unit: 'kg', noun: 'pesées' },
  { key: 'waist', label: 'Tour de taille', unit: 'cm', noun: 'mesures du tour de taille' },
  { key: 'hips', label: 'Tour de hanches', unit: 'cm', noun: 'mesures du tour de hanches' },
];

// Courbe d'une mesure : axe des dates proportionnel au temps, réticule + infobulle au survol.
// Mesures du cabinet en vert (ligne pleine ; le poids du cabinet sert au MB / AET), mesures maison en lilas (pointillés).
// Seules les pesées où la mesure a été prise comptent. La liste sous le graphique sert de vue tableau.
export default function WeightChart({ weights: all, metric = 'weight' }: { weights: WeightEntry[]; metric?: Metric }) {
  const info = METRICS.find((m) => m.key === metric)!;
  const weights = all.filter((w) => w[metric] !== null);
  const valueOf = (w: WeightEntry) => w[metric] as number;
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (weights.length < 2) {
    // Même conteneur que le graphique : la mesure de largeur reste branchée quand on change de courbe
    return (
      <div ref={ref} className="relative w-full">
        <p className="text-sm text-slate-500 py-6">La courbe s&apos;affichera à partir de deux {info.noun}.</p>
      </div>
    );
  }

  const times = weights.map((w) => new Date(w.date).getTime());
  const values = weights.map(valueOf);
  const tMin = Math.min(...times);
  const tMax = Math.max(...times);
  // Échelle Y arrondie à l'unité (kg ou cm), avec une unité de marge
  const yMin = Math.floor(Math.min(...values)) - 1;
  const yMax = Math.ceil(Math.max(...values)) + 1;

  const innerW = Math.max(width - PAD.left - PAD.right, 10);
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const x = (t: number) => PAD.left + (tMax === tMin ? innerW / 2 : ((t - tMin) / (tMax - tMin)) * innerW);
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * innerH;

  const step = Math.max(1, Math.ceil((yMax - yMin) / 4));
  const yTicks: number[] = [];
  for (let v = yMin; v <= yMax; v += step) yTicks.push(v);

  const points = weights.map((w, i) => ({ x: x(times[i]!), y: y(valueOf(w)), w }));
  const line = (pts: typeof points) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const cabinet = points.filter((p) => p.w.source !== 'HOME');
  const home = points.filter((p) => p.w.source === 'HOME');
  const shortDate = (t: number) => new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - box.left + PAD.left;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(p.x - mx) < Math.abs(points[best]!.x - mx)) best = i;
    });
    setHover(best);
  };

  const active = hover !== null ? points[hover] : null;

  return (
    <div ref={ref} className="relative w-full">
      <svg width={width} height={HEIGHT} role="img" aria-label={`Évolution : ${info.label.toLowerCase()}`}>
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} className="stroke-slate-800" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(v)} dy="0.32em" textAnchor="end" className="fill-slate-500 text-[11px]">
              {v}
            </text>
          </g>
        ))}
        <text x={PAD.left} y={HEIGHT - 8} className="fill-slate-500 text-[11px]">
          {shortDate(tMin)}
        </text>
        <text x={width - PAD.right} y={HEIGHT - 8} textAnchor="end" className="fill-slate-500 text-[11px]">
          {shortDate(tMax)}
        </text>

        {cabinet.length > 1 && <path d={line(cabinet)} fill="none" className="stroke-emerald-400" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
        {home.length > 1 && <path d={line(home)} fill="none" className="stroke-sky-400" strokeWidth={1.5} strokeDasharray="4 4" strokeLinejoin="round" />}

        {active && (
          <line x1={active.x} x2={active.x} y1={PAD.top} y2={PAD.top + innerH} className="stroke-slate-600" strokeDasharray="3 3" />
        )}
        {points.map((p, i) => (
          <circle
            key={p.w.id}
            cx={p.x}
            cy={p.y}
            r={hover === i ? 5 : 4}
            className={`${p.w.source === 'HOME' ? 'fill-sky-400' : 'fill-emerald-400'} stroke-slate-900`}
            strokeWidth={2}
          />
        ))}

        {/* Zone de survol plus large que les marques */}
        <rect
          x={PAD.left}
          y={0}
          width={innerW}
          height={HEIGHT}
          fill="transparent"
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
        />
      </svg>

      {home.length > 0 && (
        <p className="flex gap-4 text-[11px] text-slate-400 mt-1" aria-hidden>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Cabinet
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> Maison
          </span>
        </p>
      )}

      {active && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs shadow-lg whitespace-nowrap"
          style={{ left: active.x, top: active.y - 10 }}
        >
          <p className="text-slate-100 font-semibold">
            {valueOf(active.w).toLocaleString('fr-FR')} {info.unit}
          </p>
          <p className="text-slate-400">
            {new Date(active.w.date).toLocaleDateString('fr-FR')} · {active.w.source === 'HOME' ? 'maison' : 'cabinet'}
          </p>
        </div>
      )}
    </div>
  );
}
