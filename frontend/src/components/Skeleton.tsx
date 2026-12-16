// Écrans squelettes (skeleton screens) : pendant un chargement, la page montre la forme de son contenu
// (blocs gris qui scintillent) plutôt qu'un rond qui tourne. Le scintillement est en CSS (`.skeleton`,
// globals.css) et suit le thème (rampe slate) ; il s'arrête avec « animations réduites ».
// Briques : Bone (un bloc), SkeletonSection (un encart), SkeletonRows (liste), SkeletonPage (page entière).
// Puis un squelette par type de page, au plus près de sa vraie mise en page.
import type { CSSProperties, ReactNode } from 'react';

// Un bloc gris
export function Bone({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <div aria-hidden="true" className={`skeleton ${className}`} style={style} />;
}

// Annonce le chargement aux lecteurs d'écran (une seule fois par squelette de page)
function Busy({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={className}>
      <span className="sr-only">Chargement…</span>
      {children}
    </div>
  );
}

// Quelques lignes de texte, la dernière plus courte
export function SkeletonText({ lines = 3, className = '' }: { lines?: number; className?: string }) {
  return (
    <div className={`space-y-2 ${className}`}>
      {Array.from({ length: lines }, (_, i) => (
        <Bone key={i} className={`h-3 ${i === lines - 1 && lines > 1 ? 'w-3/5' : 'w-full'}`} />
      ))}
    </div>
  );
}

// Titre d'encart (icône + intitulé)
export function SkeletonHeading({ className = 'w-48' }: { className?: string }) {
  return (
    <div className="flex items-center gap-2">
      <Bone className="h-5 w-5 rounded-full" />
      <Bone className={`h-5 ${className}`} />
    </div>
  );
}

// Un encart comme ceux de l'appli (même papier grâce à `section.border`)
export function SkeletonSection({ children, className = '', title = true }: { children?: ReactNode; className?: string; title?: boolean | string }) {
  return (
    <section className={`bg-slate-900 p-5 rounded-xl border border-slate-800 space-y-4 ${className}`}>
      {title && <SkeletonHeading className={typeof title === 'string' ? title : 'w-48'} />}
      {children ?? <SkeletonText />}
    </section>
  );
}

// Liste de lignes (pastille ronde facultative, deux lignes de texte, petit bloc à droite)
export function SkeletonRows({ rows = 4, avatar = false, action = true, className = 'space-y-2' }: { rows?: number; avatar?: boolean; action?: boolean; className?: string }) {
  return (
    <ul className={className}>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-3 bg-slate-950 border border-slate-800 rounded-lg p-3">
          {avatar && <Bone className="h-10 w-10 rounded-full shrink-0" />}
          <div className="flex-1 min-w-0 space-y-2">
            <Bone className={`h-3.5 ${['w-2/5', 'w-1/2', 'w-1/3', 'w-3/5'][i % 4]}`} />
            <Bone className={`h-3 ${['w-3/5', 'w-2/5', 'w-1/2', 'w-1/3'][i % 4]}`} />
          </div>
          {action && <Bone className="h-8 w-20 shrink-0" />}
        </li>
      ))}
    </ul>
  );
}

// Grand tableau (lignes × colonnes)
export function SkeletonTable({ rows = 6, cols = 5, className = '' }: { rows?: number; cols?: number; className?: string }) {
  return (
    <div className={`space-y-2 ${className}`}>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {Array.from({ length: cols }, (_, i) => (
          <Bone key={i} className="h-4" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }, (_, c) => (
            <Bone key={c} className="h-9 opacity-80" />
          ))}
        </div>
      ))}
    </div>
  );
}

// Petites cartes de chiffres (Progression, Chiffre d'affaires…)
export function SkeletonStats({ count = 4, className = 'grid grid-cols-2 md:grid-cols-4 gap-3' }: { count?: number; className?: string }) {
  return (
    <div className={className}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <Bone className="h-3 w-1/2" />
          <Bone className="h-7 w-2/3" />
          <Bone className="h-2.5 w-3/4" />
        </div>
      ))}
    </div>
  );
}

// Courbe ou graphique
export function SkeletonChart({ className = 'h-64' }: { className?: string }) {
  return (
    <div className={`flex items-end gap-2 ${className}`}>
      {[45, 60, 35, 75, 55, 85, 65, 50, 70, 90, 60, 80].map((h, i) => (
        <div key={i} className="flex-1" style={{ height: `${h}%` }}>
          <Bone className="h-full w-full rounded-b-none" />
        </div>
      ))}
    </div>
  );
}

// Titre de page (h1 avec icône)
export function SkeletonTitle({ className = 'w-56', children }: { className?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <Bone className="h-7 w-7 rounded-full" />
        <Bone className={`h-7 ${className}`} />
      </div>
      {children}
    </div>
  );
}

