# NutriApp

Plateforme de suivi diététique : un patient s'inscrit, la diététicienne valide son compte en lui attribuant un NAP,
puis le patient tient son journal alimentaire (base CIQUAL + Open Food Facts), échange avec elle et suit ses rendez-vous.

```bash
make up        # build + démarrage (postgres, backend :4000, frontend :3000)
make db-import # importe CIQUAL
make db-seed   # comptes de test : admin@diet.com / patient@test.com — mot de passe password123
```

Documentation détaillée (architecture, routes, règles métier) : [CLAUDE.md](CLAUDE.md).

## Thèmes visuels

Cinq refontes de l'interface ont été explorées, chacune sur sa branche `design/*`. Le fonctionnement est identique,
seuls trois fichiers du frontend changent (`theme.css`, `theme-style.css`, `theme-fonts.ts`).
Cliquer sur un aperçu ouvre la branche ; pour en tester une en local :

```bash
git checkout design/<nom-du-thème>
docker compose up --build -d frontend   # seul le frontend change, la base est conservée
```

### [Bauhaus shapes](https://github.com/norabino/appli/tree/design/bauhaus-shapes)

*Sombre · géométrique* — branche `design/bauhaus-shapes`

[![Aperçu du thème Bauhaus shapes](designs/bauhaus-shapes.png)](https://github.com/norabino/appli/tree/design/bauhaus-shapes)

Fond anthracite et grille de construction crème, primaires rouge / bleu / jaune, angles droits. Cadres crème à ombre portée pleine de la couleur du liseré, formes géométriques dans les coins, bandeau jaune, titres en capitales (Jost).

### [Clay 3D](https://github.com/norabino/appli/tree/design/clay-3d)

*Sombre · pâte à modeler* — branche `design/clay-3d`

[![Aperçu du thème Clay 3D](designs/clay-3d.png)](https://github.com/norabino/appli/tree/design/clay-3d)

Volumes gonflés (ombre portée douce, ombre interne, reflet) sur fond indigo-violet. Champs et jauges creusés, boutons en pastille qui s'écrasent au clic, en-tête flottant, sphères d'argile ; accents pastel menthe / corail / beurre / pervenche (Fredoka + Nunito).

### [Pixel Art](https://github.com/norabino/appli/tree/design/pixel-art)

*Sombre · jeu 16 bits* — branche `design/pixel-art`

[![Aperçu du thème Pixel Art](designs/pixel-art.png)](https://github.com/norabino/appli/tree/design/pixel-art)

Palette Sweetie 16, cadres pixel crantés, ombres en escalier, boutons biseautés, jauges en segments façon points de vie, cercles pixelisés, ciel étoilé, pomme 8×8 en CSS (Press Start 2P + Pixelify Sans).

### [Risograph Print](https://github.com/norabino/appli/tree/design/risograph-print)

*Sombre · impression riso* — branche `design/risograph-print`

[![Aperçu du thème Risograph Print](designs/risograph-print.png)](https://github.com/norabino/appli/tree/design/risograph-print)

Encres d'aplat sur papier teinté noir-bleuté : titres jaune fluo avec repérage rose décalé, trames de demi-teinte, grain de papier, encres en surimpression, photos monochromes (Archivo Black, Space Grotesk, Space Mono).

### [Paper cutout](https://github.com/norabino/appli/tree/design/paper-cutout)

*Sombre · papiers découpés* — branche `design/paper-cutout`

[![Aperçu du thème Paper cutout](designs/paper-cutout.png)](https://github.com/norabino/appli/tree/design/paper-cutout)

Collage de papiers sur fond navy : chaque section est une feuille posée sur une seconde feuille colorée de travers, fibres de papier, bandeau déchiré, ruban adhésif, collines et feuilles en papier, camembert en parts découpées (Bricolage Grotesque + Nunito Sans).
