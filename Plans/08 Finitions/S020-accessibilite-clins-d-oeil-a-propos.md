# S020 — Accessibilité, légèreté, clins d'œil casino, écran « À propos »

> Catégorie 08 Finitions · Modèle : Sonnet · Effort : élevé · Risque : faible · Dépend de : S008, S009, S010, S011, S014, S016, S018 · Taille : M · Humain : non
> Fichiers touchés : `src/ui/a11y.test.ts`, `src/ui/screens/apropos.ts`, `src/ui/screens/introuvable.ts`, `src/term/screens/introuvable.ts`, `src/ui/egg.ts`, `README.md` et les tests voisins ; retouches ciblées dans `src/ui/`
> Tests : `npx vitest run src/ui/a11y.test.ts src/ui/screens/apropos.test.ts src/ui/screens/introuvable.test.ts src/term/screens/introuvable.test.ts`

## But
Le passage de finition qui pèse dans chaque défi : un site utilisable par tous et léger (règles NDI), les points bonus du défi CGI (+1 par clin d'œil casino), et un écran qui explique le projet et ses commandes `curl` aux jurys.

## À lire
`AGENTS.md` ; `PLAN.md` tableau des défis ; les entrées PROGRESS de S011 (chemins `curl`), S014, S016, S018.

## Étapes
- [ ] `a11y.test.ts` : pour chaque écran découvert, un titre, des repères, des boutons nommés, un ordre de tabulation sans piège, et rien d'animé avec `prefers-reduced-motion`
- [ ] Corriger ce que ce test et un parcours au clavier révèlent ; vérifier les contrastes des jetons de design dans les trois modes
- [ ] Légèreté : mesurer le premier chargement dans `dist/` et retirer ce qui ne sert pas ; noter le poids dans PROGRESS
- [ ] Page introuvable thématisée casino, côté web et côté terminal (« rien ne va plus »), plus deux clins d'œil discrets au casino dans l'interface
- [ ] `screens/apropos.ts` : l'équipe, le sujet, les cinq défis et où les voir dans l'app, les commandes `curl` à essayer
- [ ] `README.md` : adresse du site, commandes `curl`, comment lancer et tester
- [ ] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis un parcours complet au clavier
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un chemin inconnu renvoie la page thématisée en 404, en texte pour `curl` (test serveur existant étendu si besoin, sans toucher au PHP).

## Pièges
- Corrections ciblées : pas de refonte d'un écran déjà validé.
- Ne modifie pas `server/index.php`.
- Les clins d'œil ne gênent jamais l'usage, et restent sans argent réel.

## Passage de relais (→ PROGRESS.md)
La liste des clins d'œil casino (pour le texte de rendu du défi CGI), le poids du site.
