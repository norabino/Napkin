'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { Check, Loader2, Send, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSocketEvent } from '@/lib/socket';
import { RECIPE_CATEGORY_LABELS, type DietitianRecipeFeedback, type FeedbackSuggestion, type Person, type Recipe, type RecipeFeedback } from '@/lib/types';
import Avatar from '@/components/Avatar';
import { SkeletonBlock, SkeletonRows } from '@/components/Skeleton';

const fullName = (p: Person) => `${p.firstName} ${p.lastName}`.trim();

// ---------------------------------------------------------------------------
// Patient : pouce vert / rouge sur une recette reçue de Clara.
// Pouce rouge : il coche le ou les aliments qu'il n'aime pas (obligatoire), commentaire facultatif.
// Retoucher le pouce actif retire l'avis.
// ---------------------------------------------------------------------------
export function RecipeThumbs({ recipe }: { recipe: Recipe }) {
  const [feedback, setFeedback] = useState<RecipeFeedback | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [foodIds, setFoodIds] = useState<Set<string>>(new Set());
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<RecipeFeedback | null>(`/api/recipes/${recipe.id}/feedback`)
      .then(setFeedback)
      .catch(() => setFeedback(null));
  }, [recipe.id]);

  // Ingrédients sans doublon (un même aliment peut apparaître deux fois)
  const foods = Array.from(new Map(recipe.ingredients.map((i) => [i.food.id, i.food.name])));

  const save = async (liked: boolean) => {
    setSaving(true);
    try {
      const body = liked ? { liked } : { liked, foodIds: Array.from(foodIds), comment };
      const saved = await apiFetch<RecipeFeedback>(`/api/recipes/${recipe.id}/feedback`, { method: 'PUT', body });
      setFeedback(saved);
      setEditing(false);
      toast.success(liked ? 'Merci, Clara saura que vous avez aimé.' : 'Merci, Clara pourra vous proposer une autre recette.');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      await apiFetch(`/api/recipes/${recipe.id}/feedback`, { method: 'DELETE' });
      setFeedback(null);
      setEditing(false);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  // Ouvre le choix des aliments, prérempli avec l'avis existant
  const startEditing = () => {
    setFoodIds(new Set(feedback && !feedback.liked ? feedback.dislikedFoods.map((f) => f.id) : []));
    setComment(feedback?.comment ?? '');
    setEditing(true);
  };

  const toggleDislike = () => {
    if (editing) setEditing(false);
    else if (feedback?.liked === false) remove();
    else startEditing();
  };

  if (feedback === undefined) return null;
  const liked = feedback?.liked === true;
  const disliked = feedback?.liked === false;
  const btn = 'flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm border transition-colors disabled:opacity-50';

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-300 mr-auto">Cette recette vous a plu ?</span>
        <button
          onClick={() => (liked ? remove() : save(true))}
          disabled={saving}
          aria-pressed={liked}
          className={`${btn} ${liked ? 'bg-emerald-500 border-emerald-500 text-slate-950 font-semibold' : 'border-slate-700 text-slate-300 hover:border-emerald-500 hover:text-emerald-400'}`}
        >
          <ThumbsUp className="w-4 h-4" /> J&apos;aime
        </button>
        <button
          onClick={toggleDislike}
          disabled={saving}
          aria-pressed={disliked}
          className={`${btn} ${disliked || editing ? 'bg-rose-500 border-rose-500 text-slate-950 font-semibold' : 'border-slate-700 text-slate-300 hover:border-rose-500 hover:text-rose-400'}`}
        >
          <ThumbsDown className="w-4 h-4" /> Je n&apos;aime pas
        </button>
      </div>

      {disliked && !editing && (
        <div className="text-xs text-slate-400 space-y-1">
          <p>
            Vous n&apos;aimez pas : <span className="text-rose-400">{feedback!.dislikedFoods.map((f) => f.name).join(', ')}</span>
            {feedback!.comment && <span className="italic"> — « {feedback!.comment} »</span>}
          </p>
          <p className="flex flex-wrap gap-3">
            <span>{feedback!.handledAt ? 'Clara a pris en compte votre avis.' : 'Clara va vous proposer autre chose.'}</span>
            <button onClick={startEditing} className="text-emerald-400 hover:underline">
              Modifier
            </button>
          </p>
        </div>
      )}

      {editing && (
        <div className="space-y-2">
          <p className="text-xs text-slate-400">Quel(s) aliment(s) n&apos;aimez-vous pas ?</p>
          <div className="flex flex-wrap gap-1.5">
            {foods.map(([id, name]) => {
              const on = foodIds.has(id);
              return (
                <button
                  key={id}
                  onClick={() => {
                    const next = new Set(foodIds);
                    if (on) next.delete(id);
                    else next.add(id);
                    setFoodIds(next);
                  }}
                  aria-pressed={on}
                  className={`text-xs rounded-full px-2.5 py-1 border ${on ? 'bg-rose-500/15 border-rose-500 text-rose-300' : 'border-slate-700 text-slate-300 hover:border-rose-500/60'}`}
                >
                  {name}
                </button>
              );
            })}
          </div>
          <input
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={500}
            placeholder="Un mot pour Clara (facultatif)"
            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none"
          />
          <div className="flex items-center gap-2">
            <button
              onClick={() => save(false)}
              disabled={saving || foodIds.size === 0}
              className="bg-rose-500 hover:bg-rose-400 text-slate-950 font-semibold text-sm rounded-lg px-3 py-1.5 flex items-center gap-1.5 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Envoyer à Clara
            </button>
            <button onClick={() => setEditing(false)} className="text-xs text-slate-400 hover:text-slate-200">
              Annuler
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Clara : avis des patients sur une de ses recettes (vue détaillée)
// ---------------------------------------------------------------------------
export function RecipeFeedbackSummary({ recipeId }: { recipeId: string }) {
  const [feedbacks, setFeedbacks] = useState<(RecipeFeedback & { patient: Person })[] | null>(null);

  const load = useCallback(() => {
    apiFetch<(RecipeFeedback & { patient: Person })[]>(`/api/recipes/${recipeId}/feedbacks`)
      .then(setFeedbacks)
      .catch(console.error);
  }, [recipeId]);
  useEffect(load, [load]);
  useSocketEvent('recipe_feedback_updated', load);

  if (!feedbacks || feedbacks.length === 0) return null;
  const likes = feedbacks.filter((f) => f.liked).length;

  return (
    <section className="bg-slate-900 p-4 rounded-xl border border-slate-800 space-y-2">
      <h2 className="text-sm font-semibold text-slate-100 flex items-center gap-3">
        Avis des patients
        <span className="flex items-center gap-1 text-emerald-400">
          <ThumbsUp className="w-3.5 h-3.5" /> {likes}
        </span>
        <span className="flex items-center gap-1 text-rose-400">
          <ThumbsDown className="w-3.5 h-3.5" /> {feedbacks.length - likes}
        </span>
      </h2>
      <ul className="divide-y divide-slate-800 text-sm">
        {feedbacks.map((f) => (
          <li key={f.id} className="flex items-start gap-2 py-1.5">
            {f.liked ? <ThumbsUp className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> : <ThumbsDown className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />}
            <span className="min-w-0">
              <Link href={`/patients/${f.patientId}`} className="text-slate-200 hover:text-emerald-400">
                {fullName(f.patient)}
              </Link>
              {!f.liked && (
                <span className="block text-xs text-slate-400">
                  n&apos;aime pas : <span className="text-rose-400">{f.dislikedFoods.map((d) => d.name).join(', ')}</span>
                  {f.comment && <span className="italic"> — « {f.comment} »</span>}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Clara : encart des recettes non aimées (pouces rouges non traités).
// Elle envoie une autre recette (message dans la Discussion) ou écarte l'avis.
// ---------------------------------------------------------------------------
export function RecipeFeedbackInbox({ patientId }: { patientId?: string } = {}) {
  const [feedbacks, setFeedbacks] = useState<DietitianRecipeFeedback[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(() => {
    apiFetch<DietitianRecipeFeedback[]>(`/api/recipe-feedback${patientId ? `?patientId=${patientId}` : ''}`)
      .then(setFeedbacks)
      .catch(console.error);
  }, [patientId]);
  useEffect(load, [load]);
  useSocketEvent('recipe_feedback_updated', load);

  const dismiss = async (id: string) => {
    setFeedbacks((prev) => prev?.filter((f) => f.id !== id) ?? null);
    try {
      await apiFetch(`/api/recipe-feedback/${id}/dismiss`, { method: 'POST' });
    } catch (err: any) {
      toast.error(err.message);
      load();
    }
  };

  if (patientId && (!feedbacks || feedbacks.length === 0)) return null;

  return (
    <section className="bg-slate-900 p-6 rounded-xl border border-slate-800 space-y-4">
      <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
        <ThumbsDown className="w-5 h-5 text-rose-400" />
        Recettes non aimées
        {feedbacks && feedbacks.length > 0 && <span className="text-xs bg-rose-500 text-slate-950 font-bold rounded-full px-2 py-0.5">{feedbacks.length}</span>}
      </h2>

      {!feedbacks ? (
        <SkeletonBlock><SkeletonRows rows={2} /></SkeletonBlock>
      ) : feedbacks.length === 0 ? (
        <p className="text-slate-500 text-sm">Aucune recette à remplacer.</p>
      ) : (
        <ul className="space-y-2">
          {feedbacks.map((f) => (
            <li key={f.id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-2">
              <div className="flex items-start gap-3">
                <Avatar user={f.patient} size="sm" />
                <div className="flex-1 min-w-0 text-sm">
                  <p className="text-slate-200">
                    <Link href={`/patients/${f.patientId}`} className="font-semibold hover:text-emerald-400">
                      {fullName(f.patient)}
                    </Link>{' '}
                    n&apos;aime pas{' '}
                    <Link href={`/recipes/${f.recipe.id}`} className="text-slate-100 underline decoration-slate-600 hover:text-emerald-400">
                      {f.recipe.name}
                    </Link>
                  </p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {f.dislikedFoods.map((d) => (
                      <span key={d.id} className="text-xs rounded-full px-2 py-0.5 bg-rose-500/15 border border-rose-500/40 text-rose-300">
                        {d.name}
                      </span>
                    ))}
                  </div>
                  {f.comment && <p className="text-xs text-slate-400 italic mt-1.5">« {f.comment} »</p>}
                  <p className="text-xs text-slate-500 mt-1">{new Date(f.updatedAt).toLocaleString('fr-FR')}</p>
                </div>
                <button
                  onClick={() => dismiss(f.id)}
                  className="p-1.5 text-slate-500 hover:text-emerald-400 hover:bg-emerald-500/10 rounded-lg"
                  aria-label="Écarter sans envoyer de recette"
                  title="Écarter sans envoyer de recette"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
              {openId === f.id ? (
                <ReplacementPicker feedback={f} onClose={() => setOpenId(null)} onSent={load} />
              ) : (
                <button onClick={() => setOpenId(f.id)} className="text-xs text-emerald-400 hover:underline">
                  Lui proposer une autre recette
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// Recettes de Clara classées par le serveur : sans aliment non aimé, même catégorie, pas encore envoyées d'abord
function ReplacementPicker({ feedback, onClose, onSent }: { feedback: DietitianRecipeFeedback; onClose: () => void; onSent: () => void }) {
  const [suggestions, setSuggestions] = useState<FeedbackSuggestion[] | null>(null);
  const [content, setContent] = useState('');
  const [sendingId, setSendingId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<FeedbackSuggestion[]>(`/api/recipe-feedback/${feedback.id}/suggestions`)
      .then(setSuggestions)
      .catch((err) => toast.error(err.message));
  }, [feedback.id]);

  const send = async (recipeId: string) => {
    setSendingId(recipeId);
    try {
      await apiFetch(`/api/recipe-feedback/${feedback.id}/replace`, { method: 'POST', body: { recipeId, content } });
      toast.success(`Recette envoyée à ${feedback.patient.firstName}`);
      onSent();
    } catch (err: any) {
      toast.error(err.message);
      setSendingId(null);
    }
  };

  return (
    <div className="border-t border-slate-800 pt-2 space-y-2">
      <div className="flex items-center gap-2">
        <input
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={2000}
          placeholder="Message joint (facultatif, sinon message automatique)"
          className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-100 focus:border-emerald-500 outline-none"
        />
        <button onClick={onClose} className="text-slate-500 hover:text-slate-200" aria-label="Fermer">
          <X className="w-4 h-4" />
        </button>
      </div>
      {!suggestions ? (
        <SkeletonBlock><SkeletonRows rows={3} action={false} /></SkeletonBlock>
      ) : suggestions.length === 0 ? (
        <p className="text-xs text-slate-500">
          Aucune autre recette.{' '}
          <Link href="/recipes/create" className="text-emerald-400 hover:underline">
            En créer une
          </Link>
        </p>
      ) : (
        <ul className="max-h-64 overflow-y-auto space-y-1">
          {suggestions.map(({ recipe, conflicts, sameCategory, alreadySent }) => {
            const exact = conflicts.filter((c) => c.exact);
            const close = conflicts.filter((c) => !c.exact);
            return (
              <li key={recipe.id}>
                <button
                  onClick={() => send(recipe.id)}
                  disabled={sendingId !== null}
                  className="w-full text-left hover:bg-slate-800 rounded-lg px-2.5 py-1.5 flex items-start gap-2 disabled:opacity-50"
                >
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm text-slate-200 truncate">{recipe.name}</span>
                    <span className="block text-xs text-slate-500">
                      {RECIPE_CATEGORY_LABELS[recipe.category]}
                      {!sameCategory && ' (autre catégorie)'}
                      {alreadySent && ' · déjà envoyée'}
                    </span>
                    {exact.length > 0 && <span className="block text-xs text-rose-400">Contient : {exact.map((c) => c.name).join(', ')}</span>}
                    {close.length > 0 && <span className="block text-xs text-amber-400">À vérifier : {close.map((c) => c.name).join(', ')}</span>}
                  </span>
                  {sendingId === recipe.id ? <Loader2 className="w-4 h-4 animate-spin text-emerald-400 shrink-0" /> : <Send className="w-4 h-4 text-slate-500 shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
