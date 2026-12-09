// Écran de lancement (patients) : affiché à chaque lancement de l'appli (chargement complet de la page avec une
// session patient, ou connexion d'un patient depuis la page Connexion), le temps que l'animation de la framboise se joue ET que la page d'accueil (journal) ait chargé ses données.
// Pas de bouton pour le passer. Voir components/SplashScreen.tsx (dessin) et SplashGate.tsx (fin).

// Durée minimale d'affichage, depuis le début du chargement de la page (fin de l'animation + courte pause)
export const SPLASH_MIN_MS = 4400;
// Plafond : l'écran disparaît quoi qu'il arrive (réseau très lent, page qui ne signale rien)
export const SPLASH_MAX_MS = 10000;
// Durée du fondu de sortie (doit correspondre à .splash-out dans globals.css)
export const SPLASH_FADE_MS = 350;

const READY_EVENT = 'napkin:page-ready';

// Script inline du <head> : pose la classe `splash` sur <html> avant le premier affichage si la session
// enregistrée est celle d'un patient (clé `napkin_session` de lib/session.ts). Sans session, Clara ou compte
// en attente : pas d'écran.
export const SPLASH_BOOT_SCRIPT = `try{var s=JSON.parse(localStorage.getItem('napkin_session')||'null');if(s&&s.token&&s.user&&s.user.role==='PATIENT'&&s.user.status!=='PENDING')document.documentElement.classList.add('splash');}catch(e){}`;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, ms)));

function windowLoaded(): Promise<void> {
  return new Promise((resolve) => {
    if (document.readyState === 'complete') resolve();
    else window.addEventListener('load', () => resolve(), { once: true });
  });
}

let runId = 0;

// Retire l'écran quand l'animation est finie (SPLASH_MIN_MS depuis `start`, en ms de performance.now())
// et que la page est prête : journal chargé (markPageReady) ou, sur une autre page, fin du chargement de la fenêtre.
export function runSplash(start: number, waitForJournal: boolean) {
  const html = document.documentElement;
  const id = ++runId;
  const elapsed = performance.now() - start;
  const ready = waitForJournal ? whenPageReady() : windowLoaded();
  const done = Promise.all([wait(SPLASH_MIN_MS - elapsed), ready]);
  Promise.race([done, wait(SPLASH_MAX_MS - elapsed)]).then(async () => {
    if (id !== runId) return; // relancé entre-temps
    html.classList.add('splash-out');
    await wait(SPLASH_FADE_MS);
    if (id !== runId) return;
    html.classList.remove('splash', 'splash-out');
  });
}

// Lancement sans rechargement (connexion d'un patient) : l'écran se rejoue depuis le début
// (repasser de display: none à flex relance les animations CSS) jusqu'au chargement du journal.
export function startSplash() {
  (window as any).__napkinPageReady = false;
  const html = document.documentElement;
  html.classList.remove('splash-out');
  html.classList.add('splash');
  runSplash(performance.now(), true);
}

// Appelé par la page d'accueil du patient quand ses données sont chargées
export function markPageReady() {
  if (typeof window === 'undefined') return;
  (window as any).__napkinPageReady = true;
  window.dispatchEvent(new Event(READY_EVENT));
}

// Résout quand la page a signalé qu'elle était prête (ou tout de suite si c'est déjà fait)
export function whenPageReady(): Promise<void> {
  return new Promise((resolve) => {
    if ((window as any).__napkinPageReady) return resolve();
    window.addEventListener(READY_EVENT, () => resolve(), { once: true });
  });
}
