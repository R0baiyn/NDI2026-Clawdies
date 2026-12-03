# S025 — Instruments de bord : cadrans, compas, voyants

> Catégorie 03 Cockpit · Modèle : Sonnet · Effort : élevé · Risque : moyen · Dépend de : S020 · Taille : M · Humain : 🧑 avis de Dimitri sur le rendu (non bloquant)
> Fichiers touchés : `src/ui/instruments/*.ts`, `src/ui/styles/instruments.css` et leurs tests ; retouches dans `src/ui/gauge.ts`, `src/ui/screens/verdict.ts`, `porte.ts`, `tache.ts`, `qg.ts`, leurs tests et leurs feuilles de style
> Tests : `npx vitest run src/ui/instruments src/ui/gauge.test.ts src/ui/screens src/ui/a11y.test.ts`

## But
Les écrans permanents du poste de pilotage (D-030) ressemblent à de vrais instruments de bord, lisibles en une seconde par un explorateur épuisé : une aiguille pour le risque, un compas pour la porte de sortie, des jauges et des voyants pour le camp et le QG. Dessinés en SVG à la main, ils servent sur PC comme sur téléphone.

## À lire
`AGENTS.md` ; D-030 dans `Docs/DECISIONS.md` ; `src/ui/gauge.ts`, `src/ui/screens/verdict.ts`, `porte.ts`, `tache.ts`, `qg.ts` et leurs tests ; `src/ui/styles/tokens.css` ; l'entrée PROGRESS de S020.

## Étapes
- [ ] `instruments/dial.ts` : cadran à aiguille en SVG (valeur, bornes, zones verte, ocre et rouge), avec sa valeur en texte
- [ ] `instruments/compass.ts` et `instruments/lamp.ts` : compas (cap et distance) et voyant d'état (allumé, éteint, alerte), toujours doublés d'un mot
- [ ] Verdict : le risque sur le cadran, le verdict écrit en grand dessous
- [ ] Porte de sortie, jauges du camp, statut QG : compas, jauges et voyants, seulement là où la donnée existe déjà dans le domaine
- [ ] `instruments.css` : graduations, verre, lueur sobre tirés de `tokens.css` ; aiguilles animées sauf si `prefers-reduced-motion`
- [ ] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis à l'œil dans un navigateur à 375×812
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test par instrument prouve que l'aiguille ou le voyant suit la valeur, que les bornes sont respectées et que la valeur est lisible en texte (nom accessible).
- Les tests existants des quatre écrans passent sans contrôle retiré ; `src/ui/a11y.test.ts` reste vert.

## Pièges
- Aucune règle métier ici : les seuils et les verdicts viennent de `src/domain/`, n'invente aucune donnée.
- Une couleur porteuse de sens est toujours doublée d'un mot ou d'une forme.
- Les instruments tiennent dans un panneau étroit (320 px) comme dans un large : tailles relatives, pas de pixels fixes.
- Ne touche ni à `src/ui/shell.ts`, ni à `src/ui/cockpit/`, ni à `src/main.ts` (S023 et S024, en parallèle).
- Pas de nouvelle dépendance, pas d'image.

## Passage de relais (→ PROGRESS.md)
La liste des instruments et leur signature, et ceux qui restent à poser sur les autres écrans.
