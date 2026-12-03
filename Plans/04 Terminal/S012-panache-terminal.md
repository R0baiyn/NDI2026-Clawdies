# S012 — Panache du terminal : ASCII, couleurs, animation

> Catégorie 04 Terminal · Modèle : Sonnet · Effort : élevé · Risque : faible · Dépend de : S011, S022 · Taille : S · Humain : non
> Fichiers touchés : `src/term/art.ts`, `src/term/screens/veille.ts` et leurs tests ; retouches de mise en page dans `src/term/screens/*.ts`
> Tests : `npx vitest run src/term`

## But
Le palier « panache » de curl-moi ça (6 points : couleurs, tableaux, ASCII, animation, mise en page, inventivité) et le lien avec le sujet (2 points), sans rien perdre en lisibilité à 80 colonnes, qui départage les ex æquo.

## À lire
`AGENTS.md` ; `PLAN.md` ligne « Othila — curl-moi ça » ; l'entrée PROGRESS de S002 (animations) et de S011 ; `src/term/layout.ts`.

## Étapes
- [x] `art.ts` : bandeau ASCII original des dunes du Namib et de QrX16, palette ANSI sobre (sable, ocre, alerte), réutilisés par l'accueil et les écrans
- [x] Soigner l'écran fixe de chaque chemin : titres, tableaux alignés, jauges en barres, couleurs porteuses de sens (vert, rouge) toujours doublées d'un mot
- [x] `screens/veille.ts` : une animation de moins de 8 secondes sur son propre chemin (QrX16 qui traverse les dunes, ou le lever du jour), jamais sur la racine
- [x] Tests : 80 colonnes au plus pour chaque image de l'animation, durée totale plafonnée, écrans lisibles une fois les codes ANSI retirés
- [x] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis `curl.exe` contre `php -S` dans un vrai terminal
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve que l'animation dure moins de 8 secondes et que chaque image tient en 80 colonnes.
- L'accueil sans couleurs reste lisible (test sur le texte nu).

## Pièges
- Ne modifie pas `server/index.php`.
- L'ASCII est dessiné pour ce projet, pas repris d'ailleurs.
- L'animation est la partie sacrifiable de ce plan : l'écran fixe passe d'abord.

## Passage de relais (→ PROGRESS.md)
Le chemin de l'animation, à citer dans le texte de rendu.
