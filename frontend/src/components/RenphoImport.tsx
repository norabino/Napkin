'use client';

import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FileUp, Loader2, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';

interface PreviewRow {
  line: number;
  date: string | null;
  weight: number | null;
  error?: string;
  duplicate: boolean;
}

interface Preview {
  rows: PreviewRow[];
  dateColumn: string;
  weightColumn: string;
}

const fmtKg = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

// Import des pesées de la balance du cabinet (export CSV de l'appli Renpho Health) → pesées « cabinet ».
// Aperçu d'abord : Clara décoche les mesures qui ne sont pas celles du patient (balance partagée).
export default function RenphoImport({ patientId, onImported }: { patientId: string; onImported: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);

  const path = `/api/users/${patientId}/weights/import`;

  const reset = () => {
    setCsv(null);
    setPreview(null);
    setSelected(new Set());
  };

  const load = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 900 * 1024) return toast.error('Fichier trop volumineux (900 Ko max).');
    setBusy(true);
    try {
      const text = await file.text();
      const res = await apiFetch<Preview>(path, { method: 'POST', body: { csv: text, dryRun: true } });
      setCsv(text);
      setFileName(file.name);
      setPreview(res);
      setSelected(new Set(res.rows.filter((r) => !r.error && !r.duplicate).map((r) => r.line)));
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const importSelected = async () => {
    if (!csv) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ imported: number }>(path, { method: 'POST', body: { csv, lines: Array.from(selected) } });
      toast.success(`${res.imported} pesée${res.imported > 1 ? 's' : ''} importée${res.imported > 1 ? 's' : ''}`);
      reset();
      onImported();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = (line: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(line)) next.delete(line);
      else next.add(line);
      return next;
    });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => input.current?.click()}
          disabled={busy}
          className="text-sm text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/10 rounded-lg px-3 py-1.5 flex items-center gap-1.5 disabled:opacity-50"
        >
          {busy && !preview ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />} Importer un export Renpho (CSV)
        </button>
        <span className="text-xs text-slate-500">Appli Renpho Health → Profil → Exporter les données.</span>
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            load(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>

      {preview && (
        <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs text-slate-400">
              <span className="text-slate-200">{fileName}</span> · colonnes « {preview.dateColumn} » et « {preview.weightColumn} » ·{' '}
              {preview.rows.length} mesure{preview.rows.length > 1 ? 's' : ''}. Décochez celles qui ne concernent pas ce patient.
            </p>
            <button onClick={reset} className="p-1 text-slate-500 hover:text-slate-200" aria-label="Annuler l’import">
              <X className="w-4 h-4" />
            </button>
          </div>
          <ul className="max-h-64 overflow-y-auto divide-y divide-slate-800 text-sm">
            {preview.rows.map((r) => {
              const usable = !r.error && !r.duplicate;
              return (
                <li key={r.line}>
                  <label className={`flex items-center gap-3 py-1.5 ${usable ? 'cursor-pointer' : 'opacity-50'}`}>
                    <input
                      type="checkbox"
                      disabled={!usable}
                      checked={selected.has(r.line)}
                      onChange={() => toggle(r.line)}
                      className="accent-emerald-500"
                    />
                    <span className="w-40 text-slate-300 tabular-nums">
                      {r.date ? new Date(r.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : `Ligne ${r.line}`}
                    </span>
                    <span className="flex-1 text-slate-100 font-medium">{r.weight !== null ? `${fmtKg(r.weight)} kg` : '—'}</span>
                    {r.error ? (
                      <span className="text-xs text-rose-400">{r.error}</span>
                    ) : r.duplicate ? (
                      <span className="text-xs text-slate-400">déjà importée</span>
                    ) : null}
                  </label>
                </li>
              );
            })}
          </ul>
          <button
            onClick={importSelected}
            disabled={busy || selected.size === 0}
            className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Importer {selected.size} pesée{selected.size > 1 ? 's' : ''} du cabinet
          </button>
        </div>
      )}
    </div>
  );
}
