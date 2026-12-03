# S017 — Test de réflexes : le moteur du casse-briques

> Catégorie 07 Casse-site · Modèle : Sonnet · Effort : élevé · Risque : faible · Dépend de : S001 · Taille : M · Humain : non
> Fichiers touchés : `src/domain/breakout.ts` et son test voisin
> Tests : `npx vitest run src/domain/breakout.test.ts`

## But
Les règles du casse-briques du défi Capgemini, détourné en test de réflexes : trente secondes pour casser les briques du jour, et un score qui dit au QG si l'explorateur réagit encore vite (PLAN.md, ligne Capgemini).

## À lire
`AGENTS.md` ; `PLAN.md` ligne « Capgemini — Casse-site » ; `src/domain/mission.ts` (S001) ; `src/domain/rng.ts`.

## Étapes
- [x] `createGame(mission, rng)` : le mur est construit avec les données du jour — une brique par heure de prévision, d'autant plus dure que l'heure est chaude, et une brique par tâche en retard
- [x] `step(jeu, entree, dtMs)` pure : déplacement de la raquette, de la balle, rebonds sur les murs, la raquette et les briques, briques cassées, balle perdue
- [x] Fin de partie à 30 secondes ou mur vide ; score de réflexes de 0 à 100 d'après les briques cassées, les balles perdues et la régularité des renvois
- [x] Tests : rebond sur chaque bord (`it.each`), brique dure cassée en plusieurs coups, partie complète rejouée à l'identique avec les mêmes entrées, la balle ne traverse jamais une brique même avec un grand `dtMs`
- [x] Vérifier (skill `verify`) : tests ciblés, puis `npm run check`
- [x] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve que deux parties avec les mêmes entrées donnent le même score.

## Pièges
- Aucune horloge ni `requestAnimationFrame` ici : le temps arrive par `dtMs`.
- Des unités abstraites (le terrain fait 100 sur 100) : l'interface fera l'échelle.
- Une seule fonction `step` lisible vaut mieux qu'un moteur physique généraliste.

## Passage de relais (→ PROGRESS.md)
La forme de l'état du jeu, les entrées acceptées, le calcul du score.
