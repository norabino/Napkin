'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ChevronDown, Download, Loader2, MessageSquareQuote, Printer, Save, Send } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { downloadAuthFile, openAuthFile } from '@/lib/billing';
import { gaugeEmoji, gaugeTone, weekRange, type Answers, type Questionnaire, type ScaleQuestion } from '@/lib/questionnaire';

// Questionnaire de la semaine : jauge de satisfaction (saisie et lecture), formulaire du patient,
// rapport rempli (réponses + retour de Clara, PDF).

// Jauge en cases (0 → max) : un toucher sur une case donne la note ; les cases se remplissent jusqu'à elle,
// en rouge, ambre ou vert selon la note. Sans `onChange` : lecture seule.
export function Gauge({ question, value, onChange }: { question: ScaleQuestion; value: number | null; onChange?: (v: number) => void }) {
  const steps = Array.from({ length: question.max - question.min + 1 }, (_, i) => question.min + i);
  const tone = value !== null ? gaugeTone(value, question.min, question.max) : null;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-3">
        <div
          role={onChange ? 'radiogroup' : 'img'}
          aria-label={onChange ? question.label : `${question.label} : ${value ?? 'sans réponse'} sur ${question.max}`}
          className="flex-1 grid gap-1"
          style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
        >
          {steps.map((n) => {
            const filled = value !== null && n <= value;
            const cell = `h-8 rounded-md transition-colors ${filled ? tone!.bar : 'bg-slate-800'}`;
            return onChange ? (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={value === n}
                aria-label={`${n} sur ${question.max}`}
                onClick={() => onChange(n)}
                className={`${cell} hover:ring-2 hover:ring-emerald-500/50 focus-visible:ring-2 focus-visible:ring-emerald-500 outline-none`}
              />
            ) : (
              <span key={n} className={cell.replace('h-8', 'h-3')} />
            );
          })}
        </div>
        <span className={`w-20 shrink-0 text-right text-sm font-semibold ${tone ? tone.text : 'text-slate-500'}`}>
          {value !== null ? (
            <>
              <span className="text-lg mr-1" aria-hidden>
                {gaugeEmoji(value, question.min, question.max)}
              </span>
              {value} / {question.max}
            </>
          ) : (
            '— / ' + question.max
          )}
        </span>
      </div>
      <div className="flex justify-between text-[11px] text-slate-500 pr-[5.75rem]">
        <span>{question.low}</span>
        <span>{question.high}</span>
      </div>
    </div>
  );
}

// Formulaire du patient : toutes les jauges sont obligatoires, le mot pour Clara est facultatif
export function QuestionnaireForm({ questionnaire, onDone }: { questionnaire: Questionnaire; onDone: (q: Questionnaire) => void }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [sending, setSending] = useState(false);
  const scales = questionnaire.questions.filter((q) => q.kind === 'scale');
  const answered = scales.filter((q) => typeof answers[q.id] === 'number').length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (answered < scales.length) return toast.error('Répondez à toutes les questions avant d’envoyer.');
    setSending(true);
    try {
      const done = await apiFetch<Questionnaire>(`/api/me/questionnaires/${questionnaire.id}`, { method: 'POST', body: { answers } });
      toast.success('Merci ! Vos réponses sont envoyées à Clara.', { icon: '💌' });
      onDone(done);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      {questionnaire.questions.map((q, i) => (
        <fieldset key={q.id} className="space-y-3">
          <legend className="text-sm font-medium text-slate-100">
            <span className="text-emerald-400 mr-1.5">{i + 1}.</span>
            {q.label}
            {q.kind === 'text' && <span className="text-slate-500 font-normal"> (facultatif)</span>}
          </legend>
          {q.kind === 'scale' ? (
            <Gauge question={q} value={typeof answers[q.id] === 'number' ? (answers[q.id] as number) : null} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} />
          ) : (
            <textarea
              rows={3}
              maxLength={1000}
              value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : ''}
              onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
              placeholder="Ce qui s’est bien passé, ce qui a été difficile…"
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none resize-y"
            />
          )}
        </fieldset>
      ))}

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          disabled={sending || answered < scales.length}
          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-4 py-2.5 text-sm flex items-center gap-2 disabled:opacity-50"
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Envoyer à Clara
        </button>
        <span className="text-xs text-slate-500">
          {answered} / {scales.length} réponse{scales.length > 1 ? 's' : ''}
        </span>
      </div>
    </form>
  );
}

const pdfName = (q: Questionnaire) => `Rapport-hebdomadaire-${q.weekStart}.pdf`;

