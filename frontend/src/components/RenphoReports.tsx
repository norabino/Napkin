'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileUp, Loader2, ScanLine, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuthImage } from '@/lib/authImage';
import { useSocketEvent } from '@/lib/socket';
import { todayKey } from '@/lib/types';
import { documentToDataUrl, downloadAuthFile, openAuthFile, type PatientDocument } from '@/lib/billing';
import Empty from './Empty';
import { Bone, SkeletonBlock } from './Skeleton';

// Rapports Renpho : PDF générés par l'appli Renpho après chaque pesée au cabinet, déposés par Clara sur la fiche.
// Visionneuse chronologique (patient et Clara) : curseur pour défiler d'un rapport à l'autre, flèches, glissement
// du doigt sur l'aperçu, touches ← / →. L'aperçu est fait d'images des pages (rendues par le serveur), lisibles
// partout ; le PDF d'origine reste téléchargeable.
// `patientId` : fiche de Clara (dépôt et retrait d'un rapport) ; sans : le patient, en lecture.
export default function RenphoReports({ patientId, readOnly = false }: { patientId?: string; readOnly?: boolean }) {
  const own = !patientId;
  const listPath = own ? '/api/me/documents' : `/api/users/${patientId}/documents`;
  const [reports, setReports] = useState<PatientDocument[] | null>(null);
  const [index, setIndex] = useState(0);
  const follow = useRef(true); // au chargement (et après un dépôt) : le plus récent

  const load = useCallback(() => {
    apiFetch<PatientDocument[]>(listPath)
      .then((docs) => {
        const list = docs.filter((d) => d.category === 'RENPHO');
        setReports(list);
        setIndex((i) => (follow.current ? Math.max(0, list.length - 1) : Math.min(i, Math.max(0, list.length - 1))));
        follow.current = false;
      })
      .catch((err) => toast.error(err.message));
  }, [listPath]);

  useEffect(load, [load]);
  useSocketEvent<{ patientId: string }>('documents_updated', (e) => (own || e.patientId === patientId) && load());
  useSocketEvent('renpho_report_added', () => {
    if (!own) return;
    follow.current = true;
    load();
  });

  const count = reports?.length ?? 0;
  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(count - 1, i))), [count]);
  const current = reports?.[index] ?? null;

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-100 flex items-center gap-2">
            <ScanLine className="w-5 h-5 text-emerald-400" /> Rapports Renpho
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {own
              ? 'Le rapport de votre balance après chaque pesée au cabinet. Faites défiler pour voir votre évolution.'
              : 'Le PDF de l’appli Renpho après chaque pesée : le patient le retrouve dans ses documents.'}
          </p>
        </div>
        {!own && !readOnly && (
          <UploadForm
            patientId={patientId!}
            onAdded={() => {
              follow.current = true;
              load();
            }}
          />
        )}
      </div>

      {!reports ? (
        <SkeletonBlock className="space-y-3">
          <Bone className="h-8 w-full" />
          <Bone className="h-[28rem] w-full rounded-lg" />
        </SkeletonBlock>
      ) : count === 0 || !current ? (
        <Empty icon={ScanLine} title="Aucun rapport pour l’instant" compact>
          {own ? 'Clara ajoutera ici le rapport de chaque pesée au cabinet.' : 'Ajoutez le PDF exporté par l’appli Renpho après la pesée.'}
        </Empty>
      ) : (
        <Viewer
          reports={reports}
          index={index}
          onIndex={go}
          onDelete={
            !own && !readOnly
              ? async (doc) => {
                  try {
                    await apiFetch(`/api/users/${patientId}/documents/${doc.id}`, { method: 'DELETE' });
                    toast.success('Rapport retiré');
                    load();
                  } catch (err: any) {
                    toast.error(err.message);
                  }
                }
              : undefined
          }
        />
      )}
    </section>
  );
}

const longDate = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' });
const reportDay = (doc: PatientDocument) => doc.reportDate ?? doc.createdAt;