// Page générique : titre + encarts
export function SkeletonPage({ children, title = true, className = 'pb-10 space-y-5' }: { children?: ReactNode; title?: boolean; className?: string }) {
  return (
    <Busy className={`w-full px-4 md:px-8 ${className}`}>
      {title && <SkeletonTitle />}
      {children ?? (
        <SkeletonSection>
          <SkeletonRows />
        </SkeletonSection>
      )}
    </Busy>
  );
}

// Bloc de chargement à l'intérieur d'un encart déjà affiché (annoncé aux lecteurs d'écran)
export function SkeletonBlock({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <Busy className={className}>{children}</Busy>;
}

/* ---------- Squelettes de pages ---------- */

// Accueil du patient (Synthèse du jour) : calories, 4 macros, camembert, activités | journal du jour
export function JournalSkeleton() {
  return (
    <SkeletonPage title={false} className="pb-10 space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <Bone className="h-7 w-48" />
        <Bone className="h-11 w-40 rounded-xl" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start">
        <div className="space-y-6 min-w-0">
          <div className="space-y-2 sm:space-y-3">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex justify-between">
                <Bone className="h-4 w-24" />
                <Bone className="h-4 w-28" />
              </div>
              <Bone className="h-8 w-40" />
              <Bone className="h-3 w-full rounded-full" />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-2.5">
                  <Bone className="h-3 w-16" />
                  <Bone className="h-6 w-20" />
                  <Bone className="h-1.5 w-full rounded-full" />
                </div>
              ))}
            </div>
          </div>
          <SkeletonSection title="w-44">
            <Bone className="h-3 w-4/5" />
            <div className="w-full max-w-md aspect-square mx-auto">
              <Bone className="h-full w-full rounded-full" />
            </div>
            <div className="flex justify-center gap-4">
              <Bone className="h-3 w-20" />
              <Bone className="h-3 w-20" />
              <Bone className="h-3 w-20" />
            </div>
          </SkeletonSection>
          <SkeletonSection title="w-40">
            <SkeletonRows rows={2} />
          </SkeletonSection>
        </div>
        <div className="space-y-6 min-w-0">
          <SkeletonSection title="w-52">
            {Array.from({ length: 3 }, (_, m) => (
              <div key={m} className="space-y-2">
                <div className="flex justify-between">
                  <Bone className="h-4 w-28" />
                  <Bone className="h-4 w-16" />
                </div>
                <SkeletonRows rows={m === 1 ? 3 : 2} action={false} />
              </div>
            ))}
          </SkeletonSection>
        </div>
      </div>
    </SkeletonPage>
  );
}

// Liste des patients (Clara) : recherche + grille de lignes avec photo
export function PatientsSkeleton() {
  return (
    <SkeletonPage>
      <Bone className="h-11 w-full rounded-lg" />
      <SkeletonSection title="w-40">
        <SkeletonRows rows={6} avatar action={false} className="grid gap-2 lg:grid-cols-2 2xl:grid-cols-3" />
      </SkeletonSection>
    </SkeletonPage>
  );
}

// Fiche patient (Clara) : profil, barre de sous-onglets, contenu
export function PatientFileSkeleton() {
  return (
    <SkeletonPage title={false} className="py-6 space-y-6">
      <div className="space-y-3">
        <Bone className="h-4 w-20" />
        <div className="flex items-center gap-4">
          <Bone className="h-16 w-16 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <Bone className="h-7 w-56" />
            <Bone className="h-3.5 w-72 max-w-full" />
            <div className="flex gap-1.5">
              <Bone className="h-5 w-20 rounded-full" />
              <Bone className="h-5 w-24 rounded-full" />
            </div>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {[28, 16, 24, 28, 36, 28, 20, 28, 20, 24, 16].map((w, i) => (
          <Bone key={i} className="h-9 rounded-lg" style={{ width: `${w * 0.25}rem` }} />
        ))}
      </div>
      <PatientPanelSkeleton />
    </SkeletonPage>
  );
}

// Contenu d'un sous-onglet de la fiche (journal du jour)
export function PatientPanelSkeleton() {
  return (
    <div className="grid gap-6 xl:grid-cols-2 items-start">
      <SkeletonSection title="w-52">
        <SkeletonTable rows={5} cols={4} />
      </SkeletonSection>
      <SkeletonSection title="w-44">
        <SkeletonRows rows={3} />
      </SkeletonSection>
    </div>
  );
}

