# NutriApp — thème « Clay 3D »

> Branche d'exploration visuelle `design/clay-3d` · Sombre · pâte à modeler

![Aperçu du thème Clay 3D](designs/clay-3d.png)

*À gauche, l'espace diététicienne (Clara) ; à droite, le journal du patient.*

Volumes gonflés (ombre portée douce, ombre interne, reflet) sur fond indigo-violet. Champs et jauges creusés, boutons en pastille qui s'écrasent au clic, en-tête flottant, sphères d'argile ; accents pastel menthe / corail / beurre / pervenche (Fredoka + Nunito).

Seule l'apparence change : le fonctionnement est identique à `main`. Le thème tient en trois fichiers du frontend :
`src/app/theme.css` (palette et variables), `src/app/theme-style.css` (formes et effets) et `src/app/theme-fonts.ts` (polices).

## Tester ce thème

```bash
git checkout design/clay-3d
docker compose up --build -d frontend   # seul le frontend change, la base est conservée
```

## Les autres thèmes

[Bauhaus shapes](https://github.com/norabino/appli/tree/design/bauhaus-shapes) · [Pixel Art](https://github.com/norabino/appli/tree/design/pixel-art) · [Risograph Print](https://github.com/norabino/appli/tree/design/risograph-print) · [Paper cutout](https://github.com/norabino/appli/tree/design/paper-cutout) — galerie complète sur [`main`](https://github.com/norabino/appli#thèmes-visuels).

Documentation du projet : [CLAUDE.md](CLAUDE.md).
