# S010 — Écrans Prochaine tâche, jauges du camp et statut QG

> Catégorie 03 Cockpit · Modèle : Opus · Effort : moyen · Risque : moyen · Dépend de : S005, S007 · Taille : M · Humain : non
> Fichiers touchés : `src/ui/screens/tache.ts`, `src/ui/screens/qg.ts`, `src/ui/gauge.ts`, `src/ui/styles/tache.css` et les tests voisins
> Tests : `npx vitest run src/ui/screens/tache.test.ts src/ui/screens/qg.test.ts src/ui/gauge.test.ts`

## But
L'accueil du cockpit : une seule tâche à la fois, le camp en trois jauges, et le statut que le QG voit, sans aucun formulaire (PLAN.md, lignes Prochaine tâche et Statut QG).

## À lire
`AGENTS.md` ; `PLAN.md` lignes « Prochaine tâche » et « Statut QG » ; l'entrée PROGRESS de S005 ; `src/domain/tasks.ts`, `src/domain/camp.ts`, `src/domain/vigilance.ts` (S007).

## Étapes
- [x] `screens/tache.ts` (écran d'accueil, premier dans l'ordre) : la prochaine tâche seule — un geste, une preuve (fait, pas fait, ou une valeur à saisir avec de gros boutons), puis la suivante
- [x] `gauge.ts` : composant de jauge accessible (rôle, valeur, libellé), réutilisé pour énergie, eau, abri ; une jauge basse est annoncée et devient la tâche affichée
- [x] `screens/qg.ts` : la ligne que voit Star Command — OK, RALENTI ou SILENCE — le dernier point GPS, le dernier signe de vie, le message du QG s'il y en a un, et le journal des tâches
- [x] Les changements faits depuis `curl` apparaissent sans recharger la page (abonnement au store)
- [x] Tests du DOM : enchaînement de tâches, saisie d'une valeur, jauge basse prioritaire, les trois statuts, mise à jour sur changement d'état
- [x] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis un regard sur l'app qui tourne
- [x] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve qu'une tâche marquée faite dans le store disparaît de l'écran sans rechargement.

## Pièges
- Aucun champ de texte libre pour l'explorateur : des boutons et des pas de valeur.
- Le message du QG vient de l'extérieur : `textContent` seulement.
- En mode fatigue, l'écran ne montre que la tâche et son bouton.

## Passage de relais (→ PROGRESS.md)
Le composant `gauge`, les identifiants de test stables, ce que la mascotte peut lire (tâche réussie).
