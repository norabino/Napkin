import toast, { type ToastOptions } from 'react-hot-toast';

// Notifications à l'écran (toasts) : un toucher ouvre la page liée (href) ou ferme la notification,
// un glissement sur le côté la retire (rendu dans Providers, composant SwipeToDismiss).
// react-hot-toast ne transporte pas de données libres : le lien est gardé ici, par id de toast.
const links = new Map<string, string>();

export const toastLink = (id: string) => links.get(id);
export const forgetToastLink = (id: string) => links.delete(id);

export function notify(message: string, options: ToastOptions & { href?: string; tone?: 'info' | 'error' } = {}) {
  const { href, tone = 'info', ...rest } = options;
  const id = tone === 'error' ? toast.error(message, rest) : toast(message, rest);
  if (href) links.set(id, href);
  else links.delete(id);
  return id;
}
