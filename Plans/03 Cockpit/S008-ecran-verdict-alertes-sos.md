# S008 — Écran Verdict de raid, alertes plein écran, bouton SOS

> Catégorie 03 Cockpit · Modèle : Opus · Effort : moyen · Risque : moyen · Dépend de : S005, S006, S007 · Taille : M · Humain : non
> Fichiers touchés : `src/ui/screens/verdict.ts`, `src/ui/alert-overlay.ts`, `src/ui/sos.ts`, `src/ui/styles/verdict.css`, `src/ui/styles/alerte.css` et les tests voisins
> Tests : `npx vitest run src/ui/screens/verdict.test.ts src/ui/alert-overlay.test.ts src/ui/sos.test.ts`

## But
Trois gestes vitaux lisibles par un explorateur épuisé : savoir en un coup d'œil s'il part, être arrêté par une alerte, appeler le QG (PLAN.md, lignes Verdict, Alertes, Bouton SOS).

## À lire
`AGENTS.md` ; `PLAN.md` lignes « Verdict de raid », « Alertes », « Bouton SOS » ; l'entrée PROGRESS de S005 (contrat `UiScreen`, emplacements) ; `src/domain/verdict.ts`, `src/domain/alerts.ts`, `src/domain/vigilance.ts`.

## Étapes
- [ ] `screens/verdict.ts` : un des trois états en plein écran (PARTIR, ATTENDRE, RENTRER), deux raisons au plus, la prochaine fenêtre favorable ; l'état se lit aussi sans la couleur (mot et forme)
- [ ] `alert-overlay.ts` : dans l'emplacement d'alerte de la coque ; une alerte active remplace tout l'écran, avec une seule action ; l'acquittement passe par le store ; animation sobre propre à chaque alerte, coupée si `prefers-reduced-motion`
- [ ] `sos.ts` : bouton dans l'emplacement SOS, atteignable depuis tous les écrans, avec confirmation en un geste pour éviter l'appui accidentel ; envoie l'action SOS ; affiche la proposition de retour par QrX16 quand le statut est SILENCE
- [ ] Tests du DOM : les trois verdicts, l'alerte qui masque l'écran puis disparaît à l'acquittement, le focus piégé dans l'alerte, le SOS au clavier
- [ ] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis un regard sur l'app qui tourne
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve qu'une alerte active rend le reste de l'écran inatteignable au clavier.

## Pièges
- Aucune règle ici : l'écran affiche ce que le domaine a décidé.
- L'alerte s'annonce aux lecteurs d'écran (`role="alertdialog"`).
- Ne modifie pas `shell.ts` : utilise ses emplacements.

## Passage de relais (→ PROGRESS.md)
Comment déclencher une alerte en développement, les identifiants de test stables.
