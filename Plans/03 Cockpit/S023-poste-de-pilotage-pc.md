# S023 — Poste de pilotage PC : coque à panneaux inclinés

> Catégorie 03 Cockpit · Modèle : Opus · Effort : élevé · Risque : élevé · Dépend de : S020 · Taille : L · Humain : 🧑 avis de Dimitri sur le rendu (non bloquant)
> Fichiers touchés : `src/ui/cockpit/layout.ts`, `src/ui/styles/cockpit.css` et leurs tests ; `src/ui/shell.ts`, `src/ui/styles/shell.css`, `src/main.ts` (choix de la coque)
> Tests : `npx vitest run src/ui/cockpit/layout.test.ts src/ui/shell.test.ts src/ui/a11y.test.ts`

## But
Namib 121 ne dessine plus de téléphone à l'écran : le site est **responsive** (D-030, décision de Dimitri). Sur grand écran c'est un **poste de pilotage plein écran** : tous les instruments visibles d'un coup, en panneaux inclinés autour du pilote, devant le désert. Sur petit écran, la coque actuelle (un écran à la fois, onglets en bas) occupe toute la fenêtre. Défi CGI « All in sur l'expérience utilisateur ».

## À lire
`AGENTS.md` ; D-030 dans `Docs/DECISIONS.md` ; `src/ui/shell.ts`, `src/ui/screen.ts`, `src/ui/styles/shell.css`, `src/ui/styles/tokens.css`, `src/main.ts` ; l'entrée PROGRESS de S005 et de S020.

## Étapes
- [ ] Retirer le cadre de téléphone dessiné (`.device` : bordure, coins, ombre, largeur fixe) à toutes les largeurs : la coque compacte remplit la fenêtre
- [ ] Choix de la coque : fenêtre large (au moins 64rem sur 40rem) → poste de pilotage, sinon coque compacte ; la condition est injectée (objet de type `matchMedia`) et la coque se remonte proprement quand elle change
- [ ] `cockpit/layout.ts` : les instruments permanents montés **en même temps**, chacun dans son panneau titré — verdict au centre, tâche et jauges à gauche, porte de sortie et statut QG à droite, carte sur la console basse
- [ ] Les autres écrans (mission, réflexes, table des risques, à propos) s'ouvrent dans le panneau central par la barre de commandes et l'ancre de l'adresse ; retour au verdict par défaut
- [ ] Emplacements : `sos` (gros bouton de console), `mascot` (Toktok posé sur le tableau de bord), `alert` (plein écran, inchangé) et un nouvel emplacement `scenery` derrière les panneaux, avec un repli CSS (ciel et dunes en dégradé) tant que S024 n'est pas branché
- [ ] `cockpit.css` : panneaux inclinés (`perspective`, rotation d'au plus 12°), verre et métal sobres tirés de `tokens.css`, fond de panneau opaque, mise en page fluide de 1024 à 2560 px de large
- [ ] Clavier et lecteurs d'écran : ordre de tabulation logique, un titre unique par panneau, focus visible, `prefers-reduced-motion` respecté
- [ ] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis à l'œil dans un navigateur à 1440×900 et à 375×812
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve qu'en large les cinq instruments permanents sont montés ensemble, et que chaque nettoyage est appelé au démontage et au changement de coque.
- Un test prouve qu'en étroit la coque compacte se comporte comme avant : les tests existants de `shell.test.ts` restent tels quels.
- Entre 320 px et le seuil, aucun cadre de téléphone n'est dessiné et rien ne déborde en largeur (vérifié à l'œil à 375, 768 et 1000 px, noté dans PROGRESS).
- Un test prouve que chaque panneau a un titre unique, qu'aucun `id` n'est en double et que l'ancre ouvre le bon écran dans le panneau central.
- `src/ui/a11y.test.ts` reste vert, sans y retirer de contrôle.

## Pièges
- Plusieurs écrans montés à la fois : pas d'`id` en double (`screen-title`), un nettoyage par écran, un seul abonnement au store par écran.
- Les panneaux sont du vrai HTML, jamais une image ni une texture : lisibles, sélectionnables, testables.
- Ne crée ni `src/ui/cockpit/scenery.ts` ni `src/ui/instruments/` (S024 et S025, en parallèle) ; ne touche pas aux fichiers de `src/ui/screens/`.
- La carte a déjà son contexte WebGL : le décor en sera un second, ne les fusionne pas.
- Pas de nouvelle dépendance.

## Passage de relais (→ PROGRESS.md)
Le nom et le sélecteur de l'emplacement `scenery`, le seuil de bascule, la liste des instruments permanents, et comment un écran peut savoir qu'il vit dans un panneau.
