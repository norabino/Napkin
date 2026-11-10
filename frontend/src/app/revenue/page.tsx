'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { ChartColumn, ChartLine, ChartNoAxesCombined, Download, Loader2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useSocketEvent } from '@/lib/socket';
import { todayKey } from '@/lib/types';
import { MONTH_LONG, MONTH_SHORT, downloadAuthFile, formatEuros, type Revenue } from '@/lib/billing';

const inputClass =
  'bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none [color-scheme:dark]';

// Chiffre d'affaires (Clara) : micro-entreprise → recettes comptées à la date d'encaissement.
// Totaux par trimestre (déclaration URSSAF), courbe mensuelle ou cumulée, export du livre des recettes (CSV).
export default function RevenuePage() {
  const router = useRouter();
  const { session, ready } = useSession();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [data, setData] = useState<Revenue | null>(null);
  const [mode, setMode] = useState<'monthly' | 'cumulative'>('monthly');

  useEffect(() => {
    if (!ready) return;
    if (!session) router.replace('/login');
    else if (session.user.role !== 'DIETITIAN') router.replace('/journal');
  }, [ready, session, router]);

  const isDietitian = session?.user.role === 'DIETITIAN';
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!isDietitian) return;
    apiFetch<Revenue>(`/api/billing/revenue?year=${year}`)
      .then(setData)
      .catch((err) => toast.error(err.message));
  }, [isDietitian, year, reload]);
  // Paiement enregistré dans un autre onglet
  useSocketEvent('invoice_updated', () => setReload((n) => n + 1));

  if (!isDietitian || !data) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  const thisYear = new Date().getFullYear();
  const years = Array.from(new Set([...data.years, thisYear, year])).sort((a, b) => b - a);
  const currentQuarter = year === thisYear ? Math.floor(new Date().getMonth() / 3) + 1 : null;

  return (
    <div className="max-w-5xl mx-auto px-4 pb-10 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <ChartNoAxesCombined className="w-6 h-6 text-emerald-400" /> Chiffre d&apos;affaires
        </h1>
        <select aria-label="Année" value={year} onChange={(e) => setYear(Number(e.target.value))} className={inputClass}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>

      <section className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="col-span-2 md:col-span-1 bg-slate-900 p-4 rounded-xl border border-slate-800">
          <p className="text-xs text-slate-400">Encaissé en {year}</p>
          <p className="text-2xl font-bold text-slate-100 mt-1 tabular-nums">{formatEuros(data.totalCents)}</p>
          {data.pending.count > 0 && (
            <p className="text-xs text-amber-400 mt-0.5 tabular-nums">
              + {formatEuros(data.pending.totalCents)} en attente ({data.pending.count})
            </p>
          )}
        </div>
        {data.quarters.map((q) => (
          <div key={q.quarter} className={`bg-slate-900 p-4 rounded-xl border ${q.quarter === currentQuarter ? 'border-emerald-500/40' : 'border-slate-800'}`}>
            <p className="text-xs text-slate-400">
              {q.quarter === 1 ? '1er' : `${q.quarter}e`} trimestre
              {q.quarter === currentQuarter && <span className="text-emerald-400"> · en cours</span>}
            </p>
            <p className="text-xl font-bold text-slate-100 mt-1 tabular-nums">{formatEuros(q.totalCents)}</p>
            <p className="text-xs text-slate-500 mt-0.5">
              {MONTH_SHORT[(q.quarter - 1) * 3]} → {MONTH_SHORT[(q.quarter - 1) * 3 + 2]}
            </p>
          </div>
        ))}
      </section>

      <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-100">{mode === 'monthly' ? 'Encaissements par mois' : 'Encaissements cumulés'}</h2>
            <p className="text-xs text-slate-500 mt-0.5">À la date de paiement, comme pour la déclaration de la micro-entreprise.</p>
          </div>
          <div className="flex gap-1 bg-slate-950 border border-slate-800 rounded-lg p-1" role="group" aria-label="Type de courbe">
            {(
              [
                ['monthly', 'Mensuel', ChartColumn],
                ['cumulative', 'Cumul', ChartLine],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                aria-pressed={mode === key}
                onClick={() => setMode(key)}
                className={`text-sm rounded-md px-3 py-1 flex items-center gap-1.5 ${mode === key ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-100'}`}
              >
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}
          </div>
        </div>
        <RevenueChart data={data} mode={mode} />
        <MonthTable data={data} />
      </section>

      <LedgerExport year={year} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Graphique (SVG fait main, comme WeightChart) : barres mensuelles ou courbe cumulée, une seule série,
// infobulle au survol / au focus clavier. La table sous le graphique sert de vue accessible.
// ---------------------------------------------------------------------------
const HEIGHT = 240;
const PAD = { top: 16, right: 12, bottom: 28, left: 56 };

// Pas « rond » de l'axe : 1, 2, 2,5 ou 5 × 10^n euros
function niceStep(max: number, ticks = 4) {
  const raw = max / ticks;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 2.5, 5, 10].find((m) => m * pow >= raw) ?? 10) * pow;
}
const axisEuros = (cents: number) =>
  (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, notation: cents >= 1_000_000 ? 'compact' : 'standard' });

