# NutriApp — thème « Paper cutout »

> Branche d'exploration visuelle `design/paper-cutout` · Sombre · papiers découpés

![Aperçu du thème Paper cutout](designs/paper-cutout.png)

*À gauche, l'espace diététicienne (Clara) ; à droite, le journal du patient.*

Collage de papiers sur fond navy : chaque section est une feuille posée sur une seconde feuille colorée de travers, fibres de papier, bandeau déchiré, ruban adhésif, collines et feuilles en papier, camembert en parts découpées (Bricolage Grotesque + Nunito Sans).

Seule l'apparence change : le fonctionnement est identique à `main`. Le thème tient en trois fichiers du frontend :
`src/app/theme.css` (palette et variables), `src/app/theme-style.css` (formes et effets) et `src/app/theme-fonts.ts` (polices).

## Tester ce thème

```bash
git checkout design/paper-cutout
docker compose up --build -d frontend   # seul le frontend change, la base est conservée
```

## Les autres thèmes

[Bauhaus shapes](https://github.com/norabino/appli/tree/design/bauhaus-shapes) · [Clay 3D](https://github.com/norabino/appli/tree/design/clay-3d) · [Pixel Art](https://github.com/norabino/appli/tree/design/pixel-art) · [Risograph Print](https://github.com/norabino/appli/tree/design/risograph-print) — galerie complète sur [`main`](https://github.com/norabino/appli#thèmes-visuels).

Documentation du projet : [CLAUDE.md](CLAUDE.md).
