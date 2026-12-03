# S028 — Cockpit 3D : pilotage, écrans de bord, accessibilité

> Catégorie 03 Cockpit · Modèle : Opus · Effort : élevé · Risque : élevé · Dépend de : S023 ; S026 et S027 pour le branchement final · Taille : L · Humain : 🧑 avis de Dimitri sur le rendu (non bloquant)
> Fichiers touchés : `src/ui/cockpit3d/mount.ts`, `bindings.ts`, `proxies.ts`, `displays.ts`, `src/ui/styles/cockpit3d.css` et leurs tests ; `src/main.ts` et son test
> Tests : `npx vitest run src/ui/cockpit3d/mount.test.ts src/ui/cockpit3d/bindings.test.ts src/ui/cockpit3d/proxies.test.ts src/ui/cockpit3d/displays.test.ts src/main.test.ts src/ui/a11y.test.ts`

## But
Faire vivre le cockpit 3D (D-031) : les aiguilles suivent l'état partagé, un clic sur un vrai bouton lance la vraie action, les textes (tâche, mission, messages du QG, jeux) s'affichent sur des écrans encastrés dans le tableau de bord, et tout reste utilisable au clavier et au lecteur d'écran. Sans WebGL, le poste à panneaux de S023 reste tel quel.

## À lire
`AGENTS.md` ; D-031 dans `Docs/DECISIONS.md` ; `src/ui/cockpit3d/contract.d.ts` (le contrat, à respecter) ; `src/main.ts`, `src/ui/cockpit/layout.ts`, `src/ui/shell.ts`, `src/ui/sos.ts` ; `src/store/store.ts` ; `src/ui/screens/verdict.ts`, `porte.ts`, `qg.ts`, `tache.ts` ; les entrées PROGRESS de S023, S024 et S025.

## Étapes
- [x] `bindings.ts` (pur) : de l'état partagé et de l'heure vers la valeur de chaque instrument de la planche, et d'une commande pressée vers l'action du store ; aucune règle métier recopiée
- [x] `proxies.ts` : pour chaque commande, un vrai bouton HTML masqué à l'œil mais pas aux lecteurs d'écran ; le focus clavier met l'instrument en avant (`highlight`, `lookAt`), Entrée ou Espace presse ; une zone `aria-live` dit la valeur quand elle change (`describe`)
- [x] `displays.ts` : plaque les panneaux HTML existants du poste de S023 sur les écrans encastrés (`onDisplayMove` → `transform`), lisibles et cliquables ; ce que les objets 3D montrent déjà n'y est plus dessiné en double
- [x] `mount.ts` : `mountCockpit3d(shell, context, { createStage, panel })` — s'abonne au store, pose les instruments à chaque changement, relie presses et actions, rend un nettoyage complet ; si la fabrique rend `null`, ne fait rien
- [ ] `src/main.ts` : dans `decorate`, seulement en coque `cockpit`, par import dynamique ; le décor de S024 derrière les panneaux reste le repli
- [ ] D'abord contre des doublures du contrat ; quand S026 et S027 sont sur `main`, fusionner `origin/main`, brancher la vraie scène et la vraie planche, revérifier à l'œil à 1440×900 et 1920×1080
- [ ] Vérifier (skill `verify`) : tests ciblés, `npm run check`, clavier seul de bout en bout
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve qu'un changement d'état repose le bon instrument, et qu'une presse sur chaque commande de la planche lance l'action attendue du store (dont SOS).
- Un test prouve que chaque commande a son bouton accessible, que le focus met l'instrument en avant et qu'Entrée presse.
- Un test prouve que sans scène (fabrique `null`) rien n'est monté et le poste à panneaux est intact, et que le nettoyage retire abonnements, boutons et transformations.
- `src/ui/a11y.test.ts` et les tests existants de `src/main.test.ts` restent verts, sans contrôle retiré ; dans `dist/`, le cockpit 3D est dans un morceau chargé à la demande.

## Pièges
- N'importe pas `three` : tu ne parles qu'au contrat (`Stage`, `Instrument`, `DisplaySlot`).
- Le SOS reste déclenchable par la même voie que le bouton actuel (`src/ui/sos.ts`) : même action, même confirmation.
- Les écrans encastrés restent du vrai HTML ; la transformation ne doit pas les rendre flous ni décaler les clics.
- `prefers-reduced-motion` : pas de vue qui se penche.
- N'écris ni scène ni instrument (S026, S027) ; ne modifie ni `contract.d.ts`, ni `src/ui/cockpit/layout.ts`, ni `src/ui/styles/cockpit.css` (S023 les révise en ce moment) : demande à l'orchestrateur.

## Passage de relais (→ PROGRESS.md)
La table instrument → valeur → action, ce qui est encore montré en double, ce qui manque au contrat.
