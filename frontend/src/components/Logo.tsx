// Logo de Napkin : la framboise minimale (logo/Minimal Raspberry Berry Icon.png), redessinée en SVG.
// Couleurs fixes (identité de l'appli), indépendantes du thème. Même dessin que app/icon.svg (favicon).

export const LOGO_VIEWBOX = '417 388 450 450';

export function LogoShapes() {
  return (
    <>
      {/* Grains du fond, plus sombres */}
      <circle cx="735" cy="635" r="55" fill="#a51f4b" />
      <circle cx="690" cy="722" r="64" fill="#a51f4b" />
      <circle cx="612" cy="758" r="70" fill="#b0224f" />
      {/* Grains de devant */}
      <circle cx="535" cy="606" r="72" fill="#c8234f" stroke="#9c1c45" strokeWidth="5" />
      <circle cx="560" cy="712" r="72" fill="#c8234f" stroke="#9c1c45" strokeWidth="5" />
      <circle cx="660" cy="664" r="68" fill="#c8234f" stroke="#9c1c45" strokeWidth="5" />
      {/* Reflets */}
      <ellipse cx="522" cy="610" rx="34" ry="29" transform="rotate(-35 522 610)" fill="#e04866" />
      <ellipse cx="632" cy="638" rx="34" ry="31" transform="rotate(-35 632 638)" fill="#e04866" />
      <ellipse cx="560" cy="728" rx="32" ry="34" transform="rotate(-35 560 728)" fill="#e04866" />
      {/* Feuilles et tige */}
      <path d="M652 585 C650 505 680 452 724 416" fill="none" stroke="#5aa748" strokeWidth="26" strokeLinecap="round" />
      <path d="M487 443 C560 438 630 455 645 520 C653 555 656 590 656 590 C580 576 505 540 487 443 Z" fill="#6dbd4f" />
      <path d="M822 466 C760 465 690 500 660 590 C742 590 815 556 822 466 Z" fill="#3e8c39" />
    </>
  );
}

// Sans size : taille donnée par className (ex. h-[1em] w-[1em]).
export default function Logo({ size, className = '', title }: { size?: number; className?: string; title?: string }) {
  return (
    <svg
      viewBox={LOGO_VIEWBOX}
      width={size}
      height={size}
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <LogoShapes />
    </svg>
  );
}
