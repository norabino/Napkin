'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { ArrowLeftRight, Bike, ChefHat, ChevronLeft, ChevronRight, Droplet, Loader2, MessageCircle, Utensils, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { gaugeStyle, useGaugePop } from '@/lib/gauge';
import { cn } from '@/lib/cn';
import { MEAL_LABELS, formatDuration, hydrationLevel, portionMacros, sumMacros, todayKey, type MealItem, type MealType } from '@/lib/types';
import {
  MEAL_COMMENT_MAX,
  MEAL_EMOJIS,
  dayStatus,
  mondayKey,
  parseKey,
  shiftKey,
  weekRows,
  type MealComment,
  type WeekData,
  type WeekDay,
  type WeekRow,
} from '@/lib/week';
import { groupByMeal } from './DayJournal';
import { WeekCalendarSkeleton } from '@/components/Skeleton';

const fmt = (n: number, digits = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });
const TONE = { ok: 'text-emerald-400', warn: 'text-amber-400', bad: 'text-rose-400' };
const REF_SIDE_KEY = 'napkin_week_ref_side';

export interface WeekTargets {
  calories: number;
  proteins: number;
  carbs: number;
  fats: number;
  fiber: number;
}

// Calendrier hebdomadaire de l'Historique : jours en colonnes (lundi → dimanche), repas en lignes (adaptés aux
// rations envoyées par Clara), puis Hydratation et Activité physique. Chaque case repas liste les aliments et
// leurs grammages, kcal du repas en bas à gauche ; l'en-tête d'un jour se colore comme les jauges du journal
// (vert : AET atteint, rouge : dépassé). Un clic sur un jour ouvre son détail (toutes les macros).
// `dietitian` (Clara) : colonne fixe des kcal de référence des rations (à gauche ou à droite), bulle d'avis par repas.
// `until` : archive (pas de semaine après la fin de prise en charge, pas de nouvel avis).
export default function WeekCalendar({
  weekPath,
  targets,
  dietitian,
  until,
  jumpTo,
  onOpenDay,
}: {
  weekPath: string; // GET `${weekPath}/AAAA-MM-JJ`
  targets: WeekTargets;
  dietitian?: { patientId: string; canComment: boolean };
  until?: Date | null;
  jumpTo?: { date: string; nonce: number } | null; // ouvre la semaine d'un jour (avis de Clara côté patient)
  onOpenDay?: (date: string) => void; // Clara : ouvrir le journal complet du jour
}) {
  const lastDay = until ? todayKey(until) : todayKey();
  const [monday, setMonday] = useState(() => mondayKey(lastDay));
  const [week, setWeek] = useState<WeekData | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ date: string; mealType: MealType } | null>(null);
  const [reading, setReading] = useState<MealComment | null>(null);
  const [refSide, setRefSide] = useState<'left' | 'right'>('left');

  useEffect(() => {
    if (localStorage.getItem(REF_SIDE_KEY) === 'right') setRefSide('right');
  }, []);
  const toggleSide = () => {
    const next = refSide === 'left' ? 'right' : 'left';
    setRefSide(next);
    localStorage.setItem(REF_SIDE_KEY, next);
  };

  useEffect(() => {
    if (jumpTo) setMonday(mondayKey(jumpTo.date));
  }, [jumpTo]);

  // Réponse ignorée si l'on a changé de semaine entre-temps
  const current = useRef(monday);
  current.current = monday;
  const load = useCallback(() => {
    apiFetch<WeekData>(`${weekPath}/${monday}`)
      .then((w) => {
        if (current.current === monday) setWeek(w);
      })
      .catch((err) => toast.error(err.message));
  }, [weekPath, monday]);
  useEffect(() => {
    setWeek(null);
    load();
  }, [load]);

  // Clara : la semaine en cours se met à jour quand le patient saisit
  const live = !until && monday === mondayKey(todayKey());
  useSocketEvent<{ patientId: string }>('log_updated', ({ patientId }) => {
    if (dietitian && live && patientId === dietitian.patientId) load();
  });
  // Patient : avis de Clara ajouté, modifié ou retiré
  useSocketEvent<{ date: string; mealType: MealType; comment: MealComment | null }>('meal_comment_updated', ({ date, mealType, comment }) => {
    if (dietitian) return;
    setWeek((w) => (w ? { ...w, comments: replaceComment(w.comments, date, mealType, comment) } : w));
  });

  const saved = (date: string, mealType: MealType, comment: MealComment | null) => {
    setWeek((w) => (w ? { ...w, comments: replaceComment(w.comments, date, mealType, comment) } : w));
    setEditing(null);
  };

  const canGoNext = monday < mondayKey(lastDay);
  const sunday = shiftKey(monday, 6);
  const range = `${parseKey(monday).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} – ${parseKey(sunday).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })}`;

  const rows = week ? weekRows(week.rations, week.days) : [];
  const showRef = Boolean(dietitian && week && week.rations.length > 0);
  const commentOf = (date: string, t: MealType) => week?.comments.find((c) => c.date === date && c.mealType === t) ?? null;
  const detail = week && openDay ? week.days.find((d) => d.date === openDay) : null;

  // Colonne de référence : collée au bord choisi (sticky), à gauche juste après les libellés des lignes
  const refCell = (content: ReactNode, header = false) => {
    const Tag = header ? 'th' : 'td';
    return (
      <Tag
        className={cn(
          'sticky z-10 w-[4.5rem] min-w-[4.5rem] max-w-[4.5rem] bg-slate-900 px-1.5 py-2 align-top text-xs border-slate-700',
          refSide === 'left' ? 'left-[6.5rem] border-r' : 'right-0 border-l',
          header ? 'font-medium text-slate-400 text-left' : 'text-slate-300'
        )}
      >
        {content}
      </Tag>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button onClick={() => setMonday(shiftKey(monday, -7))} className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800" aria-label="Semaine précédente">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="text-sm font-medium text-slate-200 min-w-[12rem] text-center tabular-nums">{range}</span>
          <button
            onClick={() => setMonday(shiftKey(monday, 7))}
            disabled={!canGoNext}
            className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent"
            aria-label="Semaine suivante"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          {canGoNext && (
            <button onClick={() => setMonday(mondayKey(lastDay))} className="ml-1 text-xs text-slate-300 border border-slate-700 hover:bg-slate-800 rounded-lg px-2.5 py-1">
              {until ? 'Dernière semaine suivie' : 'Cette semaine'}
            </button>
          )}
        </div>
        {showRef && (
          <button onClick={toggleSide} className="text-xs text-slate-300 border border-slate-700 hover:bg-slate-800 rounded-lg px-2.5 py-1 flex items-center gap-1.5">
            <ArrowLeftRight className="w-3.5 h-3.5" /> Référence à {refSide === 'left' ? 'droite' : 'gauche'}
          </button>
        )}
      </div>

      {!week ? (
        <WeekCalendarSkeleton />
      ) : (
        <div className="overflow-x-auto -mx-1 px-1 pb-1">
          <table className="w-full min-w-[46rem] md:min-w-0 table-fixed border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 w-[6.5rem] min-w-[6.5rem] bg-slate-900" />
                {showRef && refSide === 'left' && refCell(<RefHeader />, true)}
                {week.days.map((d) => (
                  <DayHeader key={d.date} day={d} aet={targets.calories} disabled={Boolean(until && d.date > lastDay)} onOpen={() => setOpenDay(d.date)} />
                ))}
                {showRef && refSide === 'right' && refCell(<RefHeader />, true)}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.mealType}>
                  <RowLabel>{row.label}</RowLabel>
                  {showRef && refSide === 'left' && refCell(<RefValue row={row} />)}
                  {week.days.map((d) => (
                    <MealCell
                      key={d.date}
                      items={d.items.filter((i) => i.mealType === row.mealType)}
                      comment={commentOf(d.date, row.mealType)}
                      canComment={Boolean(dietitian?.canComment)}
                      dietitian={Boolean(dietitian)}
                      label={row.label}
                      onOpen={() => setOpenDay(d.date)}
                      onBubble={() => {
                        const c = commentOf(d.date, row.mealType);
                        if (dietitian?.canComment) setEditing({ date: d.date, mealType: row.mealType });
                        else if (c) setReading(c);
                      }}
                    />
                  ))}
                  {showRef && refSide === 'right' && refCell(<RefValue row={row} />)}
                </tr>
              ))}
              <tr>
                <RowLabel>
                  <Droplet className="w-3.5 h-3.5 text-sky-400" /> Hydratation
                </RowLabel>
                {showRef && refSide === 'left' && refCell(null)}
                {week.days.map((d) => {
                  const level = hydrationLevel(d.water);
                  return (
                    <td key={d.date} className={cn('border-t border-l border-slate-800 px-2 py-2 text-xs tabular-nums', level ? TONE[level.tone] : 'text-slate-600')}>
                      {d.water === null ? '—' : `${fmt(d.water, 2)} L`}
                    </td>
                  );
                })}
                {showRef && refSide === 'right' && refCell(null)}
              </tr>
              <tr>
                <RowLabel>
                  <Bike className="w-3.5 h-3.5 text-emerald-400" /> Activité physique
                </RowLabel>
                {showRef && refSide === 'left' && refCell(null)}
                {week.days.map((d) => (
                  <td key={d.date} className="border-t border-l border-slate-800 px-2 py-2 text-xs align-top">
                    {d.activities.length === 0 ? (
                      <span className="text-slate-600">—</span>
                    ) : (
                      <ul className="space-y-0.5">
                        {d.activities.map((a) => (
                          <li key={a.id} className="text-slate-200">
                            {a.name} <span className="text-slate-500">· {formatDuration(a.minutes)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                ))}
                {showRef && refSide === 'right' && refCell(null)}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {detail && (
        <DayDetail
          day={detail}
          rows={rows}
          targets={targets}
          comments={week!.comments.filter((c) => c.date === detail.date)}
          onClose={() => setOpenDay(null)}
          onOpenJournal={
            onOpenDay
              ? () => {
                  setOpenDay(null);
                  onOpenDay(detail.date);
                }
              : undefined
          }
        />
      )}
      {editing && dietitian && (
        <CommentEditor
          patientId={dietitian.patientId}
          date={editing.date}
          mealType={editing.mealType}
          label={rows.find((r) => r.mealType === editing.mealType)?.label ?? MEAL_LABELS[editing.mealType]}
          current={commentOf(editing.date, editing.mealType)}
          onClose={() => setEditing(null)}
          onSaved={(c) => saved(editing.date, editing.mealType, c)}
        />
      )}
      {reading && (
        <Modal title="Avis de Clara" onClose={() => setReading(null)}>
          <CommentView comment={reading} label={rows.find((r) => r.mealType === reading.mealType)?.label ?? MEAL_LABELS[reading.mealType]} />
        </Modal>
      )}
    </div>
  );
}

function replaceComment(list: MealComment[], date: string, mealType: MealType, comment: MealComment | null) {
  const rest = list.filter((c) => !(c.date === date && c.mealType === mealType));
  return comment ? [...rest, comment] : rest;
}

function RowLabel({ children }: { children: ReactNode }) {
  return (
    <th
      scope="row"
      className="sticky left-0 z-10 w-[6.5rem] min-w-[6.5rem] bg-slate-900 border-t border-slate-800 px-2 py-2 text-left align-top text-xs font-semibold text-slate-300"
    >
      <span className="flex items-center gap-1.5">{children}</span>
    </th>
  );
}

function RefHeader() {
  return (
    <span className="block leading-tight">
      Réf.
      <span className="block text-[10px] font-normal text-slate-500">kcal</span>
    </span>
  );
}

function RefValue({ row }: { row: WeekRow }) {
  if (row.refs.length === 0) return <span className="text-slate-600">—</span>;
  return (
    <span className="block tabular-nums leading-snug">
      {row.refs.map((k, i) => (
        <span key={k} className="block">
          {i > 0 && <span className="text-slate-500">ou </span>}
          {fmt(k)}
        </span>
      ))}
    </span>
  );
}

// En-tête d'un jour : se remplit de vert (AET atteint) ou de rouge (dépassé) avec le « pop » des jauges du journal
function DayHeader({ day, aet, disabled, onOpen }: { day: WeekDay; aet: number; disabled: boolean; onOpen: () => void }) {
  const kcal = sumMacros(day.items).calories;
  const status = dayStatus(kcal, aet);
  const full = useGaugePop(status === 'full');
  const over = useGaugePop(status === 'over');
  const filled = status !== 'none';
  const isToday = day.date === todayKey();

  return (
    <th className="px-0.5 pb-1.5 align-bottom font-normal">
      <button
        onClick={onOpen}
        disabled={disabled}
        onAnimationEnd={() => {
          full.onAnimationEnd();
          over.onAnimationEnd();
        }}
        style={gaugeStyle(status === 'over' ? 'rose-500' : 'emerald-500')}
        className={cn(
          'w-full text-left rounded-xl border px-2 py-1.5 transition-colors disabled:opacity-40',
          isToday ? 'border-emerald-500/50' : 'border-slate-800',
          'bg-slate-950/40 hover:bg-slate-800/60',
          filled && 'gauge-full',
          (full.pop || over.pop) && 'gauge-pop'
        )}
        aria-label={`Détail du ${parseKey(day.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}`}
      >
        <span className={cn('block text-xs font-semibold first-letter:uppercase', filled ? 'text-slate-950' : 'text-slate-200')}>
          {parseKey(day.date).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}
        </span>
        <span className={cn('block text-xs tabular-nums', filled ? 'text-slate-950/80' : 'text-slate-500')}>
          {fmt(kcal)} / {fmt(aet)} kcal
        </span>
      </button>
    </th>
  );
}

// Case d'un repas : aliments et grammages (recettes : nom puis ingrédients), kcal en bas à gauche, bulle d'avis en haut à gauche
function MealCell({
  items,
  comment,
  canComment,
  dietitian,
  label,
  onOpen,
  onBubble,
}: {
  items: MealItem[];
  comment: MealComment | null;
  canComment: boolean;
  dietitian: boolean;
  label: string;
  onOpen: () => void;
  onBubble: () => void;
}) {
  const entries = groupByMeal(items)[0]?.entries ?? [];
  const kcal = sumMacros(items).calories;
  const bubble = (canComment && items.length > 0) || comment;

  return (
    <td onClick={items.length ? onOpen : undefined} className={cn('relative border-t border-l border-slate-800 align-top p-0', items.length > 0 && 'cursor-pointer hover:bg-slate-800/40')}>
      <div className={cn('min-h-[4.5rem] pl-2 pt-2 pb-8 text-xs', bubble ? 'pr-9' : 'pr-2')}>
        {bubble && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onBubble();
            }}
            className={cn(
              'absolute top-1.5 right-1.5 h-6 min-w-6 px-1 rounded-full flex items-center justify-center gap-0.5 border',
              comment ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300' : 'border-slate-700 text-slate-500 hover:text-emerald-400 hover:border-emerald-500/50'
            )}
            aria-label={comment ? `Avis de Clara sur ce repas (${label})` : `Donner un avis sur ce repas (${label})`}
            title={comment?.comment ?? (dietitian ? 'Donner un avis' : undefined)}
          >
            {comment?.emoji ? <span className="text-sm leading-none">{comment.emoji}</span> : <MessageCircle className="w-3.5 h-3.5" />}
            {comment?.emoji && comment.comment && <MessageCircle className="w-3 h-3" />}
          </button>
        )}
        {entries.length === 0 ? (
          <span className="text-slate-600">—</span>
        ) : (
          <ul className="space-y-0.5">
            {entries.map((e) =>
              e.kind === 'food' ? (
                <FoodLine key={e.item.id} item={e.item} />
              ) : (
                <li key={e.id} className="flex items-start gap-1 text-slate-200 leading-snug">
                  <ChefHat className="w-3 h-3 mt-0.5 text-amber-400 shrink-0" />
                  <span>
                    {e.name}{' '}
                    <span className="text-slate-500 whitespace-nowrap">
                      · {fmt(e.portions, 1)} portion{e.portions > 1 ? 's' : ''}
                    </span>
                  </span>
                </li>
              )
            )}
          </ul>
        )}
        {items.length > 0 && (
          <span className="absolute bottom-1.5 left-1.5 rounded-md border border-slate-600 bg-slate-950/60 px-1.5 py-0.5 text-[11px] font-bold text-slate-100 tabular-nums">
            {fmt(kcal)} kcal
          </span>
        )}
      </div>
    </td>
  );
}

function FoodLine({ item }: { item: MealItem }) {
  return (
    <li className="text-slate-200 leading-snug">
      {item.food.name} <span className="text-slate-500 tabular-nums whitespace-nowrap">· {fmt(item.weightInGrams)} g</span>
    </li>
  );
}

// Fenêtre (panneau du bas sur téléphone), Échap ou clic à côté pour fermer
function Modal({ title, onClose, children, wide = false }: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className={cn('touch-ui w-full max-h-[90vh] overflow-y-auto bg-slate-900 border border-slate-800 rounded-t-2xl sm:rounded-2xl p-4 space-y-4', wide ? 'sm:max-w-3xl' : 'sm:max-w-md')}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2 first-letter:uppercase">{title}</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-100" aria-label="Fermer" autoFocus>
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

export function CommentView({ comment, label }: { comment: MealComment; label: string }) {
  return (
    <div className="flex items-start gap-3">
      {comment.emoji && (
        <span className="text-3xl leading-none" aria-hidden>
          {comment.emoji}
        </span>
      )}
      <div className="space-y-1">
        <p className="text-xs text-slate-500 first-letter:uppercase">
          {label} du {parseKey(comment.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
        {comment.comment ? <p className="text-sm text-slate-200 whitespace-pre-line">{comment.comment}</p> : <p className="text-sm text-slate-400">Pas de commentaire.</p>}
      </div>
    </div>
  );
}

// Avis de Clara sur un repas : emoji et/ou commentaire court ; tout vider (ou « Retirer ») supprime l'avis
function CommentEditor({
  patientId,
  date,
  mealType,
  label,
  current,
  onClose,
  onSaved,
}: {
  patientId: string;
  date: string;
  mealType: MealType;
  label: string;
  current: MealComment | null;
  onClose: () => void;
  onSaved: (c: MealComment | null) => void;
}) {
  const [emoji, setEmoji] = useState<string | null>(current?.emoji ?? null);
  const [text, setText] = useState(current?.comment ?? '');
  const [saving, setSaving] = useState(false);

  const send = async (body: { emoji: string | null; comment: string }) => {
    setSaving(true);
    try {
      const res = await apiFetch<{ comment: MealComment | null }>(`/api/users/${patientId}/meal-comments`, { method: 'PUT', body: { date, mealType, ...body } });
      toast.success(res.comment ? 'Avis envoyé au patient' : 'Avis retiré');
      onSaved(res.comment);
    } catch (err: any) {
      toast.error(err.message);
      setSaving(false);
    }
  };

  const empty = !emoji && !text.trim();

  return (
    <Modal
      title={
        <>
          <MessageCircle className="w-5 h-5 text-emerald-400" /> {label} · {parseKey(date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
        </>
      }
      onClose={onClose}
    >
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Emoji">
        {MEAL_EMOJIS.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => setEmoji(emoji === e ? null : e)}
            aria-pressed={emoji === e}
            className={cn('w-10 h-10 rounded-xl text-xl border', emoji === e ? 'border-emerald-500 bg-emerald-500/15' : 'border-slate-700 hover:bg-slate-800')}
          >
            {e}
          </button>
        ))}
      </div>
      <div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, MEAL_COMMENT_MAX))}
          rows={3}
          placeholder="Commentaire court (facultatif)"
          className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-emerald-500"
        />
        <p className="text-right text-[11px] text-slate-500 tabular-nums">
          {text.length} / {MEAL_COMMENT_MAX}
        </p>
      </div>
      <p className="text-xs text-slate-500">Le patient est prévenu et retrouve votre avis dans son Historique.</p>
      <div className="flex flex-wrap justify-end gap-2">
        {current && (
          <button onClick={() => send({ emoji: null, comment: '' })} disabled={saving} className="mr-auto text-sm text-rose-400 hover:bg-rose-500/10 rounded-lg px-3 py-1.5">
            Retirer l’avis
          </button>
        )}
        <button onClick={onClose} className="text-sm text-slate-300 border border-slate-700 hover:bg-slate-800 rounded-lg px-3 py-1.5">
          Annuler
        </button>
        <button
          onClick={() => send({ emoji, comment: text })}
          disabled={saving || (empty && !current)}
          className="text-sm font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-50 rounded-lg px-3 py-1.5 flex items-center gap-1.5"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />} {current ? 'Mettre à jour' : 'Envoyer'}
        </button>
      </div>
    </Modal>
  );
}