// Rapport d'une semaine (liste dépliable) : réponses, retour de Clara, PDF.
// `onSaveFeedback` : Clara écrit son retour ; `onOpen` : le patient a lu le retour (badge « Nouveau »).
export function QuestionnaireReport({
  questionnaire: q,
  defaultOpen = false,
  onSaveFeedback,
  onOpen,
}: {
  questionnaire: Questionnaire;
  defaultOpen?: boolean;
  onSaveFeedback?: (feedback: string) => Promise<void>;
  onOpen?: () => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const unreadFeedback = !onSaveFeedback && Boolean(q.feedback) && !q.feedbackReadAt;
  const scales = q.questions.filter((x): x is ScaleQuestion => x.kind === 'scale');
  const average = q.answers && scales.length ? scales.reduce((sum, x) => sum + (Number(q.answers![x.id]) || 0), 0) / scales.length : null;
  const status = q.completedAt ? null : q.answerable ? 'En attente des réponses' : 'Non rempli';

  // Ouvert d'office : le retour de Clara est lu
  useEffect(() => {
    if (defaultOpen) onOpen?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = () => {
    setOpen(!open);
    if (!open) onOpen?.();
  };

  return (
    <article className="border border-slate-800 rounded-lg bg-slate-950/40">
      <button onClick={toggle} aria-expanded={open} className="w-full flex items-center gap-3 px-4 py-3 text-left min-h-12">
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold text-slate-100">Semaine {weekRange(q.weekStart)}</span>
          <span className="block text-xs text-slate-500">
            {q.completedAt ? `Rempli le ${new Date(q.completedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : status}
            {q.feedback && ' · retour de Clara'}
          </span>
        </span>
        {unreadFeedback && <span className="text-[10px] uppercase tracking-wide font-bold bg-emerald-500 text-slate-950 rounded px-1.5 py-0.5">Nouveau</span>}
        {average !== null && (
          <span className={`text-sm font-semibold ${gaugeTone(average, 0, scales[0]!.max).text}`} title="Moyenne des jauges">
            {average.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} / {scales[0]!.max}
          </span>
        )}
        <ChevronDown className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-5 border-t border-slate-800 pt-4">
          {q.completedAt && q.answers ? (
            <div className="space-y-4">
              {q.questions.map((x) =>
                x.kind === 'scale' ? (
                  <div key={x.id} className="space-y-1.5">
                    <p className="text-sm text-slate-200">{x.label}</p>
                    <Gauge question={x} value={typeof q.answers![x.id] === 'number' ? (q.answers![x.id] as number) : null} />
                  </div>
                ) : (
                  <div key={x.id} className="space-y-1">
                    <p className="text-sm text-slate-200">{x.label}</p>
                    <p className={`text-sm whitespace-pre-line ${q.answers![x.id] ? 'text-slate-300 italic' : 'text-slate-500'}`}>
                      {q.answers![x.id] ? `« ${q.answers![x.id]} »` : 'Pas de réponse.'}
                    </p>
                  </div>
                ),
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-500">{q.answerable ? 'Le questionnaire n’a pas encore été rempli.' : 'Ce questionnaire n’a pas été rempli.'}</p>
          )}

          {q.completedAt && (onSaveFeedback ? <FeedbackEditor initial={q.feedback ?? ''} onSave={onSaveFeedback} /> : <FeedbackView q={q} />)}

          {q.completedAt && (
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => downloadAuthFile(`/api/questionnaires/${q.id}/pdf`, pdfName(q)).catch((err) => toast.error(err.message))}
                className="text-xs text-slate-300 hover:bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Télécharger le PDF
              </button>
              <button
                onClick={() => openAuthFile(`/api/questionnaires/${q.id}/pdf`).catch((err) => toast.error(err.message))}
                className="text-xs text-slate-300 hover:bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Ouvrir / imprimer
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function FeedbackView({ q }: { q: Questionnaire }) {
  return (
    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-1">
      <p className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
        <MessageSquareQuote className="w-4 h-4" /> Retour de Clara
        {q.feedbackAt && <span className="font-normal text-slate-500">· {new Date(q.feedbackAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</span>}
      </p>
      <p className={`text-sm whitespace-pre-line ${q.feedback ? 'text-slate-200' : 'text-slate-500'}`}>{q.feedback ?? 'Clara n’a pas encore fait de retour sur cette semaine.'}</p>
    </div>
  );
}

function FeedbackEditor({ initial, onSave }: { initial: string; onSave: (feedback: string) => Promise<void> }) {
  const [text, setText] = useState(initial);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await onSave(text);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-400 flex items-center gap-1.5">
        <MessageSquareQuote className="w-4 h-4" /> Votre retour sur la semaine (envoyé au patient, dans le PDF)
      </p>
      <textarea
        rows={4}
        maxLength={3000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Bravo pour… Cette semaine, essayons de…"
        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none resize-y"
      />
      <button
        onClick={save}
        disabled={saving || text.trim() === initial.trim()}
        className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} {initial ? 'Mettre à jour le retour' : 'Envoyer le retour'}
      </button>
    </div>
  );
}
