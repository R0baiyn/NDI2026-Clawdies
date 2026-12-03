# S014 — Toktok : dessin, bulles, réglages, accessibilité

> Catégorie 05 Mascotte · Modèle : Opus · Effort : moyen · Risque : moyen · Dépend de : S005, S008, S009, S010, S013 · Taille : M · Humain : non
> Fichiers touchés : `src/ui/mascot/toktok.ts`, `src/ui/mascot/settings.ts`, `src/ui/mascot/watch.ts`, `src/ui/styles/mascotte.css` et les tests voisins
> Tests : `npx vitest run src/ui/mascot`

## But
Donner un corps à la mascotte dans l'application : un ténébrion du Namib original, qui réagit à l'état réel du cockpit, aide pour de vrai, et obéit à l'utilisateur. Couvre les cinq exigences du défi CESI (PLAN.md).

## À lire
`AGENTS.md` ; `PLAN.md` ligne « CESI — mascotte d'antan » ; les entrées PROGRESS de S005 (emplacement de la mascotte), S009, S010 et S013 ; `src/domain/mascot.ts`.

## Étapes
- [ ] `toktok.ts` : la mascotte dessinée en SVG par le code, dans l'emplacement prévu par la coque ; une micro-interaction qui lui est propre (elle tapote le sol avant de parler) ; une bulle avec le texte et, quand il y en a une, le bouton de l'aide concrète
- [ ] `watch.ts` : observe l'état réel (écran courant, ligne rouge, tâche réussie, inactivité, alerte) et appelle `react` du domaine
- [ ] `settings.ts` : réduire, faire taire, curseur « discrète ↔ bavarde », et le « mode Clippy » ; choix mémorisés dans `localStorage`, relus au chargement, sans erreur si le stockage est indisponible
- [ ] Accessibilité : tout au clavier (ouvrir, fermer avec Échap, activer l'aide), annonces en `aria-live="polite"`, rien qui dépende du son, animations coupées si `prefers-reduced-motion`
- [ ] Tests du DOM : trois situations distinctes au moins déclenchent trois interventions distinctes, l'aide concrète mène au bon écran, les réglages survivent à un rechargement, la mascotte muette ne dit rien
- [ ] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis un regard sur l'app qui tourne
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve la mémorisation du niveau entre deux chargements.
- Un test prouve qu'aucune animation ne tourne avec `prefers-reduced-motion`.

## Pièges
- Ni autocollant décoratif, ni robot de discussion : pas de champ de saisie, pas de texte généré.
- Elle ne recouvre jamais le bouton SOS ni une alerte.
- Le « mode Clippy » est le morceau sacrifiable de ce plan.
- Dessin original : rien qui rappelle un personnage existant.

## Passage de relais (→ PROGRESS.md)
Les situations couvertes et comment les provoquer pour la démonstration.
