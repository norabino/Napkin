# NutriApp — thème « Pixel Art »

> Branche d'exploration visuelle `design/pixel-art` · Sombre · jeu 16 bits

![Aperçu du thème Pixel Art](designs/pixel-art.png)

*À gauche, l'espace diététicienne (Clara) ; à droite, le journal du patient.*

Palette Sweetie 16, cadres pixel crantés, ombres en escalier, boutons biseautés, jauges en segments façon points de vie, cercles pixelisés, ciel étoilé, pomme 8×8 en CSS (Press Start 2P + Pixelify Sans).

Seule l'apparence change : le fonctionnement est identique à `main`. Le thème tient en trois fichiers du frontend :
`src/app/theme.css` (palette et variables), `src/app/theme-style.css` (formes et effets) et `src/app/theme-fonts.ts` (polices).

## Tester ce thème

```bash
git checkout design/pixel-art
docker compose up --build -d frontend   # seul le frontend change, la base est conservée
```

## Les autres thèmes

[Bauhaus shapes](https://github.com/norabino/appli/tree/design/bauhaus-shapes) · [Clay 3D](https://github.com/norabino/appli/tree/design/clay-3d) · [Risograph Print](https://github.com/norabino/appli/tree/design/risograph-print) · [Paper cutout](https://github.com/norabino/appli/tree/design/paper-cutout) — galerie complète sur [`main`](https://github.com/norabino/appli#thèmes-visuels).

Documentation du projet : [CLAUDE.md](CLAUDE.md).
