# S026 — Cockpit 3D : scène, cabine, caméra

> Catégorie 03 Cockpit · Modèle : Opus · Effort : élevé · Risque : élevé · Dépend de : S023, S024 · Taille : L · Humain : 🧑 avis de Dimitri sur le rendu (non bloquant)
> Fichiers touchés : `src/ui/cockpit3d/stage.ts`, `build.ts`, `cabin.ts`, `rig.ts`, `face.ts`, `screen.ts` et leurs tests ; `src/ui/cockpit3d/contract.d.ts` ; `src/ui/map/three.d.ts`
> Tests : `npx vitest run src/ui/cockpit3d/stage.test.ts src/ui/cockpit3d/build.test.ts src/ui/cockpit3d/cabin.test.ts src/ui/cockpit3d/rig.test.ts src/ui/cockpit3d/face.test.ts src/ui/cockpit3d/screen.test.ts`

## But
Sur grand écran, Namib 121 est une **vraie scène 3D vue depuis le siège du pilote** (D-031, décision de Dimitri) : le désert derrière le pare-brise, une cabine, un tableau de bord couvert d'objets réels qu'on regarde, survole et clique. Ce plan fait la scène ; les instruments viennent de S027, le pilotage de S028.

## À lire
`AGENTS.md` ; D-025 et D-031 dans `Docs/DECISIONS.md` ; `src/ui/cockpit3d/contract.d.ts` (le contrat, à respecter) ; `src/ui/map/scene.ts` et `src/ui/cockpit/scenery.ts` (modèles d'adaptateur WebGL fin et de boucle) ; `src/ui/cockpit/sky.ts` ; les entrées PROGRESS de S023 et S024.

## Étapes
- [x] `cabin.ts` (données pures) : la cabine en pièces du contrat — planche de bord inclinée, casquette, montants et cadre du pare-brise, console centrale — dans le repère du tableau de bord
- [x] `face.ts` : dessine un tracé `FaceMark[]` sur un canevas 2D (cadran imprimé : arcs, graduations, chiffres), contexte injecté pour le test
- [x] `build.ts` : fabrique les objets three d'un `InstrumentSpec` (formes, matériaux mat, métal, verre, lumineux, face imprimée) et applique une `InstrumentPose` ; fabrique three injectée
- [x] `rig.ts` (pur) : la caméra du pilote — regard qui suit la souris dans des limites, vue qui se penche vers un instrument ou un écran (`lookAt`), retour à la vue d'ensemble, amortissement ; immobile si mouvement réduit
- [x] `stage.ts` : `createStage: StageFactory` — rendu, lumières selon l'heure du ciel, cabine, instruments, visée du clic et du survol (curseur main, `onPress`), `highlight`, `onDisplayMove` (matrice CSS de chaque écran encastré), redimensionnement, boucle arrêtée onglet caché, `destroy` qui libère tout ; `null` sans WebGL
- [x] Le monde extérieur : les dunes, le ciel et les étoiles de S024 dans la même scène que la cabine (demander à l'orchestrateur le groupe réutilisable de S024 ; en attendant, un sol et un ciel simples)
- [x] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis à l'œil avec une page de démonstration locale non committée
- [x] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve, avec une fabrique factice : chaque pièce d'un instrument est créée, une pose déplace la bonne pièce, un clic sur une pièce à commande appelle `onPress` avec le bon instrument et la bonne commande, un clic ailleurs n'appelle rien.
- Un test prouve que la caméra reste dans ses limites, se penche vers la cible demandée et ne bouge pas en mouvement réduit.
- Un test prouve que `destroy` arrête la boucle, retire les écouteurs et libère le rendu, et que la fabrique rend `null` sans WebGL.
- Un test prouve que `onDisplayMove` donne une transformation `matrix3d(...)` finie pour chaque écran déclaré.

## Pièges
- `Math.random()` et `Date.now()` interdits : hasard à graine, heure par `now`.
- Pas de `@types/three` (D-025) : déclare dans `three.d.ts` les seules classes ajoutées ; tu es le seul plan à modifier ce fichier.
- Ni modèle 3D ni texture téléchargés : géométrie générée, faces dessinées au canevas.
- Tout ce qui n'est pas un appel three reste hors de l'adaptateur et se teste.
- N'écris pas d'instrument (S027) ni de liaison avec l'état, d'élément HTML d'écran ou de `src/main.ts` (S028).
- Tiens 60 images par seconde sur un portable : peu de lumières, ombres simulées, pas de post-traitement lourd.

## Passage de relais (→ PROGRESS.md)
Tout écart au contrat, la place exacte de la planche de bord et des écrans, le coût en images par seconde, ce qui reste à embellir.

## Révision D-032 / D-033 (fait foi sur ce qui précède)
Décision de Dimitri : cockpit en **première personne**, affichages **dessinés dans la scène**. L'étape `onDisplayMove` de `stage.ts` et le critère `matrix3d(...)` sont retirés (raison : D-032, plus de HTML plaqué) ; « écran encastré » se lit « écran d'appareil ».

- [x] Fusionner `origin/main` (contrat révisé, D-033) ; retirer `onDisplayMove`, l'homographie et les matrices CSS
- [x] `screen.ts` (pur, contexte 2D injecté comme `face.ts`) : met en page et dessine un `DisplayContent` — titre, textes repliés aux mots, barres de niveau, tracé, filets, boutons ; rend le rectangle de chaque bouton ; ce qui dépasse est coupé proprement
- [x] `stage.ts` : chaque `DisplaySlot` est un appareil (boîtier, écran lumineux) dont la face est une texture de canevas ; `setDisplay` ne redessine que si le contenu change ; visée par coordonnées UV : un clic sur un bouton d'écran appelle `onPress(écran, commande)`, le survol donne le curseur main, `highlight(écran, commande)` entoure le bouton
- [x] Première personne : œil à la place du pilote assis ; la souris tourne la tête dans des limites (de l'ordre de ±35° en lacet, ±20° en tangage), `lookAt` tourne la tête vers un appareil ; à 1440×900 chaque écran se lit sans se pencher ; une vitre (pare-brise, vitres latérales) montre la planète aride
- [x] Revérifier : tests ciblés, `npm run check`, à l'œil ; PROGRESS, push, PR

Critères ajoutés :
- Un test prouve que `setDisplay` dessine chaque ligne du contenu sur le canevas de son écran, ne redessine pas un contenu identique, et qu'un clic dans le rectangle d'un bouton d'écran appelle `onPress(écran, commande)` (un clic à côté n'appelle rien).
- Un test prouve qu'un texte trop long est replié sans sortir de l'écran.
- La scène ne pose aucun élément HTML au-dessus de son canevas.
