# S016 — Table des risques : l'interface

> Catégorie 06 Casino · Modèle : Opus · Effort : moyen · Risque : moyen · Dépend de : S005, S015 · Taille : M · Humain : non
> Fichiers touchés : `src/ui/screens/casino.ts`, `src/ui/casino/wheel-view.ts`, `src/ui/casino/cards-view.ts`, `src/ui/styles/casino.css` et les tests voisins
> Tests : `npx vitest run src/ui/screens/casino.test.ts src/ui/casino`

## But
Rendre jouable la table des risques dans le cockpit (défi CGI : intégration, qualité de l'expérience) : la roulette avant un raid, puis la main de cartes dont le score de vigilance part au QG.

## À lire
`AGENTS.md` ; `PLAN.md` ligne « CGI — All in sur l'expérience » ; les entrées PROGRESS de S005 et S015 ; `src/domain/casino/` ; `src/domain/actions.ts` (score de cartes).

## Étapes
- [ ] `wheel-view.ts` : la roulette dessinée (SVG ou canvas) avec des secteurs à la taille des vrais risques, un lancer animé, et le bouton « rejouer 100 raids » qui affiche les fréquences
- [ ] Sous la roulette, la lecture en clair : chaque risque, sa probabilité et ce qui la fait monter (les facteurs du domaine)
- [ ] `cards-view.ts` : la partie contre le croupier, en gros boutons « je le crois » et « je le défie », avec le temps de réaction mesuré par une horloge injectée
- [ ] `screens/casino.ts` : enchaîne roulette puis cartes, affiche les jetons, et envoie le score de vigilance par le store à la fin de la main
- [ ] Accessibilité : jouable au clavier, résultat annoncé en texte, animation réduite à un fondu si `prefers-reduced-motion`
- [ ] Tests du DOM : secteurs conformes aux probabilités, une partie complète avec un `Rng` fixe, le score envoyé au store, aucun symbole monétaire dans le texte de l'écran
- [ ] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis un regard sur l'app qui tourne
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve que le score de cartes arrive dans l'état partagé.

## Pièges
- Le dessin sur canvas reste dans un adaptateur fin, testé avec un contexte simulé : la couverture des lignes nouvelles compte pour le Quality Gate de la PR.
- Le casino sert le raid : pas d'écran qui existerait sans le cockpit.
- Sobre, comme le reste : une table de terrain, pas un casino de néons.

## Passage de relais (→ PROGRESS.md)
Comment rejouer une partie déterministe pour la démonstration.