function RevenueChart({ data, mode }: { data: Revenue; mode: 'monthly' | 'cumulative' }) {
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

  // Mois à venir de l'année en cours : pas de point sur la courbe cumulée
  const now = new Date();
  const lastMonth = data.year < now.getFullYear() ? 12 : data.year > now.getFullYear() ? 0 : now.getMonth() + 1;
  let running = 0;
  const cumulative = data.months.map((m) => (running += m.totalCents));
  const values = mode === 'monthly' ? data.months.map((m) => m.totalCents) : cumulative;

  const max = Math.max(...values, 1);
  const step = niceStep(max <= 1 ? 10_000 : max);
  const yMax = Math.ceil(max / step) * step || step;
  const ticks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step);

  const innerW = Math.max(width - PAD.left - PAD.right, 10);
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const band = innerW / 12;
  const barW = Math.max(4, Math.min(40, band - 2 - band * 0.3));
  const xCenter = (i: number) => PAD.left + band * i + band / 2;
  const y = (v: number) => PAD.top + (1 - v / yMax) * innerH;

  const points = cumulative.slice(0, lastMonth).map((v, i) => `${xCenter(i)},${y(v)}`);
  const empty = data.totalCents === 0;
  const hovered = hover !== null ? data.months[hover]! : null;

  return (
    <div ref={ref} className="relative select-none">
      <svg width={width} height={HEIGHT} role="img" aria-label={`Encaissements ${mode === 'monthly' ? 'par mois' : 'cumulés'} en ${data.year}`} onMouseLeave={() => setHover(null)}>
        {/* Grille et axe Y, en retrait */}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className="stroke-slate-800" strokeWidth={1} />
            <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-slate-500 text-[11px] tabular-nums">
              {axisEuros(t)}
            </text>
          </g>
        ))}
        {data.months.map((m, i) => (
          <text key={m.month} x={xCenter(i)} y={HEIGHT - 8} textAnchor="middle" className={`text-[11px] ${hover === i ? 'fill-slate-200' : 'fill-slate-500'}`}>
            {MONTH_SHORT[i]!.replace('.', '')}
          </text>
        ))}

        {mode === 'monthly'
          ? data.months.map((m, i) => {
              if (!m.totalCents) return null;
              const top = y(m.totalCents);
              const h = Math.max(PAD.top + innerH - top, 2);
              const r = Math.min(4, barW / 2, h);
              const x0 = xCenter(i) - barW / 2;
              const base = PAD.top + innerH;
              // Barre arrondie en haut (4 px), à angle droit sur la ligne de base
              const d = `M${x0},${base} V${base - h + r} Q${x0},${base - h} ${x0 + r},${base - h} H${x0 + barW - r} Q${x0 + barW},${base - h} ${x0 + barW},${base - h + r} V${base} Z`;
              return <path key={m.month} d={d} className={hover === null || hover === i ? 'fill-emerald-500' : 'fill-emerald-500/50'} />;
            })
          : points.length > 0 && (
              <>
                <polygon points={`${xCenter(0)},${y(0)} ${points.join(' ')} ${xCenter(points.length - 1)},${y(0)}`} className="fill-emerald-500/10" />
                <polyline points={points.join(' ')} fill="none" className="stroke-emerald-500" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {hover !== null && hover < lastMonth && (
                  <>
                    <line x1={xCenter(hover)} x2={xCenter(hover)} y1={PAD.top} y2={PAD.top + innerH} className="stroke-slate-600" strokeDasharray="3 3" />
                    <circle cx={xCenter(hover)} cy={y(cumulative[hover]!)} r={5} className="fill-emerald-500 stroke-slate-900" strokeWidth={2} />
                  </>
                )}
              </>
            )}

        {/* Zones de survol, plus larges que les marques (une par mois) */}
        {data.months.map((m, i) => (
          <rect
            key={m.month}
            x={PAD.left + band * i}
            y={PAD.top}
            width={band}
            height={innerH}
            fill="transparent"
            tabIndex={0}
            aria-label={`${MONTH_LONG[i]} : ${formatEuros(m.totalCents)}, cumul ${formatEuros(cumulative[i]!)}`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            className="outline-none"
          />
        ))}
      </svg>

      {empty && <p className="absolute inset-0 flex items-center justify-center text-sm text-slate-500 pointer-events-none">Aucun encaissement en {data.year}.</p>}

      {hovered && hover !== null && !empty && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs shadow-lg whitespace-nowrap"
          style={{ left: Math.min(Math.max(xCenter(hover), 80), width - 80), top: 0 }}
        >
          <p className="text-slate-300 first-letter:uppercase">
            {MONTH_LONG[hover]} {data.year}
          </p>
          <p className="text-slate-100 font-semibold tabular-nums">
            {formatEuros(hovered.totalCents)} <span className="text-slate-400 font-normal">· {hovered.count} facture{hovered.count > 1 ? 's' : ''}</span>
          </p>
          <p className="text-slate-400 tabular-nums">Cumul : {formatEuros(cumulative[hover]!)}</p>
        </div>
      )}
    </div>
  );
}

