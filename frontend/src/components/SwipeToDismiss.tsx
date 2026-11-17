'use client';

import { useRef, useState } from 'react';

// Carte qu'on retire de l'écran en la faisant glisser sur le côté (comme les notifications iOS),
// et qu'on touche pour l'ouvrir. Le glissement se fait à la souris comme au doigt (Pointer Events).
// Un geste horizontal au-delà du seuil (ou un lancer rapide) la fait sortir puis appelle onDismiss.
const THRESHOLD = 80; // px
const FLING = 0.6; // px/ms

export default function SwipeToDismiss({
  onDismiss,
  onOpen,
  className,
  children,
  label,
}: {
  onDismiss: () => void;
  onOpen?: () => void;
  className?: string;
  children: React.ReactNode;
  label?: string;
}) {
  const start = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const moved = useRef(false);
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState<0 | 1 | -1>(0);

  const end = (x: number, t: number) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const delta = x - s.x;
    const speed = Math.abs(delta) / Math.max(t - s.t, 1);
    if (Math.abs(delta) > THRESHOLD || (Math.abs(delta) > 20 && speed > FLING)) {
      setLeaving(delta > 0 ? 1 : -1);
      window.setTimeout(onDismiss, 180);
    } else {
      setDx(0);
    }
  };

  const offset = leaving ? leaving * (typeof window === 'undefined' ? 500 : window.innerWidth) : dx;

  return (
    <div
      role={onOpen ? 'button' : undefined}
      tabIndex={onOpen ? 0 : undefined}
      aria-label={label}
      className={`${className ?? ''} touch-pan-y select-none ${onOpen ? 'cursor-pointer' : ''}`}
      style={{
        transform: `translateX(${offset}px)`,
        opacity: leaving ? 0 : 1 - Math.min(Math.abs(dx) / 300, 0.6),
        transition: start.current && !leaving ? 'none' : 'transform 180ms ease-out, opacity 180ms ease-out',
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        start.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId };
        moved.current = false;
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s || s.id !== e.pointerId) return;
        const delta = e.clientX - s.x;
        if (!moved.current && Math.abs(delta) > 8 && Math.abs(delta) > Math.abs(e.clientY - s.y)) {
          moved.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        if (moved.current) setDx(delta);
      }}
      onPointerUp={(e) => end(e.clientX, e.timeStamp)}
      onPointerCancel={() => {
        start.current = null;
        setDx(0);
      }}
      onClick={(e) => {
        // Un glissement n'est pas un toucher ; un clic sur un bouton intérieur garde son propre effet
        if (moved.current || (e.target as HTMLElement).closest('button, a')) return;
        onOpen?.();
      }}
      onKeyDown={(e) => {
        if (!onOpen) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        } else if (e.key === 'Delete' || e.key === 'Backspace' || e.key === 'Escape') {
          onDismiss();
        }
      }}
    >
      {children}
    </div>
  );
}
