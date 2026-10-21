'use client';

import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';

// Eau qui remplit son parent (positionné) jusqu'à `level` (0 → 1) : niveau mené par un ressort amorti
// (pas de dépassement), vagues qui se creusent pendant la montée puis se calment, bulles qui remontent.
// Inspiré du « Liquid loading animation » de ui.wensity.com. Canvas en fond, décoratif (aria-hidden) :
// la valeur est donnée en texte par le contenu posé dessus. Figée si prefers-reduced-motion.
export default function LiquidFill({ level, className }: { level: number; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const target = useRef(level);
  target.current = Math.min(Math.max(level, 0), 1);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const css = getComputedStyle(document.documentElement);
    const rgb = (name: string, fallback: string) => (css.getPropertyValue(name).trim() || fallback).split(/\s+/).join(',');
    const deep = rgb('--blue-700', '65 120 180');
    const mid = rgb('--blue-500', '110 170 230');
    const light = rgb('--blue-300', '140 190 240');

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    // Le panneau s'ouvre vide puis se remplit jusqu'au niveau du jour
    let pos = reduced ? target.current : 0;
    let vel = 0;
    let agitation = 0;
    let phase = 0;
    let last = performance.now();
    const bubbles = Array.from({ length: 14 }, () => ({ x: Math.random(), y: Math.random(), r: 1.5 + Math.random() * 3.5, s: 0.25 + Math.random() * 0.5 }));

    const surface = (x: number, top: number, amp: number, offset: number) =>
      top + Math.sin(x / 70 + phase + offset) * amp + Math.sin(x / 31 - phase * 1.6 + offset) * amp * 0.35;

    const wave = (top: number, amp: number, offset: number, fill: string | CanvasGradient) => {
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, surface(x, top, amp, offset));
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };

    let frame = 0;
    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (reduced) pos = target.current;
      else {
        // Ressort critique : ω = 4 (≈ 1 s pour atteindre le niveau)
        const k = 16;
        vel += (k * (target.current - pos) - 2 * Math.sqrt(k) * vel) * dt;
        pos += vel * dt;
        agitation += (Math.min(Math.abs(vel) * 6, 1) - agitation) * Math.min(dt * 3, 1);
        phase += dt * (1.2 + agitation * 2.5);
      }

      ctx.clearRect(0, 0, w, h);
      if (pos > 0.002) {
        const top = h * (1 - pos);
        const amp = reduced ? 0 : 4 + agitation * 14;
        const grad = ctx.createLinearGradient(0, top, 0, h);
        grad.addColorStop(0, `rgba(${mid},0.55)`);
        grad.addColorStop(1, `rgba(${deep},0.75)`);
        wave(top, amp * 0.8, 2.1, `rgba(${light},0.25)`);
        wave(top, amp, 0, grad);

        // Reflet sur la crête
        ctx.beginPath();
        for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, surface(x, top, amp, 0));
        ctx.strokeStyle = `rgba(${light},0.7)`;
        ctx.lineWidth = 2;
        ctx.stroke();

        if (!reduced) {
          for (const b of bubbles) {
            b.y -= b.s * dt * (0.4 + agitation);
            if (b.y < 0) Object.assign(b, { y: 1, x: Math.random() });
            const by = top + (h - top) * b.y;
            if (by < surface(b.x * w, top, amp, 0) + b.r * 2) continue;
            ctx.beginPath();
            ctx.arc(b.x * w, by, b.r, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${light},${0.25 + 0.35 * b.y})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className={cn('absolute inset-0 w-full h-full pointer-events-none', className)} />;
}
