# S024 — Décor 3D du poste de pilotage : dunes, ciel, pare-brise

> Catégorie 03 Cockpit · Modèle : Sonnet · Effort : élevé · Risque : moyen · Dépend de : S019 ; S023 pour la dernière étape seulement · Taille : M · Humain : 🧑 avis de Dimitri sur le rendu (non bloquant)
> Fichiers touchés : `src/ui/cockpit/sky.ts`, `src/ui/cockpit/scenery.ts`, `src/ui/styles/scenery.css` et leurs tests ; `src/ui/map/three.d.ts` ; une ligne de branchement dans `src/main.ts`
> Tests : `npx vitest run src/ui/cockpit/sky.test.ts src/ui/cockpit/scenery.test.ts`

## But
Derrière les instruments du poste de pilotage (S023, D-030), le Namib en 3D vu à travers le pare-brise : des dunes jusqu'à l'horizon, un ciel et une lumière qui suivent l'heure du désert, un léger mouvement de caméra. C'est ce qui fait dire « cockpit » au premier coup d'œil.

## À lire
`AGENTS.md` ; D-025 et D-030 dans `Docs/DECISIONS.md` ; `src/ui/map/scene.ts`, `src/ui/map/terrain.ts`, `src/ui/map/three.d.ts`, `src/ui/mode.ts` ; l'entrée PROGRESS de S019.

## Étapes
- [ ] `cockpit/sky.ts` (pur, heure passée en paramètre) : hauteur du soleil, couleurs du ciel, du sable et de la brume, étoiles visibles ou non, pour le jour, le crépuscule et la nuit du Namib
- [ ] `cockpit/scenery.ts` : scène three.js avec les dunes de `terrain.ts`, le ciel de `sky.ts`, des étoiles tirées d'un hasard à graine, et les montants du pare-brise ; le rendu WebGL passe par une fabrique injectée, comme `map/scene.ts`
- [ ] `mountScenery(host, options)` rend un nettoyage : boucle d'animation arrêtée quand l'onglet est caché, une seule image fixe si `prefers-reduced-motion`, redimensionnement suivi, tout libéré au nettoyage
- [ ] Sans WebGL : aucune erreur, on laisse le repli CSS de l'emplacement
- [ ] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis à l'œil dans un navigateur, de jour et de nuit
- [ ] Quand S023 est sur `main` : fusionner `origin/main`, brancher `mountScenery` sur l'emplacement `scenery` dans `src/main.ts` par un import dynamique (le téléphone ne charge rien), revérifier
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve que le ciel change entre midi, le crépuscule et minuit, et qu'il est le même pour la même heure.
- Un test prouve, avec une fabrique factice : une image fixe en mouvement réduit, la boucle arrêtée onglet caché, tout libéré au nettoyage, aucun rendu sans WebGL.
- Dans `dist/`, le code du décor est dans un morceau chargé à la demande, pas dans le script d'entrée.

## Pièges
- `Math.random()` et `Date.now()` interdits ici : hasard à graine (`seededRng`), heure passée en paramètre.
- Pas de `@types/three` (D-025) : déclare dans `three.d.ts` les seules classes ajoutées.
- Ni texture ni fichier lourd : couleurs par sommet, géométrie générée.
- L'adaptateur WebGL reste très fin, tout le reste est testé.
- Ne touche ni à `src/ui/shell.ts`, ni à `src/ui/cockpit/layout.ts`, ni à `src/ui/instruments/`, ni à `src/ui/screens/` (S023 et S025, en parallèle).

## Passage de relais (→ PROGRESS.md)
La signature de `mountScenery`, le poids du morceau chargé à la demande, ce qui est réglable (heure, intensité du mouvement).