// Vue tableau du graphique (repliée par défaut)
function MonthTable({ data }: { data: Revenue }) {
  let running = 0;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-slate-400 hover:text-slate-100 text-xs">Voir le détail par mois</summary>
      <table className="w-full mt-2 tabular-nums">
        <thead>
          <tr className="text-xs text-slate-500 text-right">
            <th className="text-left font-normal py-1">Mois</th>
            <th className="font-normal">Factures</th>
            <th className="font-normal">Encaissé</th>
            <th className="font-normal">Cumul</th>
          </tr>
        </thead>
        <tbody>
          {data.months.map((m, i) => {
            running += m.totalCents;
            return (
              <tr key={m.month} className="border-t border-slate-800 text-right text-slate-300">
                <td className="text-left py-1.5 first-letter:uppercase">{MONTH_LONG[i]}</td>
                <td>{m.count}</td>
                <td className="text-slate-100">{formatEuros(m.totalCents)}</td>
                <td>{formatEuros(running)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </details>
  );
}

// ---------------------------------------------------------------------------
// Export du livre des recettes (CSV) : un mois (déclaration URSSAF mensuelle), l'année ou une période libre
// ---------------------------------------------------------------------------
const pad2 = (n: number) => String(n).padStart(2, '0');

// Par défaut : le mois précédent (celui qu'on déclare), s'il appartient à l'année affichée
function defaultPeriod(year: number) {
  const now = new Date();
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return prev.getFullYear() === year ? String(prev.getMonth()) : 'year';
}

function LedgerExport({ year }: { year: number }) {
  const [period, setPeriod] = useState<string>(() => defaultPeriod(year)); // '0'…'11' (mois), 'year' ou 'custom'
  const [from, setFrom] = useState(`${year}-01-01`);
  const [to, setTo] = useState(todayKey());
  const [busy, setBusy] = useState(false);

  useEffect(() => setPeriod(defaultPeriod(year)), [year]);

  const now = new Date();
  const isFuture = (month: number) => year > now.getFullYear() || (year === now.getFullYear() && month > now.getMonth());

  const range = (): [string, string] => {
    if (period === 'year') return [`${year}-01-01`, `${year}-12-31`];
    if (period === 'custom') return [from, to];
    const m = Number(period);
    const end = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
    return [`${year}-${pad2(m + 1)}-01`, `${year}-${pad2(m + 1)}-${end}`];
  };

  const exportCsv = async () => {
    const [f, t] = range();
    if (!f || !t || f > t) return toast.error('Période invalide.');
    setBusy(true);
    try {
      await downloadAuthFile(`/api/billing/ledger.csv?from=${f}&to=${t}`, `livre-des-recettes_${f}_${t}.csv`);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const chip = (active: boolean) =>
    `rounded-lg px-2.5 py-1.5 text-sm border disabled:opacity-40 disabled:cursor-not-allowed ${
      active ? 'bg-emerald-500 border-emerald-500 text-slate-950 font-semibold' : 'bg-slate-950 border-slate-700 text-slate-300 hover:border-emerald-500'
    }`;
  const label =
    period === 'year' ? `l'année ${year}` : period === 'custom' ? 'la période choisie' : `${MONTH_LONG[Number(period)]} ${year}`;

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
      <div>
        <h2 className="font-semibold text-slate-100">Livre des recettes</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Une ligne par encaissement : date, n° de facture, client, prestation, montant, mode de règlement (CSV, s&apos;ouvre dans Excel ou LibreOffice).
        </p>
      </div>
      <div className="space-y-2">
        <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5" role="group" aria-label={`Mois ${year}`}>
          {MONTH_SHORT.map((m, i) => (
            <button key={m} type="button" onClick={() => setPeriod(String(i))} disabled={isFuture(i)} aria-pressed={period === String(i)} className={chip(period === String(i))}>
              {m}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setPeriod('year')} aria-pressed={period === 'year'} className={chip(period === 'year')}>
            Année {year}
          </button>
          <button type="button" onClick={() => setPeriod('custom')} aria-pressed={period === 'custom'} className={chip(period === 'custom')}>
            Période libre…
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        {period === 'custom' && (
          <>
            <label className="text-xs text-slate-400 space-y-1">
              <span className="block">Du</span>
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
            </label>
            <label className="text-xs text-slate-400 space-y-1">
              <span className="block">Au</span>
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
            </label>
          </>
        )}
        <button
          onClick={exportCsv}
          disabled={busy}
          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Exporter {label} (CSV)
        </button>
      </div>
    </section>
  );
}
