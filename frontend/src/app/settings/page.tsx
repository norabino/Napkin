'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { AlertTriangle, Check, KeyRound, Loader2, Mail, Moon, Palette, RotateCcw, Settings, Sun, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { clearSession, getSession, updateSessionUser, useSession } from '@/lib/session';
import { disconnectSharedSocket } from '@/lib/socket';
import {
  DEFAULT_THEME,
  THEME_LABELS,
  THEME_PRESETS,
  applyTheme,
  colorsReadable,
  normalizeTheme,
  sameColors,
  switchMode,
  type ThemeColorKey,
  type ThemeColors,
  type ThemeMode,
} from '@/lib/theme';
import type { User } from '@/lib/types';

// Paramètres du compte (menu du compte, en haut à droite) : adresse email, couleurs du thème,
// suppression du compte (patient uniquement, RGPD).

const card = 'bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4';
const input =
  'w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 outline-none';
const primary = 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg px-3 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50';
const secondary =
  'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg px-3 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50';

export default function SettingsPage() {
  const router = useRouter();
  const { session, ready } = useSession();

  useEffect(() => {
    if (ready && !session) router.replace('/login');
  }, [ready, session, router]);

  if (!session) return null;
  const user = session.user;

  return (
    <div className="max-w-3xl mx-auto px-4 pb-10 space-y-5">
      <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
        <Settings className="w-6 h-6 text-emerald-400" /> Paramètres
      </h1>
      <EmailSection user={user} />
      <PasswordSection />
      <ThemeSection user={user} />
      {user.role === 'PATIENT' && <DeleteAccountSection />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Adresse email (confirmée par le mot de passe actuel)
// ---------------------------------------------------------------------------
function EmailSection({ user }: { user: User }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { user: fresh } = await apiFetch<{ user: User }>('/api/auth/me/email', { method: 'PUT', body: { email, password } });
      updateSessionUser(fresh);
      setEmail('');
      setPassword('');
      toast.success('Adresse email modifiée');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={card}>
      <div>
        <h2 className="font-semibold text-slate-100 flex items-center gap-2">
          <Mail className="w-4 h-4 text-emerald-400" /> Adresse email
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Adresse actuelle : <span className="text-slate-100 break-all">{user.email}</span>. Elle sert à vous connecter
          {user.role === 'PATIENT' ? ' et à recevoir vos factures' : ''}.
        </p>
      </div>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-slate-400 space-y-1">
          <span className="block">Nouvelle adresse</span>
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
        </label>
        <label className="text-xs text-slate-400 space-y-1">
          <span className="block">Mot de passe actuel</span>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={input}
          />
        </label>
        <div className="sm:col-span-2 flex justify-end">
          <button className={primary} disabled={busy || !email.trim() || !password}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Modifier l&apos;adresse
          </button>
        </div>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Mot de passe (actuel + nouveau, saisi deux fois)
// ---------------------------------------------------------------------------
function PasswordSection() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const mismatch = confirm !== '' && next !== confirm;
  const tooShort = next !== '' && next.length < 8;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/auth/me/password', { method: 'PUT', body: { currentPassword: current, newPassword: next } });
      setCurrent('');
      setNext('');
      setConfirm('');
      toast.success('Mot de passe modifié');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={card}>
      <h2 className="font-semibold text-slate-100 flex items-center gap-2">
        <KeyRound className="w-4 h-4 text-emerald-400" /> Mot de passe
      </h2>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs text-slate-400 space-y-1">
          <span className="block">Mot de passe actuel</span>
          <input type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} className={input} />
        </label>
        <label className="text-xs text-slate-400 space-y-1">
          <span className="block">Nouveau mot de passe</span>
          <input type="password" required minLength={8} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={input} />
        </label>
        <label className="text-xs text-slate-400 space-y-1">
          <span className="block">Confirmer le nouveau</span>
          <input type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} />
        </label>
        <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-amber-400">
            {tooShort ? '8 caractères minimum.' : mismatch ? 'Les deux saisies ne correspondent pas.' : ''}
          </p>
          <button className={primary} disabled={busy || !current || next.length < 8 || next !== confirm}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Modifier le mot de passe
          </button>
        </div>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Couleurs du thème : aperçu en direct, enregistrées sur le compte
// ---------------------------------------------------------------------------
// Mode clair / sombre choisi à la main ; chaque palette existe dans les deux modes
function ThemeSection({ user }: { user: User }) {
  const saved = normalizeTheme(user.themeColors) ?? DEFAULT_THEME;
  const [colors, setColors] = useState<ThemeColors>(saved);
  const [busy, setBusy] = useState(false);

  // La palette par défaut = variables de theme.css telles quelles (null), pas leur version dérivée
  const asSaved = (c: ThemeColors) => (sameColors(c, DEFAULT_THEME) ? null : c);
  // Aperçu en direct ; en quittant la page sans enregistrer, on revient au thème du compte
  useEffect(() => applyTheme(sameColors(colors, DEFAULT_THEME) ? null : colors), [colors]);
  useEffect(() => () => applyTheme(getSession()?.user.themeColors ?? null), []);

  const readable = colorsReadable(colors);
  const dirty = !sameColors(colors, saved);

  const save = async (value: ThemeColors | null) => {
    setBusy(true);
    try {
      const { user: fresh } = await apiFetch<{ user: User }>('/api/auth/me/theme', { method: 'PUT', body: { colors: value } });
      updateSessionUser(fresh);
      setColors(normalizeTheme(fresh.themeColors) ?? DEFAULT_THEME);
      toast.success(value ? 'Thème enregistré' : 'Thème par défaut rétabli');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={card}>
      <div>
        <h2 className="font-semibold text-slate-100 flex items-center gap-2">
          <Palette className="w-4 h-4 text-emerald-400" /> Couleurs du thème
        </h2>
        <p className="text-sm text-slate-400 mt-1">L&apos;aperçu est immédiat ; enregistrez pour retrouver ces couleurs à chaque connexion.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-slate-300">Mode</span>
        <div role="radiogroup" aria-label="Mode clair ou sombre" className="inline-flex rounded-lg border border-slate-700 p-1 gap-1">
          {(
            [
              ['dark', 'Sombre', Moon],
              ['light', 'Clair', Sun],
            ] as const
          ).map(([mode, label, Icon]) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={colors.mode === mode}
              onClick={() => setColors((c) => switchMode(c, mode as ThemeMode))}
              className={`text-sm px-3 py-1.5 rounded-md flex items-center gap-1.5 ${
                colors.mode === mode ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Palettes prêtes à l'emploi">
        {THEME_PRESETS.map((preset) => {
          const p = { name: preset.name, colors: preset[colors.mode] };
          const active = sameColors(colors, p.colors);
          return (
            <button
              key={p.name}
              type="button"
              onClick={() => setColors(p.colors)}
              aria-pressed={active}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-sm ${
                active ? 'border-emerald-500 text-slate-100' : 'border-slate-700 text-slate-300 hover:border-emerald-500'
              }`}
            >
              <span className="flex -space-x-1">
                {(['background', 'surface', 'band', 'accent', 'text'] as const).map((k) => (
                  <span key={k} className="w-4 h-4 rounded-full border border-black/30" style={{ backgroundColor: p.colors[k] }} />
                ))}
              </span>
              {p.name}
            </button>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(THEME_LABELS) as ThemeColorKey[]).map((key) => (
          <label key={key} className="flex items-center gap-3 rounded-lg border border-slate-800 p-3 cursor-pointer hover:border-slate-700">
            <input
              type="color"
              value={colors[key]}
              onChange={(e) => setColors((c) => ({ ...c, [key]: e.target.value }))}
              className="w-10 h-10 shrink-0 cursor-pointer rounded-md border border-slate-700 bg-transparent p-0.5"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-slate-100">{THEME_LABELS[key].label}</span>
              <span className="block text-xs text-slate-500">{THEME_LABELS[key].hint}</span>
            </span>
            <span className="ml-auto text-xs text-slate-500 font-mono">{colors[key]}</span>
          </label>
        ))}
      </div>

      {!readable && (
        <p className="text-sm text-amber-400 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> Texte peu lisible sur le fond ou les encarts : choisissez des couleurs plus contrastées.
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={secondary} disabled={busy || !user.themeColors} onClick={() => save(null)}>
          <RotateCcw className="w-4 h-4" /> Thème par défaut
        </button>
        {dirty && (
          <button type="button" className={secondary} disabled={busy} onClick={() => setColors(saved)}>
            Annuler
          </button>
        )}
        <button type="button" className={primary} disabled={busy || !dirty || !readable} onClick={() => save(asSaved(colors))}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Enregistrer
        </button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Suppression du compte (patient) : définitive, toutes les données sont effacées
// sauf les factures émises (obligation légale de conservation comptable)
// ---------------------------------------------------------------------------
const CONFIRM_WORD = 'SUPPRIMER';

function DeleteAccountSection() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);

  const remove = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/api/auth/me', { method: 'DELETE', body: { password } });
      disconnectSharedSocket();
      clearSession();
      toast.success('Votre compte et vos données ont été supprimés.', { duration: 8000 });
      router.replace('/login');
    } catch (err: any) {
      toast.error(err.message);
      setBusy(false);
    }
  };

  return (
    <section className={`${card} border-rose-500/30`}>
      <div>
        <h2 className="font-semibold text-rose-400 flex items-center gap-2">
          <Trash2 className="w-4 h-4" /> Supprimer mon compte
        </h2>
        <div className="text-sm text-slate-400 mt-2 space-y-2">
          <p>
            La suppression est <strong className="text-slate-200">définitive</strong>. Sont effacés : votre profil et votre photo, votre journal,
            vos pesées, activités et glycémies, votre planning et vos courses, vos recettes et produits saisis, vos discussions et rendez-vous
            avec Clara, vos documents, vos plans alimentaires et les notes de suivi vous concernant.
          </p>
          <p>
            Seules vos <strong className="text-slate-200">factures</strong> déjà émises sont conservées, avec votre nom et votre email tels
            qu&apos;ils y figurent : la loi impose de garder les pièces comptables 10 ans. Elles ne sont plus rattachées à aucun compte.
          </p>
        </div>
      </div>

      {!open ? (
        <div className="flex justify-end">
          <button type="button" onClick={() => setOpen(true)} className="rounded-lg border border-rose-500/50 px-3 py-2 text-sm text-rose-400 hover:bg-rose-500/10">
            Supprimer mon compte…
          </button>
        </div>
      ) : (
        <form onSubmit={remove} className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-slate-400 space-y-1">
            <span className="block">Mot de passe</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={input}
            />
          </label>
          <label className="text-xs text-slate-400 space-y-1">
            <span className="block">
              Tapez <span className="font-mono text-rose-400">{CONFIRM_WORD}</span> pour confirmer
            </span>
            <input value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" className={input} />
          </label>
          <div className="sm:col-span-2 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className={secondary}
              onClick={() => {
                setOpen(false);
                setPassword('');
                setWord('');
              }}
            >
              Annuler
            </button>
            <button
              className="bg-rose-500 hover:bg-rose-400 text-slate-950 font-semibold rounded-lg px-3 py-2 text-sm flex items-center gap-1.5 disabled:opacity-50"
              disabled={busy || !password || word.trim().toUpperCase() !== CONFIRM_WORD}
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />} Supprimer définitivement
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
