# S018 — Test de réflexes : l'interface du casse-briques

> Catégorie 07 Casse-site · Modèle : Opus · Effort : moyen · Risque : moyen · Dépend de : S005, S017 · Taille : M · Humain : non
> Fichiers touchés : `src/ui/screens/reflexes.ts`, `src/ui/breakout-view.ts`, `src/ui/styles/reflexes.css` et les tests voisins
> Tests : `npx vitest run src/ui/screens/reflexes.test.ts src/ui/breakout-view.test.ts`

## But
Rendre le casse-briques jouable dans le cockpit, avec le plaisir de casser quelque chose (critère du défi Capgemini), et envoyer le score de réflexes au QG.

## À lire
`AGENTS.md` ; `PLAN.md` ligne « Capgemini — Casse-site » ; les entrées PROGRESS de S005 et S017 ; `src/domain/breakout.ts` ; `src/domain/actions.ts` (score de réflexes).

## Étapes
- [ ] `breakout-view.ts` : dessin du jeu sur canvas à partir de l'état du domaine ; chaque brique porte son étiquette (l'heure et sa température, ou la tâche en retard) ; un effet sobre quand une brique casse
- [ ] `screens/reflexes.ts` : écran d'entrée qui dit à quoi sert le test, partie de 30 secondes pilotée par une boucle d'animation injectée, résultat en clair, et envoi du score par le store
- [ ] Commandes : flèches ou A et D au clavier, souris, doigt ; pause avec Échap ou quand l'onglet perd le focus
- [ ] Accessibilité : avec `prefers-reduced-motion`, pas de secousse ni de particules ; le résultat est annoncé en texte ; une issue de secours pour passer le test sans jouer
- [ ] Tests du DOM : une partie déroulée avec une boucle simulée, les trois modes de commande, la pause, le score envoyé au store
- [ ] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis une vraie partie dans l'app
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve que le score de réflexes arrive dans l'état partagé.

## Pièges
- Le dessin reste un adaptateur fin, testé avec un contexte de canvas simulé (couverture des lignes nouvelles de la PR).
- Aucune règle de jeu ici : tout vient de `step`.
- Rien d'offensant dans les étiquettes ; pas de reprise d'un casse-briques existant (ni nom, ni niveaux, ni graphismes).

## Passage de relais (→ PROGRESS.md)
Comment lancer une partie de démonstration, les identifiants de test stables.