// Recettes : recherche, filtres, vignettes (photo 4:3 + nom)
export function RecipesSkeleton({ gallery = false }: { gallery?: boolean }) {
  return (
    <SkeletonPage>
      <div className="flex flex-wrap gap-2">
        <Bone className="h-10 flex-1 min-w-[12rem] rounded-lg" />
        <Bone className="h-10 w-28 rounded-lg" />
      </div>
      {gallery ? (
        // Patient : galerie circulaire plein écran
        <div className="flex items-center justify-center gap-4 h-[60vh] overflow-hidden">
          <Bone className="hidden md:block h-3/5 w-1/5 rounded-2xl" />
          <Bone className="h-4/5 w-3/4 md:w-2/5 rounded-2xl" />
          <Bone className="hidden md:block h-3/5 w-1/5 rounded-2xl" />
        </div>
      ) : (
        <RecipeCardsSkeleton />
      )}
    </SkeletonPage>
  );
}

export function RecipeCardsSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <Bone className="aspect-[4/3] w-full rounded-none" />
          <div className="p-4 space-y-2.5">
            <Bone className="h-4 w-3/4" />
            <Bone className="h-3 w-1/2" />
            <div className="flex gap-1.5 pt-1">
              <Bone className="h-5 w-14 rounded-full" />
              <Bone className="h-5 w-16 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// Vue détaillée d'une recette : photo, ingrédients | étapes
export function RecipeDetailSkeleton() {
  return (
    <SkeletonPage title={false}>
      <Bone className="h-4 w-36" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start">
        <div className="space-y-4">
          <Bone className="aspect-[4/3] w-full rounded-xl" />
          <Bone className="h-8 w-3/4" />
          <div className="flex gap-2">
            <Bone className="h-9 w-40" />
            <Bone className="h-9 w-28" />
          </div>
        </div>
        <div className="space-y-6">
          <SkeletonSection title="w-32">
            <SkeletonRows rows={5} action={false} />
          </SkeletonSection>
          <SkeletonSection title="w-24">
            <SkeletonText lines={5} />
          </SkeletonSection>
        </div>
      </div>
    </SkeletonPage>
  );
}

// Discussions : liste des conversations (Clara) + fil
export function MessagesSkeleton({ list = true }: { list?: boolean }) {
  return (
    <SkeletonPage>
      <div className={`grid gap-4 items-start ${list ? 'md:grid-cols-[18rem_minmax(0,1fr)]' : ''}`}>
        {list && (
          <SkeletonSection title={false} className="hidden md:block">
            <SkeletonRows rows={6} avatar action={false} />
          </SkeletonSection>
        )}
        <section className="bg-slate-900 rounded-xl border border-slate-800 h-[70vh] flex flex-col">
          <div className="flex items-center gap-3 p-4 border-b border-slate-800">
            <Bone className="h-10 w-10 rounded-full" />
            <Bone className="h-4 w-40" />
          </div>
          <ChatBubblesSkeleton className="flex-1 p-4" />
          <div className="p-3 border-t border-slate-800">
            <Bone className="h-11 w-full rounded-lg" />
          </div>
        </section>
      </div>
    </SkeletonPage>
  );
}

// Bulles d'un fil de discussion
export function ChatBubblesSkeleton({ className = '' }: { className?: string }) {
  return (
    <SkeletonBlock className={`space-y-3 ${className}`}>
      {[
        ['start', 'w-3/5 h-12'],
        ['end', 'w-2/5 h-9'],
        ['start', 'w-1/2 h-16'],
        ['end', 'w-3/5 h-12'],
        ['start', 'w-1/3 h-9'],
      ].map(([side, size], i) => (
        <div key={i} className={`flex ${side === 'end' ? 'justify-end' : 'justify-start'}`}>
          <Bone className={`${size} rounded-2xl`} />
        </div>
      ))}
    </SkeletonBlock>
  );
}

// Calendrier hebdomadaire (Historique) : en-têtes des 7 jours, lignes repas
export function WeekCalendarSkeleton() {
  return (
    <SkeletonBlock className="overflow-hidden">
      <div className="grid gap-1.5 min-w-[46rem] md:min-w-0" style={{ gridTemplateColumns: '6.5rem repeat(7, minmax(0, 1fr))' }}>
        <div />
        {Array.from({ length: 7 }, (_, i) => (
          <Bone key={i} className="h-12" />
        ))}
        {Array.from({ length: 6 }, (_, r) => (
          <div key={r} className="contents">
            <Bone className={`h-4 w-20 self-center ${r > 3 ? 'opacity-70' : ''}`} />
            {Array.from({ length: 7 }, (_, c) => (
              <Bone key={c} className={`${r > 3 ? 'h-8' : 'h-20'} opacity-80`} />
            ))}
          </div>
        ))}
      </div>
    </SkeletonBlock>
  );
}