function Viewer({
  reports,
  index,
  onIndex,
  onDelete,
}: {
  reports: PatientDocument[];
  index: number;
  onIndex: (i: number) => void;
  onDelete?: (doc: PatientDocument) => void;
}) {
  const current = reports[index]!;
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const filePath = `/api/documents/${current.id}/file`;

  // Préchargement des rapports voisins : le défilement reste fluide
  usePreload(reports[index - 1]);
  usePreload(reports[index + 1]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') onIndex(index - 1);
    else if (e.key === 'ArrowRight') onIndex(index + 1);
    else if (e.key === 'Home') onIndex(0);
    else if (e.key === 'End') onIndex(reports.length - 1);
    else return;
    e.preventDefault();
  };

  const navButton = 'w-10 h-10 flex items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:text-slate-100 hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent';

  return (
    <div className="space-y-4" onKeyDown={onKey}>
      {/* En-tête : date du rapport, position, flèches et actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button onClick={() => onIndex(index - 1)} disabled={index === 0} className={navButton} aria-label="Rapport précédent">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0 text-center px-1" aria-live="polite">
            <p className="text-sm font-semibold text-slate-100 first-letter:uppercase">{longDate(reportDay(current))}</p>
            <p className="text-xs text-slate-500">
              Rapport {index + 1} sur {reports.length}
            </p>
          </div>
          <button onClick={() => onIndex(index + 1)} disabled={index === reports.length - 1} className={navButton} aria-label="Rapport suivant">
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => openAuthFile(filePath).catch((err) => toast.error(err.message))}
            className="text-xs text-slate-300 hover:bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Ouvrir le PDF
          </button>
          <button
            onClick={() => downloadAuthFile(filePath, current.name).catch((err) => toast.error(err.message))}
            className="text-xs text-slate-300 hover:bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Télécharger
          </button>
          {onDelete && <DeleteButton key={current.id} onConfirm={() => onDelete(current)} />}
        </div>
      </div>

      {/* Frise chronologique : curseur (glisser pour défiler) et dates aux extrémités */}
      {reports.length > 1 && (
        <div className="px-1">
          <input
            type="range"
            min={0}
            max={reports.length - 1}
            step={1}
            value={index}
            onChange={(e) => onIndex(Number(e.target.value))}
            aria-label="Choisir un rapport"
            aria-valuetext={longDate(reportDay(current))}
            className="w-full accent-emerald-500 cursor-pointer"
          />
          <div className="flex justify-between text-[11px] text-slate-500 mt-0.5">
            <span>{shortDate(reportDay(reports[0]!))}</span>
            <span>{shortDate(reportDay(reports[reports.length - 1]!))}</span>
          </div>
        </div>
      )}

      {/* Aperçu : pages du rapport ; glisser à gauche / à droite pour changer de rapport */}
      <div
        tabIndex={0}
        aria-label={`Aperçu du rapport du ${longDate(reportDay(current))} (flèches gauche et droite pour changer de rapport)`}
        className="rounded-lg border border-slate-800 bg-slate-950/60 p-2 sm:p-4 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 touch-pan-y select-none"
        onPointerDown={(e) => (swipe.current = { x: e.clientX, y: e.clientY })}
        onPointerUp={(e) => {
          const start = swipe.current;
          swipe.current = null;
          if (!start) return;
          const dx = e.clientX - start.x;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(e.clientY - start.y) * 1.5) onIndex(index + (dx < 0 ? 1 : -1));
        }}
        onPointerCancel={() => (swipe.current = null)}
      >
        <div className="mx-auto max-w-3xl space-y-3">
          {Array.from({ length: Math.max(1, current.pageCount) }, (_, page) => (
            <PageImage key={`${current.id}-${page}`} doc={current} page={page} />
          ))}
        </div>
      </div>

      {/* Tous les rapports (accès direct) */}
      {reports.length > 1 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Tous les rapports">
          {reports.map((r, i) => (
            <button
              key={r.id}
              onClick={() => onIndex(i)}
              aria-current={i === index ? 'true' : undefined}
              className={`text-xs rounded-full border px-2.5 py-1 transition-colors ${
                i === index ? 'bg-emerald-500 border-emerald-500 text-slate-950 font-semibold' : 'border-slate-700 text-slate-400 hover:text-slate-100 hover:border-emerald-500/60'
              }`}
            >
              {shortDate(reportDay(r))}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function PageImage({ doc, page }: { doc: PatientDocument; page: number }) {
  const src = useAuthImage(`/api/documents/${doc.id}/pages/${page}`, doc.id);
  if (!src) return <Bone className="w-full aspect-[1/1.414] rounded" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={`Page ${page + 1} du rapport`} draggable={false} className="w-full h-auto rounded bg-white shadow" />;
}

// Charge la première page d'un rapport sans l'afficher (cache de useAuthImage)
function usePreload(doc: PatientDocument | undefined) {
  useAuthImage(doc ? `/api/documents/${doc.id}/pages/0` : '', doc?.id ?? null);
}

function UploadForm({ patientId, onAdded }: { patientId: string; onAdded: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [date, setDate] = useState(() => todayKey());
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return input.current?.click();
    setSaving(true);
    try {
      const body = await documentToDataUrl(file);
      await apiFetch(`/api/users/${patientId}/documents`, { method: 'POST', body: { ...body, reportDate: date } });
      toast.success('Rapport ajouté, le patient est prévenu');
      setFile(null);
      onAdded();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <label className="text-xs text-slate-500">
        Jour de la pesée
        <input
          type="date"
          value={date}
          max={todayKey()}
          required
          onChange={(e) => setDate(e.target.value)}
          className="block mt-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none [color-scheme:dark]"
        />
      </label>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="max-w-[14rem] truncate text-sm text-slate-200 border border-slate-700 hover:bg-slate-800 rounded-lg px-3 py-2"
        title={file?.name}
      >
        {file ? file.name : 'Choisir le PDF…'}
      </button>
      <input
        ref={input}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          setFile(e.target.files?.[0] ?? null);
          e.target.value = '';
        }}
      />
      <button
        disabled={saving || !file}
        className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />} Ajouter le rapport
      </button>
    </form>
  );
}

// Retrait en deux temps (pas de boîte de dialogue)
function DeleteButton({ onConfirm }: { onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      onClick={() => {
        if (armed) return onConfirm();
        setArmed(true);
        setTimeout(() => setArmed(false), 3000);
      }}
      className="text-xs text-rose-400 hover:bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-2 flex items-center gap-1.5"
    >
      <Trash2 className="w-3.5 h-3.5" /> {armed ? 'Confirmer le retrait ?' : 'Retirer'}
    </button>
  );
}
