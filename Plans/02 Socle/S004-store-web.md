# S004 — Accès à l'état partagé côté web

> Catégorie 02 Socle · Modèle : Sonnet · Effort : élevé · Risque : moyen · Dépend de : S001 · Taille : S · Humain : non
> Fichiers touchés : `src/store/store.ts`, `src/store/http-store.ts`, `src/store/memory-store.ts` et leurs tests voisins
> Tests : `npx vitest run src/store`

## But
Donner aux écrans web une seule porte vers l'état partagé (AGENTS.md §3) : la même interface en mémoire pour les tests et le développement sans PHP, et en HTTP contre le serveur (D-014 point 2).

## À lire
`AGENTS.md` ; `Docs/DECISIONS.md` D-014 ; `src/domain/state.ts`, `src/domain/actions.ts` (S001).

## Étapes
- [x] `store.ts` : interface `StateStore` — lire l'état, envoyer une action (mêmes chemin et champs que `curl`), s'abonner aux changements
- [x] `memory-store.ts` : applique `applyAction` du domaine, prévient les abonnés
- [x] `http-store.ts` : `GET api/etat` et `POST <chemin>` en adresses relatives avec `Accept: application/json` ; `fetch` et le minuteur de rafraîchissement sont injectés ; une erreur réseau ne casse pas l'écran, elle est signalée aux abonnés
- [x] Tests : les deux implémentations passent la même suite de contrat (`describe.each`), plus les cas d'erreur réseau du store HTTP avec un `fetch` simulé
- [x] Vérifier (skill `verify`) : tests ciblés, puis `npm run check`
- [x] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve que les deux stores donnent le même état après la même suite d'actions.

## Pièges
- Adresses relatives seulement : le site vit dans un sous-dossier (D-013).
- Aucun vrai réseau ni vrai minuteur dans les tests.
- Ne réécris pas la validation : elle vit dans `applyAction`.

## Passage de relais (→ PROGRESS.md)
La signature de `StateStore` et comment en obtenir un dans un écran ou dans un test.
