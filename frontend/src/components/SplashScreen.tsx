// Écran de lancement : rendu côté serveur, caché par défaut, montré par la classe `splash` sur <html>
// (posée par SPLASH_BOOT_SCRIPT avant le premier affichage). Les animations sont en CSS (globals.css,
// section « Écran de lancement ») : elles démarrent avant même que React soit chargé.
// Même dessin que components/Logo.tsx, découpé en pièces animées.
import { LOGO_VIEWBOX } from './Logo';

export default function SplashScreen() {
  return (
    <div id="splash" aria-hidden="true">
      <div className="splash-mark">
        <svg viewBox={LOGO_VIEWBOX} className="splash-logo">
          {/* Grains du fond puis de devant, un par un */}
          <circle className="sp-grain" style={{ animationDelay: '0s' }} cx="735" cy="635" r="55" fill="#a51f4b" />
          <circle className="sp-grain" style={{ animationDelay: '0.13s' }} cx="690" cy="722" r="64" fill="#a51f4b" />
          <circle className="sp-grain" style={{ animationDelay: '0.26s' }} cx="612" cy="758" r="70" fill="#b0224f" />
          <circle className="sp-grain" style={{ animationDelay: '0.42s' }} cx="535" cy="606" r="72" fill="#c8234f" stroke="#9c1c45" strokeWidth="5" />
          <circle className="sp-grain" style={{ animationDelay: '0.58s' }} cx="560" cy="712" r="72" fill="#c8234f" stroke="#9c1c45" strokeWidth="5" />
          <circle className="sp-grain" style={{ animationDelay: '0.74s' }} cx="660" cy="664" r="68" fill="#c8234f" stroke="#9c1c45" strokeWidth="5" />
          {/* Reflets */}
          <g className="sp-shine">
            <ellipse cx="522" cy="610" rx="34" ry="29" transform="rotate(-35 522 610)" fill="#e04866" />
            <ellipse cx="632" cy="638" rx="34" ry="31" transform="rotate(-35 632 638)" fill="#e04866" />
            <ellipse cx="560" cy="728" rx="32" ry="34" transform="rotate(-35 560 728)" fill="#e04866" />
          </g>
          {/* La tige pousse, puis les feuilles se déplient depuis leur base */}
          <path className="sp-stem" pathLength={1} d="M652 585 C650 505 680 452 724 416" fill="none" stroke="#5aa748" strokeWidth="26" strokeLinecap="round" />
          <path className="sp-leaf sp-leaf-left" d="M487 443 C560 438 630 455 645 520 C653 555 656 590 656 590 C580 576 505 540 487 443 Z" fill="#6dbd4f" />
          <path className="sp-leaf sp-leaf-right" d="M822 466 C760 465 690 500 660 590 C742 590 815 556 822 466 Z" fill="#3e8c39" />
        </svg>
        <span className="splash-name">Napkin</span>
      </div>
    </div>
  );
}
