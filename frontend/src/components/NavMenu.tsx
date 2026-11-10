'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Check, ChevronDown, LayoutGrid, type LucideIcon } from 'lucide-react';

export type NavMenuItem = { href: string; label: string; description: string; Icon: LucideIcon };

// Menu déroulant de la navigation (onglets secondaires : « Mon suivi » du patient, « Cabinet » de Clara).
// Le bouton affiche l'onglet ouvert s'il fait partie du menu. Clavier : ↓/↑ pour parcourir,
// Début/Fin, Échap pour fermer (le focus revient au bouton) ; clic à l'extérieur ou changement de page : fermeture.
export default function NavMenu({ label, items }: { label: string; items: NavMenuItem[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const menuId = useId();

  const current = items.find((i) => pathname.startsWith(i.href));
  const ButtonIcon = current?.Icon ?? LayoutGrid;

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const focusItem = (index: number) => links.current[(index + items.length) % items.length]?.focus();

  const openAndFocus = (index: number) => {
    setOpen(true);
    // Le menu est rendu au prochain cycle
    requestAnimationFrame(() => focusItem(index));
  };

  const onButtonKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openAndFocus(e.key === 'ArrowDown' ? 0 : items.length - 1);
    }
  };

  const onMenuKey = (e: React.KeyboardEvent) => {
    const index = links.current.findIndex((l) => l === document.activeElement);
    if (e.key === 'ArrowDown') focusItem(index + 1);
    else if (e.key === 'ArrowUp') focusItem(index - 1);
    else if (e.key === 'Home') focusItem(0);
    else if (e.key === 'End') focusItem(items.length - 1);
    else if (e.key === 'Escape') {
      setOpen(false);
      button.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
      return;
    } else return;
    e.preventDefault();
  };

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        data-active={current ? '' : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onButtonKey}
        className={`flex items-center gap-1.5 text-sm px-2 sm:px-3 py-1.5 rounded-lg transition-colors ${
          current || open ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
        }`}
      >
        <ButtonIcon className="w-4 h-4" />
        <span className="hidden md:inline">{current?.label ?? label}</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKey}
          className="absolute left-0 top-full mt-2 z-50 w-72 max-sm:fixed max-sm:inset-x-3 max-sm:top-[calc(var(--header-h,4rem)+0.25rem)] max-sm:mt-0 max-sm:w-auto origin-top-left rounded-xl border border-slate-800 bg-slate-900 p-1.5 shadow-lg motion-safe:animate-[menu-in_120ms_ease-out]"
        >
          {items.map(({ href, label: itemLabel, description, Icon }, index) => {
            const active = current?.href === href;
            return (
              <Link
                key={href}
                ref={(el) => {
                  links.current[index] = el;
                }}
                href={href}
                role="menuitem"
                aria-current={active ? 'page' : undefined}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-2.5 py-2 outline-none transition-colors hover:bg-slate-800 focus-visible:bg-slate-800 ${
                  active ? 'text-emerald-400' : 'text-slate-200'
                }`}
              >
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-lg border ${
                    active ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-slate-700 bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium">{itemLabel}</span>
                  <span className="block text-xs text-slate-500 truncate">{description}</span>
                </span>
                {active && <Check className="w-4 h-4 shrink-0" />}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
