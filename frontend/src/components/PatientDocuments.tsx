'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FileText, FileUp, Image as ImageIcon, Loader2, Paperclip, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { documentToDataUrl, downloadAuthFile, formatSize, openAuthFile, type PatientDocument } from '@/lib/billing';
import Empty from './Empty';
import { SkeletonBlock, SkeletonRows } from '@/components/Skeleton';

// Documents du patient (ordonnance, résultats…). Le patient les dépose (PDF ou photo) et peut les retirer ;
// Clara les consulte sur la fiche (`patientId`), sans pouvoir les modifier.
export default function PatientDocuments({ patientId }: { patientId?: string }) {
  const own = !patientId;
  const listPath = own ? '/api/me/documents' : `/api/users/${patientId}/documents`;
  const [docs, setDocs] = useState<PatientDocument[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    apiFetch<PatientDocument[]>(listPath)
      .then((list) => setDocs(list.filter((d) => d.category === 'PATIENT'))) // rapports Renpho : RenphoReports
      .catch((err) => toast.error(err.message));
  }, [listPath]);

  useEffect(load, [load]);
  useSocketEvent<{ patientId: string }>('documents_updated', (e) => !own && e.patientId === patientId && load());

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const body = await documentToDataUrl(file);
        const doc = await apiFetch<PatientDocument>('/api/me/documents', { method: 'POST', body });
        setDocs((list) => [doc, ...(list ?? [])]);
      }
      toast.success(files.length > 1 ? 'Documents envoyés à Clara' : 'Document envoyé à Clara');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  const remove = async (doc: PatientDocument) => {
    try {
      await apiFetch(`/api/me/documents/${doc.id}`, { method: 'DELETE' });
      setDocs((list) => list?.filter((d) => d.id !== doc.id) ?? null);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const filePath = (doc: PatientDocument) => `/api/documents/${doc.id}/file`;

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-100 flex items-center gap-2">
            <Paperclip className="w-5 h-5 text-emerald-400" /> {own ? 'Mes documents' : 'Documents du patient'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {own ? 'Ordonnance, résultats d’analyse… PDF ou photo, 5 Mo maximum. Clara les voit sur votre dossier.' : 'Déposés par le patient (ordonnance, analyses…).'}
          </p>
        </div>
        {own && (
          <>
            <button
              onClick={() => input.current?.click()}
              disabled={uploading}
              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />} Ajouter un document
            </button>
            <input
              ref={input}
              type="file"
              accept="application/pdf,image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                upload(e.target.files);
                e.target.value = '';
              }}
            />
          </>
        )}
      </div>

      {!docs ? (
        <SkeletonBlock><SkeletonRows rows={3} /></SkeletonBlock>
      ) : docs.length === 0 ? (
        <Empty icon={Paperclip} title="Aucun document" compact>
          {own ? 'Ajoutez votre ordonnance pour que Clara l’ait sous la main.' : 'Le patient n’a déposé aucun document.'}
        </Empty>
      ) : (
        <ul className="divide-y divide-slate-800 border border-slate-800 rounded-lg">
          {docs.map((doc) => {
            const Icon = doc.mime === 'application/pdf' ? FileText : ImageIcon;
            return (
              <li key={doc.id} className="flex items-center gap-3 px-3 py-2.5">
                <Icon className="w-5 h-5 text-slate-400 shrink-0" />
                <button
                  onClick={() => openAuthFile(filePath(doc)).catch((err) => toast.error(err.message))}
                  className="flex-1 min-w-0 text-left"
                  title="Ouvrir"
                >
                  <span className="block text-sm text-slate-100 truncate hover:text-emerald-400">{doc.name}</span>
                  <span className="block text-xs text-slate-500">
                    {new Date(doc.createdAt).toLocaleDateString('fr-FR')} · {formatSize(doc.size)}
                  </span>
                </button>
                <button
                  onClick={() => downloadAuthFile(filePath(doc), doc.name).catch((err) => toast.error(err.message))}
                  className="text-xs text-slate-300 hover:bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5"
                >
                  Télécharger
                </button>
                {own && <DeleteButton onConfirm={() => remove(doc)} />}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// Suppression en deux temps (pas de boîte de dialogue)
function DeleteButton({ onConfirm }: { onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      onClick={() => {
        if (armed) return onConfirm();
        setArmed(true);
        setTimeout(() => setArmed(false), 3000);
      }}
      aria-label="Supprimer le document"
      className="text-xs text-rose-400 hover:bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1.5 flex items-center gap-1"
    >
      <Trash2 className="w-3.5 h-3.5" /> {armed ? 'Confirmer ?' : ''}
    </button>
  );
}