// Détail d'un jour : totaux face aux objectifs, puis chaque repas avec ses aliments et toutes les macros
function DayDetail({
  day,
  rows,
  targets,
  comments,
  onClose,
  onOpenJournal,
}: {
  day: WeekDay;
  rows: WeekRow[];
  targets: WeekTargets;
  comments: MealComment[];
  onClose: () => void;
  onOpenJournal?: () => void;
}) {
  const total = sumMacros(day.items);
  const status = dayStatus(total.calories, targets.calories);
  const labelOf = (t: MealType) => rows.find((r) => r.mealType === t)?.label ?? MEAL_LABELS[t];
  const meals = groupByMeal(day.items);
  const level = hydrationLevel(day.water);
  const stats: { label: string; value: number; target: number; unit: string }[] = [
    { label: 'Calories', value: total.calories, target: targets.calories, unit: 'kcal' },
    { label: 'Protéines', value: total.proteins, target: targets.proteins, unit: 'g' },
    { label: 'Glucides', value: total.carbs, target: targets.carbs, unit: 'g' },
    { label: 'Lipides', value: total.fats, target: targets.fats, unit: 'g' },
    { label: 'Fibres', value: total.fiber, target: targets.fiber, unit: 'g' },
  ];

  return (
    <Modal title={parseKey(day.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} onClose={onClose} wide>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {stats.map((s) => (
          <div
            key={s.label}
            className={cn(
              'rounded-xl border px-3 py-2',
              s.label === 'Calories' && status === 'over' ? 'border-rose-500/50 bg-rose-500/10' : s.label === 'Calories' && status === 'full' ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-slate-800 bg-slate-950/40'
            )}
          >
            <p className="text-xs text-slate-400">{s.label}</p>
            <p className="text-base font-bold text-slate-100 tabular-nums">
              {fmt(s.value, s.unit === 'g' ? 1 : 0)} <span className="text-xs font-normal text-slate-500">/ {fmt(s.target)} {s.unit}</span>
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">{s.target > 0 ? `${Math.round((s.value / s.target) * 100)} %` : '—'}</p>
          </div>
        ))}
      </div>

      {meals.length === 0 ? (
        <p className="text-sm text-slate-500 flex items-center gap-2">
          <Utensils className="w-4 h-4" /> Aucun aliment saisi ce jour-là.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm tabular-nums">
            <thead>
              <tr className="text-xs text-slate-500 border-b border-slate-800">
                <th className="text-left font-medium py-1.5">Aliment</th>
                <th className="text-right font-medium">Qté</th>
                <th className="text-right font-medium">kcal</th>
                <th className="text-right font-medium">Prot.</th>
                <th className="text-right font-medium">Gluc.</th>
                <th className="text-right font-medium">Lip.</th>
                <th className="text-right font-medium">Fibres</th>
              </tr>
            </thead>
            <tbody>
              {meals.map(({ meal, entries }) => {
                const items = entries.flatMap((e) => (e.kind === 'food' ? [e.item] : e.items));
                const m = sumMacros(items);
                const comment = comments.find((c) => c.mealType === meal);
                return (
                  <MealBlock key={meal} label={labelOf(meal)} macros={m} comment={comment}>
                    {entries.map((e) =>
                      e.kind === 'food' ? (
                        <DetailRow key={e.item.id} item={e.item} />
                      ) : (
                        <DetailRecipe key={e.id} name={e.name} items={e.items} />
                      )
                    )}
                  </MealBlock>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span className={cn('flex items-center gap-1.5', level ? TONE[level.tone] : 'text-slate-500')}>
          <Droplet className="w-4 h-4" /> Hydratation : {day.water === null ? 'non renseignée' : `${fmt(day.water, 2)} L`}
        </span>
        <span className="flex items-center gap-1.5 text-slate-300">
          <Bike className="w-4 h-4 text-emerald-400" /> Activité physique :{' '}
          {day.activities.length === 0 ? <span className="text-slate-500">aucune</span> : day.activities.map((a) => `${a.name} ${formatDuration(a.minutes)}`).join(' · ')}
        </span>
      </div>

      {onOpenJournal && (
        <div className="flex justify-end">
          <button onClick={onOpenJournal} className="text-sm text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/10 rounded-lg px-3 py-1.5">
            Ouvrir le journal de ce jour
          </button>
        </div>
      )}
    </Modal>
  );
}

function MealBlock({ label, macros, comment, children }: { label: string; macros: ReturnType<typeof sumMacros>; comment?: MealComment; children: ReactNode }) {
  return (
    <>
      <tr className="border-t border-slate-800 bg-slate-950/50 text-slate-200">
        <th scope="rowgroup" className="text-left py-1.5 pl-1 text-xs font-semibold uppercase tracking-wide">
          {label}
          {comment && (
            <span className="ml-2 normal-case font-normal text-emerald-300">
              {comment.emoji} {comment.comment}
            </span>
          )}
        </th>
        <td />
        <td className="text-right font-semibold">{fmt(macros.calories)}</td>
        <td className="text-right font-semibold">{fmt(macros.proteins, 1)} g</td>
        <td className="text-right font-semibold">{fmt(macros.carbs, 1)} g</td>
        <td className="text-right font-semibold">{fmt(macros.fats, 1)} g</td>
        <td className="text-right font-semibold">{fmt(macros.fiber, 1)} g</td>
      </tr>
      {children}
    </>
  );
}

function DetailRow({ item, nested = false }: { item: MealItem; nested?: boolean }) {
  const m = portionMacros(item.food, item.weightInGrams);
  return (
    <tr className={cn('border-t border-slate-800/60', nested ? 'text-xs text-slate-400' : 'text-slate-200')}>
      <td className={cn('py-1', nested ? 'pl-6' : 'pl-2')}>{item.food.name}</td>
      <td className="text-right text-slate-400">{fmt(item.weightInGrams)} g</td>
      <td className="text-right">{fmt(m.calories)}</td>
      <td className="text-right">{fmt(m.proteins, 1)} g</td>
      <td className="text-right">{fmt(m.carbs, 1)} g</td>
      <td className="text-right">{fmt(m.fats, 1)} g</td>
      <td className="text-right">{fmt(m.fiber, 1)} g</td>
    </tr>
  );
}

function DetailRecipe({ name, items }: { name: string; items: MealItem[] }) {
  const m = sumMacros(items);
  return (
    <>
      <tr className="border-t border-slate-800/60 text-slate-200">
        <td className="py-1 pl-2">
          <span className="flex items-center gap-1.5">
            <ChefHat className="w-3.5 h-3.5 text-amber-400" /> {name}
          </span>
        </td>
        <td />
        <td className="text-right">{fmt(m.calories)}</td>
        <td className="text-right">{fmt(m.proteins, 1)} g</td>
        <td className="text-right">{fmt(m.carbs, 1)} g</td>
        <td className="text-right">{fmt(m.fats, 1)} g</td>
        <td className="text-right">{fmt(m.fiber, 1)} g</td>
      </tr>
      {items.map((i) => (
        <DetailRow key={i.id} item={i} nested />
      ))}
    </>
  );
}
