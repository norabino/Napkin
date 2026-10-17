# NutriApp — thème « Risograph Print »

> Branche d'exploration visuelle `design/risograph-print` · Sombre · impression riso

![Aperçu du thème Risograph Print](designs/risograph-print.png)

*À gauche, l'espace diététicienne (Clara) ; à droite, le journal du patient.*

Encres d'aplat sur papier teinté noir-bleuté : titres jaune fluo avec repérage rose décalé, trames de demi-teinte, grain de papier, encres en surimpression, photos monochromes (Archivo Black, Space Grotesk, Space Mono).

Seule l'apparence change : le fonctionnement est identique à `main`. Le thème tient en trois fichiers du frontend :
`src/app/theme.css` (palette et variables), `src/app/theme-style.css` (formes et effets) et `src/app/theme-fonts.ts` (polices).

## Tester ce thème

```bash
git checkout design/risograph-print
docker compose up --build -d frontend   # seul le frontend change, la base est conservée
```

## Les autres thèmes

[Bauhaus shapes](https://github.com/norabino/appli/tree/design/bauhaus-shapes) · [Clay 3D](https://github.com/norabino/appli/tree/design/clay-3d) · [Pixel Art](https://github.com/norabino/appli/tree/design/pixel-art) · [Paper cutout](https://github.com/norabino/appli/tree/design/paper-cutout) — galerie complète sur [`main`](https://github.com/norabino/appli#thèmes-visuels).

Documentation du projet : [CLAUDE.md](CLAUDE.md).
