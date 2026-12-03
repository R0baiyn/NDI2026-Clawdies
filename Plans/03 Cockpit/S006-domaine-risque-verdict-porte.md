# S006 — Domaine : risque, verdict de raid, porte de sortie

> Catégorie 03 Cockpit · Modèle : Opus · Effort : moyen · Risque : moyen · Dépend de : S001 · Taille : M · Humain : non
> Fichiers touchés : `src/domain/risk.ts`, `src/domain/verdict.ts`, `src/domain/gate.ts` et leurs tests voisins
> Tests : `npx vitest run src/domain/risk.test.ts src/domain/verdict.test.ts src/domain/gate.test.ts`

## But
Les règles qui répondent à « est-ce que je pars ? » et « ai-je tout pris ? » (PLAN.md, écrans Verdict et Porte de sortie). Le modèle de risque est aussi la composante IA du défi CGI : il doit être explicable.

## À lire
`AGENTS.md` ; `PLAN.md` lignes « Verdict de raid », « Porte de sortie » et « CGI » ; `src/domain/mission.ts`, `src/domain/state.ts` (S001).

## Étapes
- [x] `risk.ts` : `assessRisks(mission, sortie, heure)` renvoie la probabilité de chaque issue d'un raid (coup de chaleur, orage, panne radio, rien à signaler), de somme 1, à partir de la météo, de la physiologie, du paquetage, de la durée et du mode ; chaque probabilité porte ses facteurs, pour pouvoir l'expliquer
- [x] `verdict.ts` : `decideRaid(...)` renvoie PARTIR, ATTENDRE ou RENTRER, deux raisons au plus (les plus fortes), et la prochaine fenêtre favorable lue dans les prévisions
- [x] `gate.ts` : `checkGate(mission, sortie)` renvoie la liste courte (eau, radio, batterie, trousse, foulard, position du camp), verte ou rouge, avec pour chaque ligne rouge une phrase comme « Radio à 18 %. Insuffisant pour 4 jours. » ; le départ est bloqué dès qu'une ligne est rouge ; un équipement absent a une conséquence chiffrée
- [ ] Tests : tables de cas (`it.each`) pour chaque seuil, la somme des probabilités vaut 1, jamais plus de deux raisons, une ligne rouge bloque toujours le départ
- [ ] Vérifier (skill `verify`) : tests ciblés, puis `npm run check`
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve que le départ est refusé quand la radio est à 18 % pour 4 jours.

## Pièges
- Les seuils sont des constantes nommées et exportées (le terminal et les jeux les relisent), jamais des nombres semés dans le code.
- Fonctions pures : l'heure est un paramètre.
- Pas de modèle opaque : on doit pouvoir dire pourquoi une probabilité monte.

## Passage de relais (→ PROGRESS.md)
Les signatures, la liste des issues de risque, les seuils exportés.
