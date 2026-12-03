# S001 — Données de mission, état partagé et actions

> Catégorie 02 Socle · Modèle : Opus · Effort : moyen · Risque : moyen · Dépend de : — · Taille : M · Humain : non
> Fichiers touchés : `src/domain/mission.ts`, `src/domain/state.ts`, `src/domain/actions.ts` et leurs tests voisins
> Tests : `npx vitest run src/domain/mission.test.ts src/domain/state.test.ts src/domain/actions.test.ts`

## But
Poser les trois fondations que tous les autres plans lisent : le scénario de la mission (tout est simulé, PLAN.md « Hors périmètre »), la forme de l'état partagé entre le web et le terminal, et la table des actions qui le modifient (D-014, points 1 et 2).

## À lire
`AGENTS.md` ; `Docs/DECISIONS.md` D-003, D-014 ; `PLAN.md` sections « Le concept » et « Architecture » ; `NI2018.pdf` page 2 (ce que le cockpit doit montrer) ; `src/domain/rng.ts` (module de référence).

## Étapes
- [x] `mission.ts` : type `Mission` et constante `MISSION` — jour 47 sur 121, camp et position, prévisions heure par heure sur 24 h (température au sol et de l'air, vent, hygrométrie, risque d'orage), physiologie de l'explorateur, paquetage avec niveaux (eau, radio, batterie, trousse, foulard, position du camp), 6 à 8 tâches du jour (id, titre, geste, type de preuve : fait ou valeur), jauges du camp (énergie, eau, abri), robots QrX16 et CH2019, trace GPS d'une vingtaine de points
- [x] `state.ts` : type `SharedState` (objet JSON plat : tâches faites et valeurs, alertes acquittées, sortie en cours avec durée et mode, message du QG, SOS, scores de vigilance réflexes et cartes, dernier signe de vie), `initialState()`, `isSharedState(x)`
- [x] `actions.ts` : table `ACTIONS` (méthode, chemin avec paramètre, champ, clé d'état, valeurs permises ou bornes) pour : tâche faite ou défaite, valeur d'une tâche, acquittement d'alerte, départ et retour de sortie, message du QG (60 caractères au plus), SOS, score de réflexes, score de cartes
- [x] `actions.ts` : `applyAction(state, request, now)` pure, qui interprète la table, met à jour le dernier signe de vie, et renvoie le nouvel état ou une erreur lisible
- [x] Tests : chaque action en cas valide et invalide (`it.each`), chemin inconnu refusé, caractères de contrôle retirés des textes, l'état ne gagne jamais de clé inconnue
- [x] Vérifier (skill `verify`) : tests ciblés, puis `npm run check`
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve qu'une valeur hors liste blanche laisse l'état inchangé.
- `JSON.parse(JSON.stringify(initialState()))` est égal à `initialState()` (test).

## Pièges
- Pas de `Date.now()` ni de hasard dans le domaine : `now` est un paramètre.
- La table `ACTIONS` sera relue par du PHP générique : rien que des données (pas de fonction), des clés d'état en chemin pointé (`tasks.3`), des identifiants ASCII.
- Les chiffres doivent être plausibles pour le Namib (sol à 70 °C, air à 47 °C dans le sujet), sans rien inventer sur une personne réelle.

## Passage de relais (→ PROGRESS.md)
Liste des clés de `SharedState`, liste des actions (chemin, champ, valeurs), identifiants des tâches et des alertes. Regarder sur la PR si SonarCloud évalue une condition de couverture du nouveau code (D-011) et le noter.
