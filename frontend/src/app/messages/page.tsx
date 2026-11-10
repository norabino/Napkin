'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { ArrowLeft, BookOpenCheck, CheckCheck, ChefHat, ExternalLink, FileDown, Loader2, MessagesSquare, Send, UserRound, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useSocketEvent } from '@/lib/socket';
import type { Conversation, Message, Person, Recipe, User } from '@/lib/types';
import Avatar from '@/components/Avatar';
import RecipeCard from '@/components/RecipeCard';
import Empty from '@/components/Empty';
import { openAuthFile } from '@/lib/billing';
import { rationPlanPdfPath } from '@/lib/ration';

// Discussions privées patient ↔ Clara, avec les rendez-vous à côté du fil.
// Clara : liste de ses patients à gauche (?with=<id> pour en ouvrir un) ; patient : directement sa discussion avec Clara.
export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center p-12">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
        </div>
      }
    >
      <Messages />
    </Suspense>
  );
}

const fullName = (p: Pick<Person, 'firstName' | 'lastName'>) => `${p.firstName} ${p.lastName}`.trim();

function Messages() {
  const router = useRouter();
  const params = useSearchParams();
  const { session, ready } = useSession();
  const [conversations, setConversations] = useState<Conversation[] | null>(null);

  useEffect(() => {
    if (ready && !session) router.replace('/login');
  }, [ready, session, router]);

  const me = session?.user;
  const isDietitian = me?.role === 'DIETITIAN';

  const loadConversations = useCallback(async () => {
    try {
      setConversations(await apiFetch<Conversation[]>('/api/messages/conversations'));
    } catch (err: any) {
      toast.error(err.message);
    }
  }, []);

  useEffect(() => {
    if (me) loadConversations();
  }, [me?.id, loadConversations]); // eslint-disable-line react-hooks/exhaustive-deps

  useSocketEvent('new_message', loadConversations);
  useSocketEvent('messages_read', loadConversations);

  // Fin de prise en charge : plus d'accès aux Discussions
  if (me?.status === 'ARCHIVED') {
    return (
      <div className="max-w-xl mx-auto px-4 pb-10 text-center space-y-3">
        <MessagesSquare className="w-8 h-8 text-slate-500 mx-auto" />
        <p className="text-slate-300">Votre suivi diététique est terminé : les Discussions ne sont plus disponibles.</p>
        <p className="text-sm text-slate-500">Votre journal, votre historique et vos recettes (y compris celles reçues) restent accessibles.</p>
      </div>
    );
  }

  if (!me || !conversations) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
      </div>
    );
  }

  // Patient : une seule discussion, avec Clara
  const selectedId = isDietitian ? params.get('with') : conversations[0]?.user.id;
  const selected = conversations.find((c) => c.user.id === selectedId)?.user ?? null;

  return (
    <div className="max-w-6xl mx-auto px-4 pb-10">
      <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2 mb-4">
        <MessagesSquare className="w-6 h-6 text-emerald-400" /> Discussions
      </h1>

      <div className={`grid gap-4 ${isDietitian ? 'md:grid-cols-[240px_1fr]' : ''}`}>
        {isDietitian && (
          <ConversationList conversations={conversations} selectedId={selectedId} className={selected ? 'hidden md:block' : ''} />
        )}

        {selected ? (
          <div className="min-w-0">
            {isDietitian && (
              <Link href="/messages" className="md:hidden text-sm text-slate-400 hover:text-emerald-400 inline-flex items-center gap-1 mb-2">
                <ArrowLeft className="w-4 h-4" /> Toutes les discussions
              </Link>
            )}
            <ChatThread me={me} other={selected} />
          </div>
        ) : (
          <div className="hidden md:flex bg-slate-900 border border-slate-800 rounded-xl items-center justify-center text-sm text-slate-500 p-10">
            {isDietitian ? 'Choisissez un patient pour ouvrir la discussion.' : 'Discussion indisponible.'}
          </div>
        )}
      </div>
    </div>
  );
}

function ConversationList({ conversations, selectedId, className }: { conversations: Conversation[]; selectedId: string | null; className: string }) {
  if (conversations.length === 0) {
    return <p className={`text-sm text-slate-500 ${className}`}>Aucun patient suivi pour le moment.</p>;
  }
  return (
    <nav className={`bg-slate-900 border border-slate-800 rounded-xl overflow-hidden self-start ${className}`} aria-label="Patients">
      <ul className="divide-y divide-slate-800 max-h-[70vh] overflow-y-auto">
        {conversations.map((c) => (
          <li key={c.user.id}>
            <Link
              href={`/messages?with=${c.user.id}`}
              className={`flex items-center gap-3 px-3 py-3 hover:bg-slate-800/60 ${selectedId === c.user.id ? 'bg-slate-800' : ''}`}
            >
              <Avatar user={c.user} size="md" />
              <span className="flex-1 min-w-0">
                <span className={`block text-sm truncate ${c.unread ? 'font-bold text-slate-100' : 'text-slate-200'}`}>{fullName(c.user)}</span>
                <span className="block text-xs text-slate-500 truncate">{c.lastMessage ? c.lastMessage.content || (c.lastMessage.recipe ? `Recette : ${c.lastMessage.recipe.name}` : 'Recette') : 'Pas encore de message'}</span>
              </span>
              {c.unread > 0 && (
                <span className="text-xs bg-emerald-500 text-slate-950 font-bold rounded-full min-w-5 h-5 px-1.5 flex items-center justify-center" aria-label={`${c.unread} non lus`}>
                  {c.unread}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function ChatThread({ me, other }: { me: User; other: Person }) {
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
        {isDietitian && (
          <Link href={`/patients/${other.id}`} className="text-xs text-slate-400 hover:text-emerald-400 flex items-center gap-1">
            <UserRound className="w-4 h-4" /> Fiche
          </Link>
        )}
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        {!messages ? (
          <Loader2 className="w-5 h-5 animate-spin text-emerald-400 mx-auto mt-6" />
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
                        footer={isDietitian ? undefined : <LearnRecipeButton recipe={m.recipe} learned={learned?.has(m.recipe.id) ?? false} />}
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
        <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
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

// « Apprendre la recette » : la recette envoyée par Clara rejoint l'onglet Recettes du patient, qui s'ouvre
// avec la galerie centrée sur elle (/recipes?recipe=<id>). Déjà apprise : simple lien vers la vue détaillée.
function LearnRecipeButton({ recipe, learned }: { recipe: Recipe; learned: boolean }) {
  const router = useRouter();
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
      toast.success('Recette ajoutée à vos recettes');
      router.push(`/recipes?recipe=${recipe.id}`);
    } catch (err: any) {
      toast.error(err.message);
      setSaving(false);
    }
  };

  return (
    <button onClick={learn} disabled={saving} className={`${cls} bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-60`}>
      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookOpenCheck className="w-4 h-4" />} Apprendre la recette
    </button>
  );
}
