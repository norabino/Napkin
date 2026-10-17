# NutriApp — thème « Bauhaus shapes »

> Branche d'exploration visuelle `design/bauhaus-shapes` · Sombre · géométrique

![Aperçu du thème Bauhaus shapes](designs/bauhaus-shapes.png)

*À gauche, l'espace diététicienne (Clara) ; à droite, le journal du patient.*

Fond anthracite et grille de construction crème, primaires rouge / bleu / jaune, angles droits. Cadres crème à ombre portée pleine de la couleur du liseré, formes géométriques dans les coins, bandeau jaune, titres en capitales (Jost).

Seule l'apparence change : le fonctionnement est identique à `main`. Le thème tient en trois fichiers du frontend :
`src/app/theme.css` (palette et variables), `src/app/theme-style.css` (formes et effets) et `src/app/theme-fonts.ts` (polices).

## Tester ce thème

```bash
git checkout design/bauhaus-shapes
docker compose up --build -d frontend   # seul le frontend change, la base est conservée
```

## Les autres thèmes

[Clay 3D](https://github.com/norabino/appli/tree/design/clay-3d) · [Pixel Art](https://github.com/norabino/appli/tree/design/pixel-art) · [Risograph Print](https://github.com/norabino/appli/tree/design/risograph-print) · [Paper cutout](https://github.com/norabino/appli/tree/design/paper-cutout) — galerie complète sur [`main`](https://github.com/norabino/appli#thèmes-visuels).

Documentation du projet : [CLAUDE.md](CLAUDE.md).
