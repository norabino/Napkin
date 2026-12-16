'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { BookOpenCheck, CheckCheck, ChefHat, ExternalLink, FileDown, Loader2, MessagesSquare, Send, UserRound, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { notify } from '@/lib/notify';
import { useSocketEvent } from '@/lib/socket';
import type { Message, Person, Recipe, User } from '@/lib/types';
import Avatar from '@/components/Avatar';
import RecipeCard from '@/components/RecipeCard';
import Empty from '@/components/Empty';
import { openAuthFile } from '@/lib/billing';
import { rationPlanPdfPath } from '@/lib/ration';
import { ChatBubblesSkeleton, SkeletonBlock, SkeletonRows } from '@/components/Skeleton';

// Fil de discussion privé patient ↔ Clara (page Discussions, et sous-onglet « Discussions » de la fiche patient côté Clara) :
// messages, recettes partagées (Clara) à apprendre (patient), plans alimentaires envoyés, « Lu ».

export const fullName = (p: Pick<Person, 'firstName' | 'lastName'>) => `${p.firstName} ${p.lastName}`.trim();

// `embedded` : sous-onglet « Discussions » de la fiche patient (sans le lien vers la fiche)
export default function ChatThread({ me, other, embedded = false }: { me: User; other: Person; embedded?: boolean }) {
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [pickingRecipe, setPickingRecipe] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const isDietitian = me.role === 'DIETITIAN';
  const withParam = isDietitian ? `?with=${other.id}` : '';
  // Patient : recettes déjà apprises (« Voir la recette » au lieu d'« Apprendre la recette »)
  const [learned, setLearned] = useState<Set<string> | null>(null);

  useEffect(() => {
    if (isDietitian) return;
    apiFetch<Recipe[]>('/api/recipes')
      .then((recipes) => setLearned(new Set(recipes.map((r) => r.id))))
      .catch(() => setLearned(new Set()));
  }, [isDietitian]);

  const markRead = useCallback(() => {
    apiFetch('/api/messages/read', { method: 'POST', body: isDietitian ? { with: other.id } : {} }).catch(() => {});
  }, [isDietitian, other.id]);

  useEffect(() => {
    setMessages(null);
    apiFetch<{ messages: Message[] }>(`/api/messages${withParam}`)
      .then((d) => {
        setMessages(d.messages);
        markRead();
      })
      .catch((err) => toast.error(err.message));
  }, [withParam, markRead]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' });
  }, [messages?.length]);

  // Messages arrivés pendant que l'onglet était en arrière-plan : lus au retour sur l'onglet
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && markRead();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [markRead]);

  const concerns = (m: { senderId: string; receiverId: string }) => m.senderId === other.id || m.receiverId === other.id;

  useSocketEvent<Message>('new_message', (m) => {
    if (!concerns(m)) return;
    setMessages((list) => (list && !list.some((x) => x.id === m.id) ? [...list, m] : list));
    if (m.senderId === other.id && document.visibilityState === 'visible') markRead();
  });

  // L'interlocuteur a lu nos messages : affiche « Lu »
  useSocketEvent<{ readerId: string; readAt: string }>('messages_read', ({ readerId, readAt }) => {
    if (readerId !== other.id) return;
    setMessages((list) => list?.map((m) => (m.senderId === me.id && !m.readAt ? { ...m, readAt } : m)) ?? list);
  });

  // recipeId : Clara partage une recette (le texte saisi l'accompagne, facultatif)
  const send = async (e?: React.FormEvent, recipeId?: string) => {
    e?.preventDefault();
    const content = draft.trim();
    if (!content && !recipeId) return;
    setSending(true);
    try {
      const message = await apiFetch<Message>('/api/messages', {
        method: 'POST',
        body: { content, to: isDietitian ? other.id : undefined, recipeId },
      });
      setMessages((list) => (list && !list.some((x) => x.id === message.id) ? [...list, message] : list));
      setDraft('');
      setPickingRecipe(false);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSending(false);
    }
  };

  const lastMine = messages ? [...messages].reverse().find((m) => m.senderId === me.id) : undefined;

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-xl flex flex-col h-[70vh] min-h-[420px]">
      <header className="flex items-center gap-3 px-4 py-3 border-b border-slate-800">
        <Avatar user={other} size="md" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-100 truncate">{fullName(other)}</p>
          <p className="text-xs text-slate-500">{isDietitian ? 'Patient' : 'Votre diététicienne'} · discussion privée</p>
        </div>
        {isDietitian && !embedded && (
          <Link href={`/patients/${other.id}`} className="text-xs text-slate-400 hover:text-emerald-400 flex items-center gap-1">
            <UserRound className="w-4 h-4" /> Fiche
          </Link>
        )}
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        {!messages ? (
          <ChatBubblesSkeleton />
        ) : messages.length === 0 ? (
          <Empty icon={MessagesSquare} title="Aucun message" compact>
            Écrivez le premier !
          </Empty>
        ) : (
          messages.map((m, i) => {
            const mine = m.senderId === me.id;
            const day = new Date(m.createdAt).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
            const prevDay = i > 0 ? new Date(messages[i - 1]!.createdAt).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : null;
            return (
              <div key={m.id}>
                {day !== prevDay && <p className="text-center text-[11px] text-slate-500 my-3 first-letter:uppercase">{day}</p>}
                <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-line break-words ${m.recipeId ? 'w-80 space-y-2' : ''} ${
                      mine ? 'bg-emerald-600 text-white rounded-br-sm' : 'bg-slate-800 text-slate-100 rounded-bl-sm'
                    }`}
                  >
                    {m.recipe ? (
                      <RecipeCard
                        recipe={m.recipe}
                        // Patient : la recette n'est consultable qu'une fois apprise
                        actions={isDietitian ? undefined : <></>}
                        footer={
                          isDietitian ? undefined : (
                            <LearnRecipeButton
                              recipe={m.recipe}
                              learned={learned?.has(m.recipe.id) ?? false}
                              onLearned={(id) => setLearned((set) => new Set(set ?? []).add(id))}
                            />
                          )
                        }
                      />
                    ) : (
                      m.recipeId && <p className="text-xs italic opacity-80">Recette supprimée par Clara.</p>
                    )}
                    {/* Plan alimentaire envoyé par Clara (« Ration et répartition ») */}
                    {m.rationPlan && (
                      <button
                        onClick={() => openAuthFile(rationPlanPdfPath(m.rationPlan!)).catch((err) => toast.error(err.message))}
                        className={`mb-1 flex items-center gap-1.5 text-xs font-semibold underline-offset-2 hover:underline ${mine ? 'text-white' : 'text-emerald-400'}`}
                      >
                        <FileDown className="w-4 h-4" /> Ouvrir le plan alimentaire (PDF)
                      </button>
                    )}
                    {m.content}
                    <span className={`block text-[10px] mt-1 text-right ${mine ? 'text-emerald-100/80' : 'text-slate-400'}`}>
                      {new Date(m.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
                {m.id === lastMine?.id && m.readAt && (
                  <p className="text-[11px] text-slate-500 text-right mt-0.5 flex items-center justify-end gap-1">
                    <CheckCheck className="w-3 h-3" /> Lu
                  </p>
                )}
              </div>
            );
          })
        )}
        <div ref={bottom} />
      </div>

      {pickingRecipe && <RecipePicker disabled={sending} onPick={(id) => send(undefined, id)} onClose={() => setPickingRecipe(false)} />}

      <form onSubmit={send} className="border-t border-slate-800 p-3 flex gap-2 items-end">
        {isDietitian && (
          <button
            type="button"
            onClick={() => setPickingRecipe((v) => !v)}
            className={`rounded-lg p-2.5 border ${pickingRecipe ? 'border-emerald-500 text-emerald-400' : 'border-slate-700 text-slate-400 hover:text-emerald-400'}`}
            title="Partager une recette"
            aria-label="Partager une recette"
          >
            <ChefHat className="w-4 h-4" />
          </button>
        )}
        <textarea
          rows={1}
          maxLength={2000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Entrée envoie, Maj+Entrée va à la ligne
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="Votre message…"
          aria-label="Votre message"
          className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none resize-none max-h-32"
        />
        <button
          disabled={sending || !draft.trim()}
          className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg p-2.5 disabled:opacity-50"
          aria-label="Envoyer"
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </form>
    </section>
  );
}

// Choix d'une recette de Clara à partager ; le texte en cours de saisie part avec elle
function RecipePicker({ disabled, onPick, onClose }: { disabled: boolean; onPick: (recipeId: string) => void; onClose: () => void }) {
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);

  useEffect(() => {
    apiFetch<Recipe[]>('/api/recipes')
      .then(setRecipes)
      .catch((err) => toast.error(err.message));
  }, []);

  return (
    <div className="border-t border-slate-800 px-3 pt-3 max-h-56 overflow-y-auto">
      <div className="flex justify-between items-center mb-2">
        <p className="text-xs text-slate-400">Partager une recette (le message saisi l&apos;accompagne)</p>
        <button onClick={onClose} className="text-slate-500 hover:text-slate-200" aria-label="Fermer">
          <X className="w-4 h-4" />
        </button>
      </div>
      {!recipes ? (
        <SkeletonBlock><SkeletonRows rows={2} action={false} /></SkeletonBlock>
      ) : recipes.length === 0 ? (
        <p className="text-xs text-slate-500 pb-2">
          Aucune recette.{' '}
          <Link href="/recipes/create" className="text-emerald-400 hover:underline">
            En créer une
          </Link>
        </p>
      ) : (
        <ul className="space-y-1 pb-2">
          {recipes.map((r) => (
            <li key={r.id}>
              <button
                disabled={disabled}
                onClick={() => onPick(r.id)}
                className="w-full text-left text-sm text-slate-200 hover:bg-slate-800 rounded-lg px-2.5 py-1.5 flex justify-between gap-2 disabled:opacity-50"
              >
                <span className="truncate">{r.name}</span>
                <span className="text-xs text-slate-500 shrink-0">
                  {r.servings} portion{r.servings > 1 ? 's' : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// « Apprendre la recette » : la recette envoyée par Clara rejoint l'onglet Recettes du patient, qui reste dans
// la discussion (le bouton devient « Voir la recette » ; la notification ouvre la galerie centrée sur elle).
// Déjà apprise : simple lien vers la vue détaillée.
function LearnRecipeButton({ recipe, learned, onLearned }: { recipe: Recipe; learned: boolean; onLearned: (id: string) => void }) {
  const [saving, setSaving] = useState(false);
  const cls = 'w-full text-sm font-semibold rounded-lg px-3 py-2 flex items-center justify-center gap-1.5';

  if (learned) {
    return (
      <Link href={`/recipes/${recipe.id}`} className={`${cls} text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/10`}>
        <ExternalLink className="w-4 h-4" /> Voir la recette
      </Link>
    );
  }

  const learn = async () => {
    setSaving(true);
    try {
      await apiFetch(`/api/recipes/${recipe.id}/learn`, { method: 'POST' });
      notify(`« ${recipe.name} » ajoutée à vos recettes.`, { id: `learned-${recipe.id}`, icon: '✅', href: `/recipes?recipe=${recipe.id}` });
      onLearned(recipe.id);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <button onClick={learn} disabled={saving} className={`${cls} bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-60`}>
      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookOpenCheck className="w-4 h-4" />} Apprendre la recette
    </button>
  );
}
