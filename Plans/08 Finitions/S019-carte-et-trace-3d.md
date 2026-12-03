# S019 — Carte du raid et trace en 3D

> Catégorie 08 Finitions · Modèle : Opus · Effort : moyen · Risque : moyen · Dépend de : S005, S007 · Taille : M · Humain : non
> Fichiers touchés : `src/domain/track.ts`, `src/ui/map/terrain.ts`, `src/ui/map/scene.ts`, `src/ui/screens/carte.ts`, `src/ui/styles/carte.css` et les tests voisins
> Tests : `npx vitest run src/domain/track.test.ts src/ui/map src/ui/screens/carte.test.ts`

## But
La carte du cockpit : le relief des dunes, la position, la météo du moment, et la trace du raid que l'on peut rejouer avec ses chiffres utiles (PLAN.md, ligne Carte et trace). **Premier plan à sacrifier si la nuit manque.**

## À lire
`AGENTS.md` ; `PLAN.md` lignes « Carte et trace », « Direction visuelle » et « Ordre de sacrifice » ; l'entrée PROGRESS de S005 ; `src/domain/mission.ts` (trace GPS).

## Étapes
- [ ] `track.ts` (domaine) : à partir de la trace GPS, la distance parcourue, le dénivelé, les pauses, l'eau bue, et la position à un instant donné du rejeu
- [ ] `terrain.ts` : relief de dunes calculé par une fonction pure et reproductible (même graine, même relief)
- [ ] `scene.ts` : adaptateur `three` le plus fin possible — le relief, la trace, la position ; chargé à la demande pour ne pas alourdir le premier affichage
- [ ] `screens/carte.ts` : la carte, la météo de l'heure, un curseur pour rejouer la trace, et les chiffres à côté ; une vue 2D de repli (SVG) quand WebGL manque ou que `prefers-reduced-motion` est actif
- [ ] Tests : calculs de la trace, relief reproductible, adaptateur testé avec un moteur de rendu simulé, repli 2D
- [ ] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis un regard sur l'app qui tourne
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- `three` n'est pas dans le premier fichier JavaScript chargé (vérifié sur `dist/` après `npm run build`).
- Un test prouve que la vue 2D s'affiche sans WebGL.

## Pièges
- La 3D sert à lire le terrain : pas de décor, pas de style dessin animé.
- Le code WebGL est difficile à couvrir : tout calcul sort de `scene.ts`, qui ne fait qu'assembler.
- Les chiffres de la trace sont utiles à un explorateur (eau, pauses), pas un tableau de trophées.

## Passage de relais (→ PROGRESS.md)
Le poids ajouté au site, et si la 3D ou le repli 2D a été livré.