// Planning : jours dépliables
export function PlanningSkeleton() {
  return (
    <SkeletonBlock className="space-y-3">
      <div className="flex justify-between gap-2">
        <Bone className="h-9 w-48" />
        <Bone className="h-9 w-32" />
      </div>
      {Array.from({ length: 7 }, (_, i) => (
        <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex justify-between">
            <Bone className="h-4 w-36" />
            <Bone className="h-4 w-16" />
          </div>
          {i === 0 && <SkeletonRows rows={3} action={false} />}
        </div>
      ))}
    </SkeletonBlock>
  );
}

// Liste de courses : rayons et cases à cocher
export function ShoppingSkeleton() {
  return (
    <SkeletonPage>
      <div className="flex flex-wrap gap-2">
        <Bone className="h-10 w-36 rounded-lg" />
        <Bone className="h-10 w-36 rounded-lg" />
        <Bone className="h-10 flex-1 min-w-[12rem] rounded-lg" />
      </div>
      <div className="grid gap-5 xl:grid-cols-2 items-start">
        {Array.from({ length: 2 }, (_, s) => (
          <SkeletonSection key={s} title="w-32">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex items-center gap-3">
                <Bone className="h-5 w-5 rounded-md shrink-0" />
                <Bone className={`h-4 ${['w-1/2', 'w-1/3', 'w-2/5', 'w-3/5'][i]}`} />
                <Bone className="h-4 w-12 ml-auto" />
              </div>
            ))}
          </SkeletonSection>
        ))}
      </div>
    </SkeletonPage>
  );
}

// Progression : chiffres, courbe, pesées
export function ProgressSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonStats />
      <SkeletonSection title="w-40">
        <SkeletonChart />
      </SkeletonSection>
      <SkeletonSection title="w-32">
        <SkeletonRows rows={3} />
      </SkeletonSection>
    </SkeletonPage>
  );
}

// Chiffre d'affaires : trimestres, courbe, livre des recettes
export function RevenueSkeleton() {
  return (
    <SkeletonPage>
      <SkeletonStats />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] items-start">
        <SkeletonSection title="w-44">
          <SkeletonChart className="h-72" />
        </SkeletonSection>
        <SkeletonSection title="w-48">
          <Bone className="h-10 w-full rounded-lg" />
          <Bone className="h-10 w-full rounded-lg" />
          <Bone className="h-10 w-40 rounded-lg" />
        </SkeletonSection>
      </div>
    </SkeletonPage>
  );
}

// Facturation (Clara) : onglets + liste de factures
export function BillingSkeleton() {
  return (
    <SkeletonPage>
      <div className="flex flex-wrap gap-2">
        <Bone className="h-10 w-28 rounded-lg" />
        <Bone className="h-10 w-24 rounded-lg" />
        <Bone className="h-10 w-28 rounded-lg" />
      </div>
      <InvoicesSkeleton />
    </SkeletonPage>
  );
}

// Liste de factures (Facturation, fiche patient, Mes factures)
export function InvoicesSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <SkeletonBlock>
      <SkeletonSection title="w-36">
        <SkeletonRows rows={rows} />
      </SkeletonSection>
    </SkeletonBlock>
  );
}

// Tableau de ration (Clara)
export function RationSkeleton() {
  return (
    <SkeletonBlock className="space-y-5">
      <div className="grid gap-5 2xl:grid-cols-[minmax(0,3fr)_minmax(0,1fr)] items-start">
        <SkeletonSection title="w-56">
          <SkeletonTable rows={10} cols={9} />
        </SkeletonSection>
        <SkeletonSection title="w-24">
          <SkeletonText lines={6} />
        </SkeletonSection>
      </div>
    </SkeletonBlock>
  );
}

// Accueil de Clara (Espace Diététicienne) : notifications, patients en attente | recettes non aimées, emploi du temps
export function DashboardSkeleton() {
  return (
    <SkeletonPage title={false} className="py-6 space-y-6">
      <div className="mb-8">
        <SkeletonTitle className="w-64" />
      </div>
      <div className="grid gap-6 xl:grid-cols-2 items-start">
        <div className="space-y-6 min-w-0">
          <SkeletonSection title="w-36">
            <SkeletonRows rows={3} action={false} />
          </SkeletonSection>
          <SkeletonSection title="w-72">
            <SkeletonRows rows={2} avatar />
          </SkeletonSection>
        </div>
        <div className="space-y-6 min-w-0">
          <SkeletonSection title="w-44">
            <SkeletonRows rows={4} action={false} />
          </SkeletonSection>
          <SkeletonSection title="w-48">
            <SkeletonRows rows={2} />
          </SkeletonSection>
          <SkeletonSection title="w-44">
            <SkeletonRows rows={3} avatar action={false} />
          </SkeletonSection>
        </div>
      </div>
    </SkeletonPage>
  );
}
