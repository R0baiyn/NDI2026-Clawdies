# S015 — Table des risques et croupier : les règles

> Catégorie 06 Casino · Modèle : Opus · Effort : moyen · Risque : moyen · Dépend de : S006 · Taille : M · Humain : non
> Fichiers touchés : `src/domain/casino/wheel.ts`, `src/domain/casino/dealer.ts`, `src/domain/casino/chips.ts` et leurs tests voisins
> Tests : `npx vitest run src/domain/casino`

## But
Le cœur du défi CGI : une mécanique de casino qui a un sens dans le cockpit et une IA qui sert à quelque chose (PLAN.md, ligne CGI). La roulette rend les probabilités du raid tangibles ; la partie de cartes contre un croupier qui bluffe mesure la vigilance de l'explorateur.

## À lire
`AGENTS.md` ; `PLAN.md` ligne « CGI — All in sur l'expérience » ; `src/domain/risk.ts` (S006) ; `src/domain/rng.ts`.

## Étapes
- [ ] `wheel.ts` : construit les secteurs de la roulette à partir de `assessRisks` (taille proportionnelle à chaque probabilité), tire une issue avec le `Rng` injecté, et simule N raids pour donner des fréquences (« sur 100 raids comme celui-ci, 34 coups de chaleur »)
- [ ] `dealer.ts` : un jeu de cartes court, défini ici en quelques règles simples (le croupier annonce sa main, vraie ou bluffée ; l'explorateur le croit ou le défie) ; le croupier estime les habitudes du joueur (à quelle fréquence il défie, en combien de temps) et ajuste son taux de bluff : c'est l'adversaire adaptatif
- [ ] `dealer.ts` : un score de vigilance de 0 à 100 d'après la justesse des décisions et le temps de réaction, prêt pour l'action de score de cartes
- [ ] `chips.ts` : les jetons sont les marges d'eau et d'énergie ; ils se gagnent en faisant les tâches et se misent sur la table ; aucune monnaie, aucun achat
- [ ] Tests : secteurs de somme 1, tirages déterministes avec un `Rng` fixe, convergence des fréquences, le croupier bluffe moins contre un joueur qui défie toujours, bornes du score
- [ ] Vérifier (skill `verify`) : tests ciblés, puis `npm run check`
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve que le taux de bluff du croupier change avec le comportement du joueur.
- Aucun `Math.random` (le lint l'interdit).

## Pièges
- Tout le hasard passe par le `Rng` injecté ; le temps de réaction est une donnée d'entrée, pas une horloge lue ici.
- L'adaptation du croupier doit s'expliquer en une phrase à un jury : pas de boîte noire.
- Aucun mot ni symbole d'argent réel.
- Trois modules indépendants : un sous-agent chacun, puis relecture d'ensemble.

## Passage de relais (→ PROGRESS.md)
Les règles du jeu de cartes en trois lignes, la phrase qui explique l'IA, les signatures.
