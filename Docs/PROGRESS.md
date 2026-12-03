# Avancement

Une entrée par session, la plus récente en dernier, ≤ 15 lignes : fait, vérifié comment, pas fait, plus tard.

## Plus tard
- Ajouter un modèle de langage au croupier (plan optionnel, décision d'équipe, D-004).

## S000 — Mise en place — 2026-12-03 20h00

- **Fait** : cadre de travail (AGENTS.md, PLAN.md, ORCHESTRATOR.md, Plans/, journaux), skills `verify` et `code-principles`, squelette TypeScript + Vite + Vitest + ESLint, hook Stop, CI de PR (`.github/workflows/ci.yml`), tracker artifact.
- **État de référence, mesuré** : `npm run typecheck` PASS (1,2 s) · `npm run lint` PASS (4,3 s) · `npm run coverage` PASS, 6 tests, couverture 100 % (1,0 s) · `npm run build` PASS (0,8 s) · commande de test de la CI Toyota PASS, `lcov.info` produit · `npm audit` : 0 vulnérabilité. Aucun test instable.
- **Garde-fous prouvés par l'échec** : un import `ui` depuis `domain` et un `Math.random()` font échouer le lint ; un module sans test voisin fait échouer `src/architecture.test.ts` ; un test rouge fait sortir le hook Stop en code 2.
- **Pas fait** : aucun scan Toyota ni SonarCloud (l'équipe n'est pas inscrite, le dépôt est privé) ; `main` n'est pas protégée ; pas d'analyse SonarCloud sur les PR ; rien n'est déployé ; les vraies conditions du Quality Gate ne sont pas confirmées (D-007).
- **Bloqué par des humains** : étapes de Stéban et de Dimitri listées dans PLAN.md « Étapes humaines ».
- **Suite** : `/plan-generate`, en commençant par la catégorie 01 Usine.

## S000 (suite) — Inscription Toyota et premier scan — 2026-12-03 20h54

- **Fait** : équipe inscrite (issue Haingue/nuitdelinfo2026#76), dépôt public, `main` protégée, fichier d'appel déposé tel quel dans `.github/workflows/appeler-tps-challenge.yml` (empreinte SHA-256 identique au bloc du bot), analyse SonarCloud ajoutée aux PR dans `ci.yml`.
- **Premier scan Toyota (run 47189118812) : rouge.** Conformité, tests et régularité verts. Deux jobs en échec :
  - *Scan SonarCloud* : « You are running CI analysis while Automatic Analysis is enabled ». 🧑 Stéban doit désactiver l'analyse automatique dans SonarCloud.
  - *Supply chain* : « Rapport Trivy absent ou invalide ». Cause : aucune dépendance de production, donc rapport sans `Results`. Corrigé par D-010.
- **Constats SonarCloud (analyse automatique)** : 2 vulnérabilités majeures, note de sécurité C. `ci.yml` (`npm ci` sans `--ignore-scripts`) : corrigé. Fichier d'appel Toyota (`@v1` au lieu d'un SHA) : non corrigeable, le fichier est intouchable ; à revoir après le premier scan réussi.
- **Vérifié** : installation propre `npm ci --ignore-scripts`, puis `npm run check` et `npm run build` verts ; `npm audit` : 0 vulnérabilité.
- **Pas fait** : aucun scan Toyota vert ; l'analyse SonarCloud des PR n'a jamais tourné avec succès ; le contrôle « Quality Gate SonarCloud » n'est pas encore exigé par la protection de `main`.
- **Deuxième scan (run 47190489496), 20h59 : vert**, les six jobs passent, Quality Gate OK. Premier redressement rouge → vert. Mesures SonarCloud : couverture 75 %, maintenabilité A, fiabilité A, **sécurité C**, 0 duplication.
- **Sécurité C, non résolue** : une vulnérabilité majeure (`githubactions:S7637`) sur la ligne 11 du fichier d'appel Toyota, que l'on n'a pas le droit de modifier. Elle coûte 7 points de qualité (3 au lieu de 10). Décision d'équipe à prendre : demander aux organisateurs (issue d'entraide) avant toute action dans SonarCloud.

## S000 (suite) — Worktrees hors des contrôles — 2026-12-03 21h52

- **Constat** : dès que l'orchestrateur a créé 4 worktrees dans `.claude/worktrees/`, `npm run check` est devenu rouge dans le dépôt principal (ESLint 10 lit la config de chaque copie : « multiple candidate TSConfigRootDirs », 25 erreurs) et Vitest y aurait lancé les tests de chaque copie.
- **Fait** : `.claude/worktrees/` ignoré par ESLint, exclu de Vitest (en plus des exclusions par défaut) et ajouté à `.gitignore`.
- **Juges** : rien d'affaibli, chaque worktree est vérifié dans son propre dossier et par la CI de sa PR, où ce dossier n'existe pas.
- **Vérifié** : `npm run check` vert dans le dépôt principal avec 4 worktrees présents (2 fichiers de test, 6 tests, couverture 100 %).

## S001 — Mission, état partagé et actions — 2026-12-03 22h40

- **Fait** : `src/domain/mission.ts` (scénario jour 47/121, prévisions 24 h calculées sans hasard — sol 70 °C, air 47 °C à 14 h, orage max à 17 h —, paquetage, 7 tâches, jauges, robots, 3 alertes, trace GPS de 20 points), `state.ts` (`SharedState`, `initialState`, `isSharedState` à clés exactes), `actions.ts` (table `ACTIONS` en pures données, `applyAction`, `stripControlChars`).
- **Clés de `SharedState`** : `tasksDone.<tâche>` (bool) · `taskValues.<tâche à valeur>` (entier|null) · `alertsAcknowledged.<alerte>` (bool) · `outing.{active, duration ''|2h|demi-journee|4j, mode ''|pied|qrx16, startedAt}` · `hqMessage` · `sos.{active, at}` · `vigilance.{reflexes, cards}` (0–100|null) · `lastSignOfLife`. Heures = millisecondes Unix passées par l'appelant.
- **Tâches** : `citerne` (valeur L), `panneaux`, `toile`, `sol` (valeur °C), `qrx16` (valeur %), `ch2019`, `journal`. **Alertes** : `orage`, `serpent`, `chaleur`.
- **Actions** (toutes `POST`) : `/taches/{id}/fait` · `/taches/{id}/defait` · `/taches/{id}/valeur` champ `valeur` 0–9999 (marque aussi la tâche faite) · `/alertes/{id}/acquitter` · `/sortie/depart` champs `duree`, `mode` · `/sortie/retour` · `/qg/message` champ `texte` ≤ 60 caractères, nettoyé · `/sos` · `/sos/annuler` · `/vigilance/reflexes` et `/vigilance/cartes` champ `score` 0–100. Entier accepté en texte de formulaire ou en nombre JSON. Toute requête valide met `lastSignOfLife` à `now`.
- **Ajout hors liste** : `/sos/annuler`, sans quoi un SOS de démonstration ne se lève jamais.
- **Vérifié** : `npx vitest run` des 3 fichiers (92 tests) ; `npm run check` vert, couverture 100 % lignes, 94 % branches. Critères : valeur hors liste blanche → état inchangé (test) ; aller-retour JSON de `initialState()` (test) ; clé d'état inconnue refusée (test avec table injectée).
- **SonarCloud (PR #8)** : gate vert ; couverture du nouveau code évaluée (≥ 80 %, mesurée 97,4 %), duplication 0 % (D-018).
- **Pas fait** : rien de la logique métier (verdict, paquetage rouge, refus d'un départ pendant une sortie) : plans suivants.

## S004 — Accès à l'état partagé côté web — 2026-12-03 22h05

- **Fait** : `src/store/store.ts` (interface), `memory-store.ts`, `http-store.ts` et leurs tests.
- **Signature** : `StateStore { getState(): SharedState ; refresh(): Promise<void> ; send(ActionRequest): Promise<ActionResult> ; subscribe(listener): () => void }`. Un abonné reçoit `{kind:'state', state}` ou `{kind:'error', message}` (panne réseau : l'écran reste utilisable, l'état ne change pas). `send` ne lève jamais : refus du domaine ou panne → `{ok:false, error}`.
- **Obtenir un store** : test ou dev sans PHP → `createMemoryStore({ now: () => Date.now() })` (`initial` facultatif) ; serveur → `createHttpStore({ fetch: window.fetch.bind(window) })` (`ticker` et `refreshMs`, 5 s, injectables). Dans un écran : `const stop = store.subscribe(render)` ; l'état courant vient de `getState()`.
- **Contrat HTTP supposé** (le PHP n'existait pas) : `GET api/etat` → JSON d'un `SharedState` ; `POST .<chemin>` (ex. `./taches/citerne/fait`) en formulaire (`curl -d`), `Accept: application/json` → JSON `{ok:true,state}` ou `{ok:false,error}` (statut libre : le corps est lu dans tous les cas). Tout autre corps est traité comme une panne. À aligner avec S002 si le serveur diffère.
- **Rafraîchissement** : le premier abonné lance une lecture immédiate puis le minuteur ; le dernier désabonnement l'arrête.
- **Vérifié** : `npx vitest run src/store` (32 tests, contrat `describe.each` sur les deux stores + test de parité sur la même suite d'actions) ; `npm run check` vert, couverture 100 % lignes.
- **Pas fait** : aucun test contre le vrai serveur PHP (S002/S003).
- **Plus tard** : brancher le choix mémoire/HTTP au démarrage de l'app (S005) ; heure `Date.now()` côté mémoire seulement, le serveur fait foi en HTTP.

## S017 — Casse-briques : le moteur — 2026-12-03 22h30

- **Fait** : `src/domain/breakout.ts` (règles pures, terrain 100×100, aucune horloge ni `Math.random()`).
- **Forme de l'état** (`Game`) : `bricks` (`id` `heure-<h>` ou `tache-<id>`, `kind` hour|task, `x y w h`, `hp`, `maxHp`), `paddleX` (centre ; largeur 20, haut à y=93, hauteur 2), `ball` (`x y vx vy`, rayon 1,5, vitesse 55 u/s, l'axe y descend), `elapsedMs`, `status` playing|won|timeout, `totalBricks`, `broken`, `lost`, `returnTimes`. Constantes exportées (`FIELD`, `BALL_RADIUS`, `PADDLE_*`, `GAME_DURATION_MS`…) pour que l'interface fasse l'échelle.
- **API** : `createGame(mission, rng, { lateTaskIds? })` · `step(jeu, { move }, dtMs)` · `reflexScore(jeu)`. `move` va de -1 à 1 (clavier ±1, pointeur analogique), constant sur le pas ; `step` ne modifie pas le jeu reçu et rend une partie finie telle quelle.
- **Mur** : une brique par heure de prévision (24, dureté 1/2/3 coups selon sol < 35 / < 55 / ≥ 55 °C) + une brique à 1 coup par tâche en retard, 8 colonnes. `Mission` ne dit pas quelles tâches sont en retard : par défaut toutes (7 briques) ; l'écran peut passer `lateTaskIds` tiré de `SharedState.tasksDone`.
- **Physique** : pas découpé en tranches de 10 ms (la balle avance de 0,55 au plus : jamais de traversée, même avec un grand `dtMs`) ; une brique touchée par tranche ; renvoi de raquette d'angle ±60° selon l'endroit touché ; balle perdue = nouvelle balle sur la raquette, ±20° en alternance. Seul le hasard de `createGame` (angle de la première balle, ±35°) varie.
- **Score** (entier 0–100) : 60 % part du mur cassée + 20 % balles gardées (0 à 5 pertes) + 20 % régularité des renvois (1 − écart-type/moyenne des écarts entre renvois, 0 sous 3 renvois). Une partie sans rien casser ni perdre vaut donc 20.
- **Vérifié** : `npx vitest run src/domain/breakout.test.ts` (49 tests : bords, raquette, briques dures, anti-traversée à 1000/2500/29 000 ms, fin à 30 s, score, partie rejouée à l'identique) ; `npm run check` vert, couverture 100 % lignes.
- **Pas fait** : aucune interface (S018 et suivants) ; le score n'est pas envoyé au QG (`vigilance.reflexes`, action S001 déjà là).
