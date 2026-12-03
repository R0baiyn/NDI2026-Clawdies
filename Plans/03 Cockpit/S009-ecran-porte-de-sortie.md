# S009 — Écran Porte de sortie

> Catégorie 03 Cockpit · Modèle : Opus · Effort : moyen · Risque : moyen · Dépend de : S005, S006 · Taille : M · Humain : non
> Fichiers touchés : `src/ui/screens/porte.ts`, `src/ui/silhouette.ts`, `src/ui/styles/porte.css` et les tests voisins
> Tests : `npx vitest run src/ui/screens/porte.test.ts src/ui/silhouette.test.ts`

## But
« Je sors » : choisir une durée et un mode, voir d'un regard ce qui manque, et être bloqué avec une phrase claire si le paquetage ne tient pas (PLAN.md, ligne Porte de sortie ; sujet : « comment être sûr d'avoir pris tout ce dont il a besoin ? »).

## À lire
`AGENTS.md` ; `PLAN.md` ligne « Porte de sortie » ; l'entrée PROGRESS de S005 ; `src/domain/gate.ts` (S006) ; `src/domain/actions.ts` (action de départ).

## Étapes
- [x] `screens/porte.ts` : bouton « Je sors », choix de la durée (2 h, demi-journée, 4 jours) et du mode (à pied, avec QrX16) en gros boutons, liste courte verte ou rouge, et la phrase de blocage quand une ligne est rouge
- [x] Le départ n'est possible que si tout est vert ; il passe par le store ; au retour, un seul bouton « Je suis rentré »
- [x] `silhouette.ts` : silhouette de l'explorateur dessinée en SVG par le code, où chaque équipement pris ou manquant se voit à son emplacement ; un équipement manquant affiche sa conséquence chiffrée
- [x] Tests du DOM : chaque combinaison durée et mode (`it.each`), départ bloqué avec la bonne phrase, départ accepté, silhouette cohérente avec la liste
- [x] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis un regard sur l'app qui tourne
- [x] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve que le bouton de départ est désactivé, avec la raison lisible, quand une ligne est rouge.

## Pièges
- La silhouette est une illustration originale, sobre, pas un personnage de dessin animé.
- La liste doit rester lisible sans la silhouette (lecteur d'écran, petit écran).
- Les phrases de blocage viennent du domaine, mot pour mot.

## Passage de relais (→ PROGRESS.md)
Les identifiants de test stables, ce que la mascotte peut lire de cet écran (ligne rouge, départ bloqué).
