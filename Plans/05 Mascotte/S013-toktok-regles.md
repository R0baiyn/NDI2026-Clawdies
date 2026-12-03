# S013 — Toktok : règles de réaction et réglages

> Catégorie 05 Mascotte · Modèle : Sonnet · Effort : élevé · Risque : faible · Dépend de : S006, S007 · Taille : S · Humain : non
> Fichiers touchés : `src/domain/mascot.ts` et son test voisin
> Tests : `npx vitest run src/domain/mascot.test.ts`

## But
Le cerveau de la mascotte du défi CESI : savoir quand intervenir, quoi dire d'utile, et quand se taire. Aucun affichage ici.

## À lire
`AGENTS.md` ; `PLAN.md` ligne « CESI — mascotte d'antan » ; `src/domain/gate.ts`, `tasks.ts`, `vigilance.ts`, `alerts.ts`.

## Étapes
- [x] Type `Situation` pour au moins cinq situations réelles : arrivée sur la porte de sortie, départ bloqué par une ligne rouge, tâche réussie, inactivité prolongée, alerte active
- [x] `react(situation, reglages, historique, maintenant)` renvoie une intervention ou rien : un texte court, et quand c'est possible une aide concrète (un raccourci vers la tâche qui corrige la ligne rouge, une explication ciblée, une proposition de test de vigilance après une inactivité)
- [x] Réglages : réduite, muette, et un niveau de « discrète » à « bavarde » qui règle la fréquence par un délai minimal entre deux interventions ; un niveau « mode Clippy » volontairement insistant
- [x] Une alerte active fait taire la mascotte : l'alerte passe toujours devant
- [x] Tests : chaque situation à chaque niveau (`it.each`), le silence quand elle est muette, le délai respecté avec une heure injectée
- [x] Vérifier (skill `verify`) : tests ciblés, puis `npm run check`
- [x] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve que, muette, elle ne renvoie jamais d'intervention.
- Un test prouve qu'un départ bloqué produit une aide qui pointe vers la tâche corrective.

## Pièges
- Textes originaux, ton propre à Toktok (un scarabée du désert, laconique) ; aucune reprise de Clippy ou d'un autre personnage.
- Fonction pure : l'heure et l'historique sont des paramètres.
- Les textes restent compréhensibles sans le son et sans l'image.

## Passage de relais (→ PROGRESS.md)
La liste des situations, la forme d'une intervention et des réglages.
