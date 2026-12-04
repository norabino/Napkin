'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { ArrowLeft, Loader2, MessagesSquare } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useSocketEvent } from '@/lib/socket';
import type { Conversation } from '@/lib/types';
import Avatar from '@/components/Avatar';
import ChatThread, { fullName } from '@/components/ChatThread';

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
