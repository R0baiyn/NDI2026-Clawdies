# S027 — Cockpit 3D : instruments réalistes

> Catégorie 03 Cockpit · Modèle : Sonnet · Effort : élevé · Risque : moyen · Dépend de : S025 · Taille : L · Humain : 🧑 avis de Dimitri sur le rendu (non bloquant)
> Fichiers touchés : `src/ui/cockpit3d/instruments/*.ts`, `src/ui/cockpit3d/panel.ts` et leurs tests
> Tests : `npx vitest run src/ui/cockpit3d/instruments src/ui/cockpit3d/panel.test.ts`

## But
Les **vrais compteurs** du cockpit 3D (D-031) : des objets réalistes, faits de pièces — boîtier, lunette, verre, cadran imprimé, aiguille, capot, levier — que le pilote regarde et manipule. Chaque instrument est une donnée et des fonctions pures, selon `src/ui/cockpit3d/contract.d.ts` ; c'est S026 qui les dessine en three.

## À lire
`AGENTS.md` ; D-031 dans `Docs/DECISIONS.md` ; `src/ui/cockpit3d/contract.d.ts` (le contrat, à respecter) ; `src/ui/instruments/dial.ts`, `compass.ts`, `lamp.ts` (angles et seuils déjà écrits, à réutiliser) ; `src/ui/screens/verdict.ts`, `porte.ts`, `qg.ts`, `tache.ts` pour les valeurs montrées ; l'entrée PROGRESS de S025.

## Étapes
- [ ] `instruments/gauge.ts` : cadran à aiguille — boîtier, lunette métal, cadran imprimé (graduations, chiffres, zones verte, ocre, rouge), aiguille, axe, verre ; `pose` tourne l'aiguille, bornée
- [ ] `instruments/compass.ts` : compas — rose imprimée qui tourne sous un repère fixe, distance sur un compteur
- [ ] `instruments/lamp.ts` et `instruments/annunciator.ts` : voyant sous verre et rangée de voyants étiquetés ; `pose` règle la lueur et la couleur
- [ ] `instruments/switches.ts` : interrupteur à bascule, sélecteur rotatif cranté, bouton-poussoir, et bouton SOS rouge sous capot de sécurité ; `pose` montre l'état, `controls` nomme chaque commande
- [ ] `panel.ts` : la planche de bord de Namib 121 — quels instruments, où (dans le repère du contrat, sans chevauchement), et les emplacements `DisplaySlot` des écrans de texte : risque du raid, jauges du camp (énergie, eau, abri), compas de la porte de sortie, voyants du QG, silence radio, sélecteurs de durée et de mode du raid, SOS
- [ ] Pour chaque instrument, `describe` dit la valeur en une phrase française
- [ ] Vérifier (skill `verify`) : tests ciblés, `npm run check`
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test par instrument prouve que la pose suit la valeur, reste dans ses bornes, et ne nomme que des pièces qui existent.
- Un test prouve que chaque pièce cliquable renvoie à une commande déclarée, et que chaque commande a au moins une pièce.
- Un test prouve que sur la planche aucun instrument ni écran ne se chevauche ni ne sort de la zone utile, et que les identifiants sont uniques.

## Pièges
- N'importe pas `three` et ne touche pas au DOM : données et fonctions pures seulement.
- Aucune règle métier : les seuils et les verdicts viennent de `src/domain/` et des calculs déjà exportés par les écrans ; n'invente aucune donnée.
- Réaliste veut dire des pièces crédibles (épaisseurs, lunette, verre, graduations fines, chiffres), pas plus de pièces que nécessaire : vise 6 à 12 pièces par instrument.
- Une couleur porteuse de sens est doublée d'un mot dans `describe` et d'une étiquette imprimée.
- Ne modifie pas `contract.d.ts` (il appartient à S026) : s'il manque quelque chose, demande à l'orchestrateur.
- Ne touche pas à `src/ui/instruments/` ni à `src/ui/screens/`, sauf pour exporter un calcul existant.

## Passage de relais (→ PROGRESS.md)
La liste des instruments avec le type de leur valeur, les identifiants des commandes, les emplacements des écrans, et ce que le contrat ne permet pas encore de dessiner.

## Révision D-032 / D-033 (fait foi sur ce qui précède)
Décision de Dimitri : cockpit en **première personne**, affichages **dessinés dans la scène** sur l'écran de chaque appareil. Les instruments sont gardés tels quels ; les cinq écrans sont à revoir.

- [ ] Fusionner `origin/main` (contrat révisé, D-033 : `DisplaySlot.label` obligatoire)
- [ ] `panel.ts` : les cinq écrans deviennent des **écrans d'appareils**, chacun nommé (`label`) et posé là où un pilote assis le lit sans se pencher : ordinateur de bord (`center` : verdict), carnet de tâches (`tache`), traceur de carte (`carte`), navigateur de la porte de sortie (`porte`), radio du QG (`qg`) ; tailles d'écrans d'appareils crédibles, plus des surfaces de panneau HTML à 1000 px par mètre ; mêmes identifiants
- [ ] `instruments/switches.ts` et `panel.ts` : interrupteur « Poste classique » (instrument `view`, commande `classic`, étiquette imprimée), sans valeur à montrer
- [ ] Revérifier : tests ciblés, `npm run check` ; PROGRESS, push, PR #38 à jour

Critère ajouté :
- Un test prouve que chaque écran a un `label` non vide et que l'instrument `view` déclare la commande `classic` portée par une pièce.
