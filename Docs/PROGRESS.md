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

## S007 — Tâches, jauges du camp, vigilance, alertes — 2026-12-03 22h05

- **Fait** : quatre modules purs dans `src/domain/`, heure passée en millisecondes Unix, heure locale du Namib = UTC+2 (`localHour`).
- **`camp.ts`** : `campGauges(state, base = MISSION.gauges)` (jauge remise à `GAUGE_FULL` = 100 quand sa tâche est faite ; l'eau suit le relevé `citerne` / `CISTERN_CAPACITY_L` = 200 L), `lowGauges`, `priorityTaskIds`. Seuil `GAUGE_LOW_THRESHOLD` = 60 ; `GAUGE_TASK` : énergie → `panneaux`, eau → `citerne`, abri → `toile`. Avec la mission (eau 58 %), la citerne est prioritaire dès le départ.
- **`tasks.ts`** : `nextTask(state, gauges?)` → `{ task, reason: 'gauge' | 'order' }` ou `null` ; `overdueTasks(state, now)` d'après `TASK_DUE_HOUR` (citerne 8 h … journal 20 h) ; journal : `journalEntry(state, taskId, now)`, `taskResult`, `formatJournalEntry` → `09:05 Niveau de la citerne : 120 L`.
- **`vigilance.ts`** : `hqReport(state, now)` → `{ status: 'OK'|'RALENTI'|'SILENCE', reasons, silentForMs }`. `SLOW_AFTER_MS` 30 min, `SILENCE_AFTER_MS` 2 h, `OVERDUE_SLOW_COUNT` 2, `SCORE_SLOW_THRESHOLD` 50. `needsReturnProposal(state, now)` : SILENCE, ou SOS sans signe de vie depuis `SOS_NO_REACTION_MS` (5 min) ; destinations `RETURN_DESTINATIONS` = `camp`, `helisurface`.
- **`alerts.ts`** : `activeAlerts(state, now)`, `topAlert`, `acknowledgeRequest(id)` (requête à passer à `applyAction`). Identifiants et priorité `ALERT_PRIORITY` : `serpent` (19 h–22 h), `orage` (risque ≥ `STORM_RISK_THRESHOLD` 25 %, 16 h–18 h), `chaleur` (air ≥ `HEAT_AIR_TEMP_THRESHOLD` 42 °C, 12 h–16 h). Acquitter retire l'alerte et met à jour le signe de vie.
- **Vérifié** : commande de l'en-tête (66 tests) ; `npm run check` vert, couverture 100 % lignes, 95 % branches. Critères : jauge basse → prochaine tâche (`tasks.test.ts`, « fait passer devant ») ; OK → RALENTI → SILENCE avec heure injectée (`vigilance.test.ts`).
- **Pas fait** : écrit sans sous-agents (quatre petits modules liés). Aucune baisse des jauges avec le temps ; acquittement valable toute la journée (pas de remise à zéro).
- **Plus tard** : jauges qui baissent au fil des heures, pour qu'une jauge basse apparaisse pendant la démonstration.

## S006 — Risque, verdict de raid, porte de sortie — 2026-12-03 22h06

- **Fait** : `src/domain/risk.ts`, `verdict.ts`, `gate.ts` et leurs tests (130 tests). Type d'entrée commun `OutingPlan = { duration, mode }` (types de `state.ts`) ; heure = entier 0–23 passé en paramètre.
- **Signatures** : `assessRisks(mission, plan, hour): RiskAssessment[]` (`{ outcome, probability, factors: { label, weight }[] }`, dans l'ordre de `RISK_OUTCOMES` = `coup-de-chaleur`, `orage`, `panne-radio`, `rien`, somme 1) · `hazardProbability(assessments)` · `decideRaid(mission, plan, hour): { decision: PARTIR|ATTENDRE|RENTRER, risk, reasons (≤ 2), nextWindow: 0–23|null }` · `checkGate(mission, plan): { lines: { id, label, ok, reason }[], blocked }`.
- **Modèle** : additif et explicable, chaque danger = somme de facteurs nommés (« Air à 47 °C », « Pas de foulard », « Radio à 18 % »…), plafonné à `MAX_HAZARD` 0,95 ; « rien » prend le reste. Prévisions lues sur les heures du raid (au plus 24).
- **Seuils exportés** (`risk.ts`) : `WATER_LITRES_PER_DAY` 6, `RADIO_PERCENT_PER_DAY` 20, `BATTERY_PERCENT_PER_DAY` 15, `MULE_WATER_LITRES` 20 (QrX16), `BASE_RISK` 0,01, `HEAT_AIR_THRESHOLD` 35 °C × 0,012/°C, `HYDRATION_THRESHOLD` 80 %, `NO_SCARF_RISK` 0,05, `ON_FOOT_RISK` 0,03, manques eau/radio/batterie 0,3/0,4/0,2, `STORM_EXPOSURE` 0,3 ; `OUTING_HOURS`, `OUTING_LABELS`. (`verdict.ts`) : `GO_MAX_RISK` 0,3, `RETURN_MIN_RISK` 0,5, `MAX_REASONS` 2.
- **Règle du verdict** : PARTIR si risque ≤ 0,3 ; RENTRER si ≥ 0,5 ou aucune heure favorable dans les 24 h ; sinon ATTENDRE. Le verdict ne lit pas la porte : l'écran montre les deux (un manque d'eau ou de radio fait de toute façon monter le risque).
- **Scénario** : 2 h à pied à 14 h → ATTENDRE jusqu'à 18 h ; 4 jours → RENTRER (sans QrX16 : 6 L pour 24 L). Porte : foulard absent, donc départ bloqué tant que le foulard manque.
- **Vérifié** : commande de l'en-tête (130 tests) ; `npm run check` vert, couverture 100 % lignes, 95,9 % branches ; test « Radio à 18 %. Insuffisant pour 4 jours. » → départ refusé.
- **Pas fait** : rien hors plan.

## S005 — Coque smartphone, jetons de design et tests du DOM — 2026-12-03 22h34

- **Fait** : `src/ui/styles/` (`tokens.css`, `shell.css`, `mission.css`), `screen.ts`, `mode.ts`, `shell.ts`, `screens/mission.ts`, `src/main.ts`, `index.html` sémantique sans script en ligne.
- **Contrat** : un fichier `src/ui/screens/x.ts` exporte `screen: UiScreen = { id, label, order, mount(root, context) }` ; `mount` renvoie son nettoyage. `context = { store, mission, rng, now }`. La coque l'affiche sous `#id`, met `label` en `<h1>`, trie par `order` puis `id`. Construire le DOM avec `h(tag, attributs, ...enfants)` de `screen.ts` (les textes deviennent des nœuds texte).
- **Emplacements** : `mountShell(...).slots.sos | mascot | alert` (`[data-slot]`), vides et masqués tant qu'on n'y met rien ; `alert` couvre tout l'écran.
- **Modes** : `<html data-mode="day|night|fatigue">` ; nuit de 19 h à 6 h, fatigue si un score de vigilance < `SCORE_SLOW_THRESHOLD` (50). En fatigue, tout élément marqué `data-detail` disparaît et les textes grossissent (`--scale`).
- **Jetons** : `--color-{bg,surface,text,muted,rule,accent,on-accent,info,ok,warn,danger,focus}`, `--space-1…6`, `--text-xs…xxl`, `--font-instrument`, `--font-readout`, `--target-min` (44 px), `--rule`, `--rule-strong` ; classes `.label`, `.readout`. Aucune couleur en dur dans un écran.
- **Store** : mémoire en `npm run dev` (pas de PHP), HTTP une fois construit (`import.meta.env.DEV`).
- **Test du DOM** : première ligne `// @vitest-environment happy-dom` ; monter avec un `createMemoryStore`, une heure fixe (`new Date(2026, 11, 3, 14, 5)`), `rng: () => 0.5` ; changer d'écran avec `location.hash` puis attendre l'événement `hashchange` (voir `shell.test.ts`).
- **Vérifié** : `npx vitest run src/ui src/main.test.ts` (48 tests) ; `npm run check` vert (374 tests, 100 % lignes) ; `npm run build` ; app regardée dans le navigateur (bureau jour, nuit, fatigue ; mobile 375 px sans défilement horizontal ; écran inconnu, focus sur le titre ; console sans erreur).
- **Critère « un fichier suffit »** : `shell.test.ts` compte les fichiers de `src/ui/screens/` et monte un module d'écran ajouté.
- **Pas fait** : avis 🧑 de Dimitri sur le rendu (demandé, non bloquant) ; aucun écran autre que Mission.
- **Plus tard** : brancher SOS, mascotte et alerte sur les emplacements touchera `src/main.ts` : un plan à la fois, ou un dossier découvert comme les écrans.

## S017 — Casse-briques : le moteur — 2026-12-03 22h30

- **Fait** : `src/domain/breakout.ts` (règles pures, terrain 100×100, aucune horloge ni `Math.random()`).
- **Forme de l'état** (`Game`) : `bricks` (`id` `heure-<h>` ou `tache-<id>`, `kind` hour|task, `x y w h`, `hp`, `maxHp`), `paddleX` (centre ; largeur 20, haut à y=93, hauteur 2), `ball` (`x y vx vy`, rayon 1,5, vitesse 55 u/s, l'axe y descend), `elapsedMs`, `status` playing|won|timeout, `totalBricks`, `broken`, `lost`, `returnTimes`. Constantes exportées (`FIELD`, `BALL_RADIUS`, `PADDLE_*`, `GAME_DURATION_MS`…) pour que l'interface fasse l'échelle.
- **API** : `createGame(mission, rng, { lateTaskIds? })` · `step(jeu, { move }, dtMs)` · `reflexScore(jeu)`. `move` va de -1 à 1 (clavier ±1, pointeur analogique), constant sur le pas ; `step` ne modifie pas le jeu reçu et rend une partie finie telle quelle.
- **Mur** : une brique par heure de prévision (24, dureté 1/2/3 coups selon sol < 35 / < 55 / ≥ 55 °C) + une brique à 1 coup par tâche en retard, 8 colonnes. `Mission` ne dit pas quelles tâches sont en retard : par défaut toutes (7 briques) ; l'écran peut passer `lateTaskIds` tiré de `SharedState.tasksDone`.
- **Physique** : pas découpé en tranches de 10 ms (la balle avance de 0,55 au plus : jamais de traversée, même avec un grand `dtMs`) ; une brique touchée par tranche ; renvoi de raquette d'angle ±60° selon l'endroit touché ; balle perdue = nouvelle balle sur la raquette, ±20° en alternance. Seul le hasard de `createGame` (angle de la première balle, ±35°) varie.
- **Score** (entier 0–100) : 60 % part du mur cassée + 20 % balles gardées (0 à 5 pertes) + 20 % régularité des renvois (1 − écart-type/moyenne des écarts entre renvois, 0 sous 3 renvois). Une partie sans rien casser ni perdre vaut donc 20.
- **Vérifié** : `npx vitest run src/domain/breakout.test.ts` (49 tests : bords, raquette, briques dures, anti-traversée à 1000/2500/29 000 ms, fin à 30 s, score, partie rejouée à l'identique) ; `npm run check` vert, couverture 100 % lignes.
- **Pas fait** : aucune interface (S018 et suivants) ; le score n'est pas envoyé au QG (`vigilance.reflexes`, action S001 déjà là).

## S015 — Table des risques et croupier : les règles — 2026-12-03 22h35

- **Fait** : `src/domain/casino/wheel.ts`, `dealer.ts`, `chips.ts` et leurs tests (51 tests), réutilisant `assessRisks`, `RISK_OUTCOMES` et `RISK_OUTCOME_LABELS` de S006.
- **Roue** : `buildWheel(assessments): WheelSector[]` (`{ outcome, label, probability, start, end }`, bout à bout de 0 à 1) · `spin(sectors, rng)` · `simulateRaids(sectors, rng, count = 100): Record<RiskOutcome, number>` · `describeFrequencies(counts)` → « Coup de chaleur : 34 sur 100 raids comme celui-ci ».
- **Règles des cartes** : une main = `HAND_ROUNDS` 5 tours. Le croupier tire une carte de 1 à 10 et annonce sa valeur, vraie ou bluffée (toujours plus haute ; pas de bluff sur le 10). L'explorateur le croit ou le défie : juste s'il défie un bluff ou croit une annonce vraie.
- **L'IA en une phrase** : le croupier bluffe d'autant moins que vous le défiez souvent, et un peu plus quand vous hésitez (bluff = 0,6 × (1 − part de défis, partie de 50 %) + 0,1 si réaction moyenne > 3 s, borné à 0,1–0,7).
- **Croupier** : `FRESH_MEMORY`, `dealRound(memory, rng): Round` (`{ card, announced, bluff }`) · `judge(round, { challenge, reactionMs }): { correct, reactionMs }` · `remember(memory, decision)` · `bluffRate(memory)`, `challengeRate(memory)` · `vigilanceScore(results): 0–100 | null` (70 % justesse, 30 % vitesse : 1 s et moins = plein, 5 s et plus = zéro), prêt pour `/vigilance/cartes` (`null` sans tour joué).
- **Jetons** : `startingChips(gauges)` = marge des jauges eau et énergie au-dessus de `RESERVE_PERCENT` 40, un jeton par 5 points (mission : 3 eau, 6 énergie) · `earnForTask(stack)` +1 de chaque · `placeBet(stack, { kind, amount }): ChipStack | null` · `settleBet(stack, bet, won)` (gain ×2). Aucune monnaie.
- **Vérifié** : `npx vitest run src/domain/casino` (51 tests, dont « bluffe moins contre un joueur qui défie toujours », sur 2000 tours) ; `npm run check` vert, 100 % lignes et branches sur les trois modules ; aucun `Math.random`.
- **Pas fait** : écrit sans sous-agents (trois petits modules, plus rapide d'un seul tenant). Les jetons ne sont pas encore persistés dans `SharedState` : à décider par le plan d'interface du casino.

## S002 — Terminal de bout en bout — 2026-12-03 22h26

- **Fait** : `src/term/layout.ts` (80 colonnes : `visibleWidth`, `fit`, `padEnd`, `wrap`, `frame`, `gauge`, `table`, `paint`, `block`), `segments.ts` (`TermScreen`, `renderScreen`), `screens/accueil.ts`, `bundle.ts` (+ greffon de `vite.config.ts`, `base: './'`), `server/index.php`, `server/etat/.htaccess`, `server/server.test.ts`, couverture PHP en CI (D-020).
- **Segments** (6 types, une variante = texte ou liste de segments) : `{text}` · `{match: clé, cases, otherwise}` · `{range: clé, steps:[{atLeast, then}], otherwise}` · `{age: clé d'heure, steps, otherwise}` (âge en ms) · `{first: enregistrement, equals, cases, otherwise}` (prochaine tâche) · `{insert: clé | '@base', width, pad?}` (caractères hors latin remplacés par `?`). Clés en chemin pointé.
- **Déclarer un écran** : un fichier `src/term/screens/x.ts` qui exporte `screen: TermScreen` (`path: '/x'`, `title`, `segments` construits avec `layout.ts`, `animation?: {delayMs, frames}` jouée avant l'écran, 8 s au plus). Il apparaît seul dans l'accueil et dans `dist/`. Chemins avec `/` final (D-021).
- **`dist/`** : `app.html` (page web), `index.php` (routeur), `term.json` (écrans, actions dépliées par paramètre, état initial), `etat/` (`.htaccess`, `etat.json` créé au premier `POST`), un dossier `<chemin>/index.php` d'une ligne par écran, action et `api/etat`.
- **Lancer en local** : `npm run build` puis `php -S 127.0.0.1:8080 -t dist`, et `curl.exe -s http://127.0.0.1:8080/`.
- **Vérifié** : `REQUIRE_PHP=1 npx vitest run src/term server` (123 tests, dont 28 contre `php -S` : sortie identique octet pour octet à `renderScreen`, état identique à `applyAction`, refus sans changement d'état) ; deux défauts injectés exprès dans le PHP font échouer ces tests ; `npm run check` vert ; `curl.exe` à la main (accueil en 42 ms, 80 colonnes) ; PR #12 : gate vert, nouveau code 97,7 %, PHP 96,4 %.
- **Pas fait** : rien testé sur l'Apache de l'IUT (S003) : `etat/.htaccess` et la redirection des chemins sans `/` final restent à constater. Un chemin inconnu tombe sur le 404 d'Apache (HTML), pas sur celui du routeur.
- **À aligner** : `src/store/http-store.ts` (S004) appelle `api/etat` et `.<chemin>` sans `/` final ; sur Apache, ses `POST` seraient sans doute redirigés en `GET` (405). Il faut ajouter le `/` final (D-021).
- **Plus tard** : page 404 en texte via `.htaccess` si `AllowOverride` le permet (à sonder, une directive refusée met tout le dossier en erreur 500).

## S003 — Déploiement sur le serveur de l'IUT — 2026-12-03 22h57

- **Fait** : site en ligne sur https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/ (premier dépôt par `scp`, clé SSH du poste) ; `npm run deploy` (= `npm run build` puis `scp -r -P 6666 dist/. paped@162.38.222.93:public_html/NuitInfo/`) ; `Docs/DEPLOIEMENT.md` ; harnais `npm run e2e` ; AGENTS.md §2 et §5, README.
- **Commande de dépôt** : `npm run deploy`. Le login `paped` est écrit dans `package.json` (pas une variable d'environnement : npm sous Windows lance `cmd.exe`, la syntaxe `$VAR` ne marcherait pas partout ; ce n'est pas un secret). `etat/etat.json` n'est jamais dans `dist/`, donc jamais écrasé. Rien n'est supprimé sur le serveur.
- **Forme du harnais e2e** : un flux = un fichier `tests/e2e/<flux>.e2e.ts` (hors `npm test`, config `vitest.e2e.config.ts`, fichiers en série). Il importe `tests/e2e/support.ts` : `call(chemin, champs?)` (GET, ou POST de formulaire si `champs` ; ne suit pas les redirections ; rend `{status, type, text, ms, location}`), `lineWidths(texte)` (largeur sans ANSI), `readState()` (`api/etat/`). Un flux qui écrit remet l'état comme il l'a trouvé (`afterAll`). Lancer : `SITE_URL=https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/ npm run e2e` (PowerShell : `$env:SITE_URL = '…'`).
- **Constaté sur le vrai Apache** (PHP 8.5.4, Apache 2.4.67) : (1) `etat/etat.json` → 403 ✔ ; (2) chemin sans `/` final → **301 HTML** vers le chemin avec `/` ; `POST` sans `-X` suivi par `-L` redevient `GET` (« Méthode non permise »), `--post301` le garde ; (3) chemin inconnu → **404 HTML d'Apache** (`text/html`), pas le 404 texte du routeur ; (4) racine 0,1 s, 80 colonnes, sans `<`. Le routeur tourne sous le compte `paped`.
- **Vérifié** : `curl.exe -sL --max-time 10 <adresse>` (nom, propos, commandes, sans `<`) ; `npm run e2e` contre le site en ligne (3 fichiers, 8 tests) ; `npm test` vert sans `SITE_URL` ; `npm run check` vert.
- **Pas fait** : 404 HTML d'Apache non corrigé (`server/` figé, plan dédié) ; pas testé depuis un autre réseau que celui de la machine de dev.
- **Plus tard** : (a) un `.htaccess` à la racine (`ErrorDocument 404 "…"` texte, `DirectorySlash Off` à sonder : une directive refusée donne une 500 sur tout le site) ; (b) fait depuis par S004 (`/` final dans `http-store.ts`) ; (c) S011 ajoute ses flux dans `tests/e2e/`.

## S004 (suite) — `/` final sur les appels au serveur — 2026-12-03 22h55

- **Fait** : `http-store.ts` lit `api/etat/` et envoie les actions à `./<chemin>/` (`actionUrl`, un seul `/` final, relatif) ; sans cela Apache redirige et un `POST` devient un `GET` (D-021). `src/main.test.ts` attendait l'ancienne adresse : mis à jour.
- **Vérifié** : tests de régression qui échouent sur l'ancien code ; `npm run check` vert (606 tests, 100 % lignes) ; contre `php -S 127.0.0.1:8080 -t dist` après `npm run build` : `GET api/etat/` et `POST taches/citerne/fait/` répondent en JSON (le serveur PHP intégré ne redirige pas : la redirection Apache reste à voir sur l'IUT, S003).

## S013 — Toktok : règles de réaction et réglages — 2026-12-03 22h42

- **Fait** : `src/domain/mascot.ts` (module pur) et `mascot.test.ts` (82 tests).
- **Entrée** : `react(situation, settings, history, now): Intervention | null`. `Situation` = `porte {check: GateCheck}` · `depart-bloque {check}` · `tache-reussie {task, next: NextTask|null}` (`nextTask`) · `inactivite {idleMs, vigilance}` · `alerte {alertId}`. L'appelant passe `alerte` dès que `topAlert` n'est pas `null` : Toktok se tait alors toujours.
- **Sortie** : `Intervention { situation, text (court), help: Help|null, at }`. `Help` = `tache {taskId, label}` (raccourci) · `explication {text}` · `vigilance {game: reflexes|cartes, label}`. L'appelant garde `{ lastAt: intervention.at }` comme historique (`INITIAL_HISTORY` au départ).
- **Réglages** : `MascotSettings { mode: normale|reduite|muette, level: discrete|moderee|bavarde|clippy }`, `DEFAULT_SETTINGS` (normale, moderee), listes `MASCOT_MODES`, `MASCOT_LEVELS`. Délai minimal / seuil d'inactivité (`LEVEL_RULES`) : discrète 10 min / 20 min · modérée 3 / 10 · bavarde 1 / 5 · Clippy 20 s / 1 min ; Clippy préfixe « Toc toc toc ! ».
- **Règles** : muette → jamais ; réduite → seul un départ bloqué passe ; un départ bloqué échappe au délai (demandé par l'explorateur), les autres le respectent.
- **Aides** : ligne rouge eau → tâche `citerne`, batterie → `panneaux` ; radio, trousse, foulard, position → explication ciblée (aucune tâche ne les corrige). Première ligne rouge dans l'ordre de la porte.
- **Vérifié** : `npx vitest run src/domain/mascot.test.ts` (82 tests) ; `npm run check` vert. Critères : muette → `null` (it.each situations × niveaux) ; départ bloqué par l'eau → aide vers `citerne` (aussi avec la vraie `checkGate`).
- **Pas fait** : rien hors plan. **Plus tard** : le raccourci vers une tâche déjà faite n'est pas filtré (la situation ne porte pas l'état) ; texte de l'interface, mémorisation des réglages et dessin : S014.

## S008 — Écran Verdict, alerte plein écran, bouton SOS — 2026-12-03 22h45

- **Fait** : `src/ui/screens/verdict.ts` (+ `verdict.css`), `src/ui/alert-overlay.ts`, `src/ui/sos.ts` (+ `alerte.css`) et leurs tests. Verdict = mot + forme (`DECISION_SHAPES` ▲ / ❚❚ / ■) + couleur, deux raisons, fenêtre ; la sortie annoncée dans l'état préremplit durée et moyen, deux `<select>` permettent d'en essayer une autre. Heure = `localHour` (Namib).
- **Branchement** : `src/main.ts` appelle `mountSos(shell.slots.sos, context)` et `mountAlertOverlay(shell.slots.alert, context)` (seul fichier hors périmètre touché, 5 lignes). Les deux prennent un `Ticker` (30 s) pour suivre l'heure.
- **Alerte** : `role="alertdialog"`, `aria-modal`, frères de l'emplacement en `inert`, Tab piégé sur l'unique bouton, focus rendu à l'acquittement (`acknowledgeRequest` via le store). Animation par alerte (`alert--orage|serpent|chaleur`), coupée sous `prefers-reduced-motion`.
- **SOS** : `SOS` → `Confirmer le SOS` / `Annuler` → `/sos` ; actif : `Annuler le SOS` → `/sos/annuler`. Proposition QrX16 quand `needsReturnProposal`.
- **Identifiants de test** : `verdict`, `verdict-word`, `verdict-reasons`, `verdict-window`, `alert-action`, `sos-open`, `sos-confirm`, `sos-abort`, `sos-cancel`, `sos-status`, `sos-return` ; sélecteurs `#verdict-duree`, `#verdict-mode`.
- **Déclencher une alerte en dev** : console du navigateur, `Date.now = () => Date.UTC(2026,11,3,18,5)` (20 h au Namib → serpent ; 12 h UTC → chaleur), puis toute action (ex. SOS) ou attendre 30 s.
- **Vérifié** : commande de l'en-tête (22 tests) ; `npm run check` vert (396 tests, 100 % lignes) ; app regardée : verdict PARTIR la nuit, alerte serpent avec reste inerte, acquittement à Entrée, SOS envoyé puis annulable, console sans erreur.
- **Pas fait** : sous l'alerte, le SOS est inerte aussi (l'alerte a une seule action, choix du plan).
- **Plus tard** : la coque affiche l'heure du navigateur (`getHours`) alors que le domaine raisonne en heure du Namib (`localHour`) : 19:05 affiché pour 20 h au Namib.

## S009 — Écran Porte de sortie — 2026-12-03 22h45

- **Fait** : `src/ui/screens/porte.ts` (id `porte`, order 30), `src/ui/silhouette.ts`, `src/ui/styles/porte.css` et leurs tests (26). Durée et mode en gros boutons `aria-pressed`, liste verte/rouge, phrase de blocage = première `reason` rouge de `checkGate`, mot pour mot. « Je sors » désactivé (`aria-describedby="porte-blocage"`) tant qu'une ligne est rouge ; départ `/sortie/depart`, retour `/sortie/retour`, tous deux par le store. En sortie, seul « Je suis rentré » reste.
- **Silhouette** : SVG `aria-hidden` (la liste reste la source lisible), marquée `data-detail` (masquée en fatigue) ; un repère par équipement à son emplacement, conséquence du domaine coupée en deux lignes (`splitReason`).
- **Identifiants de test** : `duree-{2h|demi-journee|4j}`, `mode-{pied|qrx16}`, `porte-ligne-{id}` (`data-ok`), `porte-blocage` (`data-blocked`), `porte-depart`, `porte-retour`, `porte-en-sortie`, `porte-message`.
- **Pour la mascotte** : la racine de l'écran porte `data-blocked="true|false"` et `data-outing="true|false"` ; la ligne rouge se lit par `[data-ok="false"]`.
- **Vérifié** : commande de l'en-tête (26 tests) ; `npm run check` vert (400 tests, 100 % lignes) ; app regardée en nuit (2 h et 4 jours, console sans erreur). Critère : `porte.test.ts` « bloque le départ avec la phrase du domaine ».
- **Pas fait** : écrit sans sous-agents (deux petits fichiers liés). Avec `MISSION`, le foulard manque : le départ est toujours bloqué dans l'app.
- **Plus tard** : pouvoir cocher un équipement pris (le paquetage est figé dans `MISSION`), sinon la démo ne montre jamais un départ accepté.

S022 (préparation) — 2026-12-03 23h08 : la clé des paliers (`range`, `age`) s'appelle désormais `show` au lieu de `then`, dans `src/term/segments.ts`, `server/index.php` et les tests (D-023).
S022 (préparation) : vérifié par `REQUIRE_PHP=1 npx vitest run src/term server` (129 tests), `npm run check`, `npm run build` et `curl.exe` contre `php -S` ; `git grep` ne trouve plus aucune clé `then` dans le code.
S022 (préparation) : S011 doit se recaler (`then:` → `show:` dans ses écrans) ; le segment « heure locale » reste à faire, sur GO de l'orchestrateur.

## S010 — Écrans Prochaine tâche, jauges du camp et statut QG — 2026-12-03 22h46

- **Fait** : `src/ui/gauge.ts` (`gauge(label, valeur, basse)` : `role="meter"`, `aria-valuenow/min/max/valuetext`, `data-low` ; `campGaugesPanel(jauges)` : énergie, eau, abri + annonce `role="status"` des jauges basses), `screens/tache.ts` (`order: 0`, accueil), `screens/qg.ts` (`order: 90`), `styles/tache.css` (jetons seuls, classe `.big-button`).
- **Tâche** : `nextTask` du domaine ; preuve « Fait » ou pas de valeur (−/+ selon l'unité : 10 L, 1 °C, 5 %, puis Valider → `/taches/{id}/valeur`), aucun champ de saisie. « Pas fait » envoie `/defait` (signe de vie) et montre la suivante pour la visite ; quand toutes les restantes sont passées, on revient à la première. En fatigue, seuls la tâche et son bouton principal restent (`data-detail` sur « Pas fait » et les jauges).
- **Pour la mascotte** : l'écran émet `tache-reussie` (`TASK_SUCCESS_EVENT`, remonte le DOM, `detail.taskId`) à chaque tâche réussie.
- **QG** : statut `hqReport` (`data-status`), raisons, dernier point de `mission.gpsTrace`, dernier signe de vie à l'heure du Namib, message du QG en texte seul, journal `Titre : taskResult` (pas d'heure par tâche : l'état n'en garde pas).
- **Identifiants de test** : `task` (`data-task-id`, `data-reason`), `task-done`, `task-skip`, `task-plus`, `task-minus`, `task-value`, `task-submit`, `task-error`, `task-none`, `gauges`, `gauges-status`, `hq-status`, `hq-gps`, `hq-life`, `hq-message`, `hq-journal`.
- **Sans recharger** : les deux écrans s'abonnent au store (le store HTTP relit le serveur tant qu'il a un abonné) ; un test prouve qu'une tâche faite dans le store disparaît de l'écran.
- **Test modifié** : `src/main.test.ts` attendait « Mission » en premier écran ; il vérifie désormais que le titre est celui du premier onglet (le plan met Tâche en premier), sans rien assouplir d'autre.
- **Vérifié** : commande du plan (29 tests) ; `npm run check` vert (403 tests, 100 % lignes) ; app regardée (`vite`, nuit) : Valider passe à la tâche suivante, QG à jour, console sans erreur.
- **Pas fait** : le statut QG ne se recalcule qu'à chaque événement du store (pas de minuteur propre) ; en mémoire (`npm run dev`), il ne bascule pas seul en SILENCE.
- **Plus tard** : garder l'heure de chaque tâche dans l'état pour un vrai journal horodaté (`formatJournalEntry`).

## S016 — Table des risques : l'interface — 2026-12-03 22h57

- **Fait** : écran `#casino` « Table des risques » (`src/ui/screens/casino.ts`, `order: 70`), `src/ui/casino/wheel-view.ts` (roue en SVG, sans canvas), `cards-view.ts`, `src/ui/styles/casino.css` et leurs tests du DOM (30 tests). Aucune règle recalculée : tout vient de `domain/casino`, `risk`, `camp`.
- **Roulette** : raid évalué = sortie annoncée dans l'état, sinon `DEFAULT_PLAN` (2 h à pied), à l'heure courante. Secteurs `sectorPath` à la taille des probabilités, lancer animé en CSS (`--turn`, `nextRotation` : 4 tours puis le milieu du secteur sous le repère), « Rejouer 100 raids » → `describeFrequencies`. Dessous : chaque risque, sa probabilité et ses facteurs (`data-detail`).
- **Jetons** : `startingChips(campGauges(state))`, mise d'un jeton (eau ou énergie) sur « rien à signaler » à chaque lancer (`placeBet`/`settleBet`). Pile locale à l'écran, non persistée.
- **Cartes** : apparaissent après le premier lancer ; « Je le crois » / « Je le défie », réaction mesurée par `now` du contexte ; fin de main → `POST /vigilance/cartes { score }` par le store, message d'envoi ou d'erreur. Le croupier garde sa mémoire d'une main à l'autre.
- **Accessibilité** : boutons natifs (clavier), résultats dans des `role="status"`, focus déplacé en fin de main ; résultat de la roue lu tout de suite, montré visuellement à l'arrêt (2 s) ; `prefers-reduced-motion` : la roue saute, le résultat apparaît en fondu.
- **Démo déterministe** : dans un test, `screen.mount(root, { store: createMemoryStore(...), mission: MISSION, rng: () => 0.5, now })` ; avec `rng: () => 0.5` et des réponses « je le crois » en moins d'une seconde, le croupier ne bluffe jamais : score 100 (voir `casino.test.ts`). Lente (> 3 s) et crédule : il bluffe aux trois derniers tours, score 28 (`cards-view.test.ts`).
- **Vérifié** : `npx vitest run src/ui/screens/casino.test.ts src/ui/casino` (30 tests) ; `npm run check` vert (633 tests, 100 % lignes) ; app regardée sur `npm run dev` (mode nuit) : roue, mise, main complète, « Score 80 envoyé au QG. », console sans erreur.
- **Pas fait** : jetons non persistés dans `SharedState`, ni gagnés par les tâches dans l'écran (`earnForTask` inutilisé) ; pas de rendu `curl` du casino.
- **Plus tard** : persister les jetons si l'équipe le veut (touche `state.ts`, `actions.ts` et le PHP) ; choisir la durée et le mode du raid depuis la table.

## S018 — Test de réflexes : l'interface du casse-briques — 2026-12-03 22h59

- **Fait** : `src/ui/breakout-view.ts` (dessin canvas fin, étiquettes `14h 70°` ou id de la tâche, éclats + secousse à la casse, contour fixe avec `prefers-reduced-motion`, couleurs lues dans les jetons CSS, `animationFrameLoop` borné à 100 ms par image), `src/ui/screens/reflexes.ts` (écran `#reflexes`, ordre 60), `src/ui/styles/reflexes.css`.
- **Écran** : intro (à quoi sert le test), partie de 30 s, résultat en clair dans un `role="status"`, score envoyé par `store.send` sur `/vigilance/reflexes`. Briques de tâches = `overdueTasks(état, now)`. Issue de secours « Passer le test sans jouer » (rien n'est envoyé).
- **Commandes** : flèches ou A/D, souris et doigt (événements pointeur, `touch-action: none`) ; pause par Échap, bouton, perte du focus ou onglet caché.
- **Démo** : `npm run dev`, onglet Réflexes, « Commencer la partie ». Identifiants de test stables : `reflexes-start`, `reflexes-skip`, `reflexes-pause`, `reflexes-restart`, `reflexes-hud`, `reflexes-status`, `reflexes-field`.
- **Pour tester** : `createReflexesScreen({ loop, reducedMotion, canvasContext })` accepte une boucle et un contexte 2D simulés (voir `reflexes.test.ts`).
- **Vérifié** : `npx vitest run src/ui/screens/reflexes.test.ts src/ui/breakout-view.test.ts` (32 tests, dont le score arrivé dans `vigilance.reflexes`) ; `npm run check` vert (638 tests, 100 % lignes) ; `npm run build` ; une vraie partie dans le navigateur (pause Échap, score 32 envoyé, le cockpit passe en mode fatigue), console sans erreur.
- **Pas fait** : canvas à résolution fixe 600 px (pas de `devicePixelRatio`) ; pas regardé sur un vrai téléphone tactile.
- **Plus tard** : garder le meilleur score plutôt que le dernier (l'action écrase la valeur).

## S019 — Carte du raid et trace en 3D — 2026-12-03 23h13

- **Fait** : `src/domain/track.ts` (distance, montée, descente, pauses, eau bue, état à une minute du rejeu ; marche simulée à 3,5 km/h, pause de 15 min par heure, 0,8 L/h en marche et 0,3 L/h à l'ombre, altitude lue sur le relief passé en paramètre) ; `src/ui/map/terrain.ts` (dunes à graine fixe, grilles, projections 2D et 3D, caméra) ; `src/ui/map/scene.ts` (adaptateur `three`, rendu sur demande, sans boucle) ; écran `carte` (order 60) : météo de l'heure, carte, curseur de rejeu, chiffres. **3D et repli 2D livrés.**
- **Repli 2D (SVG)** quand WebGL manque, quand `prefers-reduced-motion` est actif, ou si le chargement de la scène échoue.
- **Poids** : premier JS 35,9 kB (14,4 kB gzip) sans `three` ; `scene-*.js` 534 kB (132 kB gzip) chargé seulement à l'ouverture de la carte en 3D (pas de `modulepreload` dans `app.html`).
- **Types de `three`** : le paquet n'en fournit pas ; `src/ui/map/three.d.ts` déclare le seul sous-ensemble utilisé (D-025).
- **Vérifié** : commande de l'en-tête (43 tests carte + trace) ; `npm run check` vert (796 tests, 99,8 % lignes) ; `npm run build` puis `grep` : aucun marqueur `three` dans `index-*.js` ; app regardée (3D de nuit, rejeu à 100 min : 5 km, 1 pause, 1,2 L ; repli 2D en coupant WebGL ; console sans erreur).
- **Pas fait** : pas de sous-agents (modules enchaînés) ; la 3D ne suit pas un changement de mode jour/nuit sans rouvrir l'écran ; pas de repère du camp en 3D (la trace part du camp et y revient).
- **Plus tard** : relier la position à `state.outing` (sortie en cours) ; regard 🧑 de Dimitri sur le rendu 3D.

## S011 — Écrans curl du cockpit et actions — 2026-12-03 23h07

- **Fait** : `src/term/screens/verdict.ts`, `porte.ts`, `taches.ts`, `statut.ts` ; `src/term/nav.ts` (`baseLine()` = `B=<adresse du serveur>`, `footer(chemin)` = navigation) ; `src/term/plan.ts` (`byPlan(render)` choisit la variante d'après `outing.duration`/`outing.mode`, 2 h à pied par défaut ; `OUTING_PLANS`, `planLabel`) ; `unstyled()` dans `layout.ts` ; cas ajoutés à `server/server.test.ts`.
- **Chemins** : `verdict/`, `porte/`, `taches/`, `statut/` (+ accueil). **Commandes affichées** (bash, `${B}` = adresse) : `curl -X POST ${B}taches/<id>/fait/` · `curl -d valeur=N ${B}taches/<id>/valeur/` · `curl -X POST ${B}taches/<id>/defait/` · `curl -d duree=4j -d mode=qrx16 ${B}sortie/depart/` · `curl -d "texte=…" ${B}qg/message/` · `curl -X POST ${B}sos/annuler/`.
- **Règles pré-rendues** : prochaine tâche = segment `first` dans l'ordre de `nextTask` (comparé aux 128 combinaisons) ; jauges = `campGauges` (un palier par valeur de citerne) ; statut = `hqReport` pour chaque palier d'âge × réflexes × cartes ; porte = `checkGate` ; verdict = `decideRaid`/`assessRisks` pour chaque plan.
- **Relais S022/S012** : `verdictAt(plan, hour): string[]` (cadre de détail + tableau des risques) et `hourCell(plan, hour): string` (case du tableau) dans `screens/verdict.ts` : une variante par heure, prête pour un `match` sur l'heure locale ; `STATUS_REFERENCE_NOW` et `statusSegment()` dans `screens/statut.ts`.
- **Vérifié** : `REQUIRE_PHP=1 npx vitest run src/term server` (dont 4 écrans identiques octet pour octet via `php -S`, et `POST taches/panneaux/fait/` qui change l'écran et `api/etat`) ; `npm run check` vert ; `curl.exe` contre `php -S` : 5 chemins en 200, < 30 ms, 80 colonnes, aucune balise.
- **Pas fait** : flux e2e des écrans du cockpit, repris par S022 (chemins : `verdict/`, `porte/`, `taches/`, `statut/`, puis `POST taches/<id>/fait/` relu sur `taches/` et `api/etat/`). Écarts terminal ↔ web restants : pas de verdict « maintenant » (tableau des 24 h + détail à 14 h), statut sans le RALENTI dû aux tâches en retard (dit sur l'écran), aucune alerte déclenchée par l'heure affichée.
- **Revue (correctif)** : une commande `curl` complète par ligne (pied de page compris) ; `B=` (bash) et `$B='…'` (PowerShell 7) en tête de chaque écran ; `porte/` et `verdict/` disent « SORTIE EN COURS » quand `outing.active` ; « jauge basse » de la prochaine tâche suit le relevé (`range` calculé par `nextTask`) ; relevés d'exemple dans les commandes. Test commun : chaque commande de chaque écran se copie telle quelle, `B` défini avant.
- **Relais** : les commandes suivies d'une parenthèse d'explication ne se copient pas ligne entière en bash ; un `#` avant la parenthèse passerait en bash comme en PowerShell (à reprendre par S022 et S012).
- **Plus tard** : un texte accentué envoyé par `curl.exe` depuis Git Bash part dans un encodage non UTF-8 et est refusé ; l'exemple affiché reste en ASCII.

## S014 — Toktok : dessin, bulles, réglages, accessibilité — 2026-12-03 23h20

- **Fait** : `src/ui/mascot/toktok.ts` (ténébrion dessiné en SVG, bulle, aide, tapotement), `watch.ts` (observe et appelle `react`), `settings.ts` (panneau + `localStorage`), `src/ui/styles/mascotte.css`, et leurs tests (45). Branché dans `src/main.ts` (2 lignes : import + `mountToktok(shell.slots.mascot, context)`, avant l'alerte), seul fichier hors périmètre.
- **Situations et comment les provoquer** : arrivée sur la porte (onglet « Porte de sortie », la ligne rouge du foulard + « Pourquoi ? ») · départ bloqué (appui sur « Je sors » grisé ; en 4 jours à pied, l'eau manque → « Aller à : … » mène à `#tache`) · tâche réussie (« Fait » sur l'écran Tâche, événement `tache-reussie`) · inactivité (10 min sans signe de vie en modérée, 1 min en Clippy ; contrôlé toutes les 30 s) · alerte (Toktok disparaît, se tait, ne prend pas le focus).
- **Réglages** : clic sur Toktok → Présence (présente, réduite, muette), curseur discrète ↔ bavarde, case « Mode Clippy ». Mémorisés sous `namib121.toktok` ; sans stockage, défauts sans erreur. Échap ferme le panneau (focus rendu au bouton) puis la bulle ; annonces `aria-live="polite"` ; aucun son ; `prefers-reduced-motion` → pas de classe `toktok--tapping`.
- **Identifiants de test** : `toktok`, `toktok-toggle`, `toktok-bubble`, `toktok-text`, `toktok-help`, `toktok-close`, `toktok-live`, `toktok-settings`, `toktok-mode-{normale|reduite|muette}`, `toktok-level`, `toktok-level-name`, `toktok-clippy`.
- **Vérifié** : `npx vitest run src/ui/mascot` (45 tests, dont « garde le niveau de bavardage d'un chargement à l'autre » et « aucune animation ne tourne avec prefers-reduced-motion ») ; `npm run check` vert ; app regardée (`vite`, nuit) : bulle à l'arrivée sur la porte, « Pourquoi ? », réglages, Échap, muette conservée après rechargement, console sans erreur.
- **Pas fait** : le départ bloqué n'est vu qu'à la souris ou au toucher (`pointerdown` : un bouton désactivé n'est pas atteignable au clavier) ; au clavier, l'arrivée sur la porte dit déjà la même ligne rouge. Les aides « Jeu des réflexes » et « Jeu des cartes » mènent à `#reflexes` et `#casino` (S018, S016) : écran introuvable tant qu'ils ne sont pas fusionnés.
- **Plus tard** : un événement émis par la porte au clic sur « Je sors » bloqué (comme `tache-reussie`) rendrait le départ bloqué accessible au clavier.

## S020 — Accessibilité, légèreté, clins d'œil casino, écran « À propos » — 2026-12-03 23h49

- **Fait** : `src/ui/a11y.test.ts` (chaque écran découvert monté dans la vraie coque avec SOS, Toktok et alerte : un `h1` = libellé, repères, commandes nommées, aucun `tabindex` positif, rien de focalisable sous `aria-hidden`/`inert`, identifiants uniques ; 14 contrastes × 3 modes lus dans `tokens.css`, focus ≥ 3 ; `prefers-reduced-motion` coupé par `tokens.css`). Écran `#apropos` « À propos » (`order: 100`, dernier onglet) : projet, équipe, cinq défis avec lien vers `#casino` et `#reflexes`, commandes `curl` avec l'adresse de la page. `README.md` : commandes `curl` et tests.
- **Défauts trouvés** : (1) la barre d'onglets débordait (neuf onglets = 699 px) et rognait tout l'écran à 375 px : `shell.css` (`.tabs` défile, `.device` en `minmax(0, 1fr)`) et `shell.ts` ramène l'onglet courant dans la vue ; (2) `--rock-400` (texte atténué de nuit) à 4,4:1 sur la surface : `#8a7d6d` → `#958878` (5,1:1). Aucun autre défaut dans les écrans des autres plans.
- **Introuvable** : web `src/ui/screens/introuvable.ts` (« Rien ne va plus », zéro vert de roulette ; repli de la coque, **pas un onglet** : sans export `screen`), terminal `src/term/screens/introuvable.ts` (**chemin `/introuvable`**, `curl ${B}introuvable/`, écran ordinaire listé à l'accueil, renvoie vers l'accueil et le verdict). Apache renvoie encore son 404 HTML sur un chemin inconnu : un plan ultérieur doit pointer `ErrorDocument` vers ce chemin.
- **Clins d'œil casino (pour le texte du défi CGI)** : page 404 web « Rien ne va plus » avec son zéro vert ; page 404 `curl` du même ton ; œuf `777` (taper trois fois 7 hors d'un champ : « Triple sept ! … la banque, c'est le sable ») ; œuf marque (trois touchers de « Namib 121 » en 1,5 s : « Les jeux sont faits »). Annoncés en `role="status"`, jamais bloquants, aucun argent réel (`src/ui/egg.ts`, branché dans `src/main.ts`).
- **Poids** : premier chargement = `index.html` 0,8 kB + CSS 25,4 kB (5,3 gzip) + JS 70,7 kB (27,3 gzip) ≈ 97 kB (33 kB gzip), aucune police ni image ; `scene-*.js` 534 kB reste chargé à la demande (carte 3D). +3,9 kB de JS dû à S020 (À propos, œufs, repli) ; rien d'inutile à retirer.
- **Vérifié** : `npx vitest run src/ui/a11y.test.ts src/ui/screens/apropos.test.ts src/ui/screens/introuvable.test.ts src/term/screens/introuvable.test.ts` ; `npm run check` vert (1421 tests, 99,9 % lignes) ; `curl.exe` sur `php -S -t dist` : `/introuvable/` en 200, 13 ms, 80 colonnes, sans balise ; app regardée à 375 px (barre défilante, À propos, 404, œuf 777 aux vraies touches), parcours Tab sur la porte : ordre logique, sans piège.
- **Hors plan touché** : `src/main.ts` (+2 lignes : œufs), `src/ui/shell.ts` et `shell.test.ts` (repli, défilement de l'onglet, le test « un fichier par écran » ignore `introuvable.ts`), `src/ui/styles/shell.css`, `tokens.css`.
- **Pas fait** : pas de test serveur dédié (`server/server.test.ts` appartient à S022) ; pas de sons ; palette non redessinée.
- **Plus tard** : neuf onglets défilent, un menu ou des pictogrammes seraient plus lisibles (🧑 Dimitri) ; `ErrorDocument` Apache → `introuvable/`.

## S024 — Décor 3D du poste de pilotage — 2026-12-04 00h20

- **Fait** : `src/ui/cockpit/sky.ts` (ciel pur selon l'heure : hauteur du soleil, palettes jour/crépuscule/nuit mélangées par hauteur, lumière, étoiles, brume) ; `src/ui/cockpit/scenery.ts` (dunes de `terrain.ts` à échelle verticale 0,65, dôme dégradé, soleil, 450 étoiles `seededRng(2026)`, montants du pare-brise collés à la caméra, roulis lent) ; `src/ui/styles/scenery.css` ; `three.d.ts` étendu (D-025).
- **Signature** : `mountScenery(host, { hour: () => number, motion?: 0..1, createRenderer?, loop?, reducedMotion? }) => () => void` (nettoyage). `host` doit être positionné et dimensionné par la coque (le canevas `.scenery` est `position: absolute; inset: 0`, `aria-hidden`, `pointer-events: none`). Le CSS est importé par `scenery.ts` : il arrive avec le morceau chargé à la demande.
- **Comportement** : ≈ 30 images/s au plus ; boucle arrêtée onglet caché ; une image fixe sans mouvement (`prefers-reduced-motion`), repeinte au retour de l'onglet et au redimensionnement ; rien monté (aucune erreur) si WebGL manque ; emplacement de taille 0 : aucun dessin.
- **Réglable** : `hour` (lue à chaque image, ciel recalculé à la minute) ; `motion` ; palettes dans `sky.ts` (`PALETTE_STOPS`), `SUN_ARC` ; relief `DUNE_RELIEF`, `EYE_HEIGHT`, `LOOK_RISE`, brouillard `FOG_*` dans `scenery.ts`.
- **Vérifié** : `npx vitest run src/ui/cockpit` (32 tests : ciel ≠ midi/crépuscule/minuit et reproductible ; fabrique factice : image fixe, boucle arrêtée caché, tout libéré, rien sans WebGL) ; `npm run check` vert (1454 tests, scenery.ts 192/192 lignes) ; rendu regardé dans le navigateur à 12 h 30, 18 h 42 (soleil couchant) et 0 h 30 (étoiles), console sans erreur.
- **Branché** : `src/main.ts`, `mountSceneryLater(slots.scenery)` dans `decorate`, seulement si `layout === 'cockpit'`, par `import()` ; le nettoyage est valable avant la fin du chargement ; `mountScenery` rend aussi le contexte WebGL (`WEBGL_lose_context`).
- **Poids** (`npm run build`) : entrée 78,6 kB (30,3 gzip), sans `three` ; `scenery-*.js` 6,7 kB (3,2 gzip) + `scenery-*.css` 0,1 kB ; `three` reste dans `scene-*.js` 537 kB (132 gzip), partagé avec la carte ; `app.html` ne précharge rien. À 375×812 : aucun canevas, aucun fichier `scen*`/`three` chargé. À 1440×900 : décor derrière les panneaux, ciel jour (12 h 30) et nuit (0 h 12) vus.
- **Pas fait** : rien de bloquant.
- **Plus tard** : 🧑 avis de Dimitri sur le rendu (pointes des dunes, épaisseur des montants, position du soleil) ; densité de pixels non plafonnée (`webglRenderer`, S019) : à plafonner à 2 si un 4K rame.

## S025 — Instruments de bord : cadrans, compas, voyants — 2026-12-04 00h10

- **Fait** : `src/ui/instruments/` (`svg.ts`, `dial.ts`, `compass.ts`, `lamp.ts`, tests voisins) et `src/ui/styles/instruments.css` (graduations, verre, lueur sobre, jetons de `tokens.css` ; aiguilles qui balaient jusqu'à leur valeur, sauf `prefers-reduced-motion`). Retouches : `gauge.ts` (les trois jauges du camp sont des petits cadrans, même rôle `meter` et mêmes libellés), `screens/verdict.ts`, `porte.ts`, `qg.ts`, `tache.css`, `porte.css`, `verdict.css`.
- **Instruments et signatures** : `dial({label, value, min, max, zones: DialZone[], format?, compact?, className?})` → `meter` (zones `{from, to, tone: ok|warn|danger, word, inclusive?}`, la valeur est bornée, le mot de zone est lu dans `aria-valuetext`) · `compass(label, {heading, distanceKm})` + `bearingTo(from, to)`, `farthestPoint(origin, trace)`, `cardinal(heading)` · `lamp(label, 'on'|'off'|'alert', word?)` (forme différente par état : disque, anneau, triangle).
- **Posés** : Verdict (cadran du risque de 0 à 1, paliers `GO_MAX_RISK` et `RETURN_MIN_RISK`, mot « faible / moyen / élevé », verdict en grand dessous) · Porte (voyant « Porte ouverte / fermée » + compas du dernier raid : cap et distance du point le plus loin de la trace GPS depuis le camp ; compas masqué en mode fatigue) · Camp (3 mini-cadrans) · QG (3 voyants OK / Ralenti / Silence, seul le courant est allumé ; cadran des minutes sans signe de vie, paliers `SLOW_AFTER_MS` et `SILENCE_AFTER_MS`, absent tant qu'aucun signe n'est connu).
- **Vérifié** : `npx vitest run src/ui/instruments src/ui/gauge.test.ts src/ui/screens src/ui/a11y.test.ts` ; `npm run check` vert (1498 tests, 99,95 % lignes) ; app regardée à 375×812 (verdict, porte, QG, accueil) : rendu net, console sans erreur. Aucun test existant retiré ni assoupli.
- **Pas fait** : pas regardé à grande taille ni en jour/fatigue (les couleurs viennent de `tokens.css`) ; les écrans Mission, Carte, Réflexes n'ont pas d'instrument (rien dans le domaine qui s'y prête).
- **Plus tard** : le compas pourrait viser le camp pendant un raid en cours (il n'y a pas de position courante dans le domaine) ; 🧑 Dimitri : avis sur le rendu.

## S022 — Heure locale dans le terminal — 2026-12-03 23h51

- **Fait** : segment `{ hours: Variant[24], utcOffset }` (`src/term/segments.ts`, 4 lignes dans `server/index.php`) ; `collapse()` (un segment dont toutes les variantes rendent le même texte devient ce texte) ; `src/term/clock.ts` (`byLocalHour(render)`, `instantAtLocalHour(h)`, `hourText`) ; `verdict/` (décision de maintenant en tête, « à 14 h, heure du Namib », tableau des 24 h dessous), `taches/` (heure en tête, « EN RETARD » par `overdueTasks`), `statut/` (statut `hqReport` avec les tâches en retard, liste des retards, alertes `activeAlerts` avec `curl -X POST ${B}alertes/<id>/acquitter/`) ; explications après une commande derrière un `#` ; `tests/e2e/cockpit.e2e.ts`.
- **Forme du segment, pour S012** : `byLocalHour((hour) => variante)` donne 24 variantes à l'heure du Namib ; l'heure vient du `now` du rendu (PHP : `microtime`), jamais d'une entrée. Une règle du domaine qui lit l'heure se pré-rend avec `instantAtLocalHour(hour)`. Le statut descend jusqu'à `OVERDUE_SLOW_COUNT` tâches en retard par des `first` imbriqués, chaque feuille calculée par `hqReport`.
- **Vérifié** : `REQUIRE_PHP=1 npx vitest run src/term server` ; le PHP rend les mêmes octets que `renderScreen` à 23 h, 0 h, UTC+2, UTC-5 et UTC+14, et sur `verdict/` à 06 h (PARTIR) et 14 h (ATTENDRE) ; un signe inversé dans le PHP fait échouer 6 tests ; une tâche est « EN RETARD » à son heure, pas une heure avant (test par tâche) ; `npm run check` vert ; `npm run build` : `term.json` 447 Ko, écrans en moins de 30 ms via `curl.exe` contre `php -S` ; PR #30 : gate vert, nouveau code 98,9 %.
- **Couverture de `main`, PHP à zéro** : 2052 lignes nouvelles dont 132 non couvertes (94,1 %, API SonarCloud) ; S022 ajoute 56 lignes TS couvertes et 3 lignes PHP → (2111 − 135) / 2111 = **93,6 %** (≥ 84 %).
- **e2e** : `cockpit.e2e.ts` passe contre `php -S` ; il ne tournera contre le site en ligne qu'après le prochain dépôt (`npm run deploy`, non fait ici).
- **Écart terminal ↔ web restant** : une alerte active est listée sur `statut/` avec sa commande, sans prendre tout l'écran comme sur le web.

## S012 — Panache du terminal : ASCII, couleurs, animation — 2026-12-04 00h06

- **Fait** : `src/term/art.ts` (scène de 7 lignes : dunes à deux teintes, soleil, robot mule QrX16 dessinés pour le projet ; palette `tone` sable / ocre / alerte / gras en 256 couleurs ; `banner()`, `duneRule()`), `src/term/screens/veille.ts`, tests `art.test.ts` et `veille.test.ts`.
- **Chemin de l'animation : `veille/`** (`curl ${B}veille/`) : QrX16 traverse les dunes pendant que le soleil se lève, 32 images × 150 ms = 4,8 s (< 8 s), jamais sur la racine. Listé à l'accueil, absent de la ligne de navigation du cockpit.
- **Écrans fixes** : bandeau des dunes en tête de l'accueil ; ligne de dunes en tête de `verdict/`, `porte/`, `taches/`, `statut/`, `introuvable/` ; titre « RIEN NE VA PLUS » en ton alerte ; jauges de `taches/` doublées d'un mot (`ok` en vert, `basse` en rouge). Lignes d'heure locale, retards, alertes (S022) et commandes `${B}…` (D-026) intactes.
- **Vérifié** : `npx vitest run src/term` (745 tests : chaque image ≤ 80 colonnes et sans balise, durée < 8 s sans image coupée, accueil lisible une fois les codes ANSI retirés) ; `npm run check` vert (1672 tests, 99,95 % lignes) ; `curl.exe` contre `php -S` sur `dist/` : `veille/` 5,0 s, 80 colonnes, sans balise ; racine, `verdict/`, `taches/`, `introuvable/` en moins de 40 ms.
- **Pas fait** : rien testé sur l'Apache de l'IUT (l'animation y dépend du vidage progressif de PHP, à constater après `npm run deploy`) ; couleurs vues seulement dans le fichier brut, pas dans un terminal 256 couleurs ; pas de sous-agents (morceaux liés).
- **Plus tard** : `veille/` pourrait montrer l'état réel de QrX16 (charge relevée par la tâche `qrx16`) ; un test e2e qui chronomètre `veille/` contre le site en ligne.

## S023 — Poste de pilotage PC : coque à panneaux inclinés — 2026-12-04 00h05

- **Fait** : plus de téléphone dessiné (`.device` remplit la fenêtre). `src/ui/cockpit/layout.ts` : `mountCockpit` (poste de pilotage) et `mountLayout` (choix de la coque, remontée au passage du seuil) ; `src/ui/styles/cockpit.css` ; `shell.ts` découpé en briques partagées (`mountStatusBar`, `createScreenView`, `createNavLinks`, `createSlots`), `mountShell` inchangé pour la coque compacte ; `main.ts` remplit les emplacements à chaque montage (`decorate`).
- **Seuil** : `COCKPIT_MEDIA = '(min-width: 64rem) and (min-height: 40rem)'`, injecté (`MediaQueryLike`) ; `start(root, inMemory, media)` renvoie un `Layout` (`shell` courant, `destroy`).
- **Instruments permanents** (`PANELS`) : `tache` à gauche, `verdict` au centre (accueil), `porte` et `qg` à droite, `carte` sur la console. Les autres écrans passent au centre par la barre `nav[aria-label="Commandes"]` ; l'ancre d'un instrument permanent garde le verdict et met le focus sur le titre de son panneau (`#panel-<id>-title`).
- **Emplacement décor (S024)** : `shell.slots.scenery`, sélecteur `.cockpit [data-slot="scenery"]` (classe `slot--scenery`), premier enfant de `.cockpit`, `position: absolute; inset: 0; z-index: -1`, `aria-hidden="true"`. Repli CSS en dégradé tant qu'il est vide. À brancher dans `decorate` de `main.ts` **seulement si** `shell.layout === 'cockpit'` (la coque compacte a l'emplacement, masqué).
- **Savoir qu'on vit dans un panneau (S025)** : `root.closest('[data-panel]')` (`data-panel` = id de l'écran, `center` pour le centre) ; chaque `.panel` est un conteneur CSS (`container-type: inline-size`) : `@container (min-width: …)` marche dans les panneaux. Tout le poste : `[data-layout="cockpit"]`.
- **Vérifié** : `npx vitest run src/ui/cockpit/layout.test.ts src/ui/shell.test.ts src/ui/a11y.test.ts` (19 + 13 + 50) ; `npm run check` vert (1441 tests, layout/shell/main à 100 % lignes) ; à l'œil (`vite`, nuit) : 1440×900 poste complet, ancre `#mission` au centre, console sans erreur, aucun id en double ; 375, 768 et 1000 px : coque compacte, sans cadre, `scrollWidth` = largeur ; bascule en direct en redimensionnant ; 1024×768 (jour) et 2560×1440 : aucun panneau hors du cadre (perspective en `vw`).
- **Pas fait** : la carte est à l'étroit dans la console (le canevas 3D ne tient pas en entier, le panneau défile).
- **Plus tard** : 🧑 révisions de Dimitri sur le rendu ; Toktok (`watch.ts`) lit l'ancre pour savoir l'écran courant : sur le poste, l'ancre vide veut dire verdict.

## S027 — Cockpit 3D : instruments réalistes — 2026-12-04 00h40

- **Fait** : `src/ui/cockpit3d/instruments/` (`gauge`, `compass`, `lamp`, `annunciator`, `switches`, `geometry`, `check`, tests voisins) et `src/ui/cockpit3d/panel.ts` (+ test). Données et fonctions pures, sans three ni DOM. Retouches de S025 : `RISK_ZONES`, `SILENCE_ZONES`, `SILENCE_MAX_MIN`, `STATUSES`, `STATUS_LABELS`, `GAUGE_ZONES` exportés, `statusLampStates` extrait de `statusLamps` (même comportement).
- **Instruments → type de la valeur** (`COCKPIT`, `CockpitValues` dans `panel.ts`) : `energy` `water` `shelter` number|null (0–100) · `risk` number|null (0–1) · `silence` number|null (minutes, 0–180) · `decision` RaidDecision · `lastRaid` Bearing|null · `hq` HqStatus · `gate` LampState (`on` = ouverte) · `duration` OutingDuration · `mode` OutingMode · `sos` `'ready'|'armed'|'sent'` · `view` null (bouton « Poste classique »). `null` = pas de mesure.
- **Commandes** : `duration` : `2h` `demi-journee` `4j` (choisit) + `next` (cran suivant) · `mode` : `pied` `qrx16` + `toggle` · `view` : `classic` · `sos` : `cover` (ready↔armed), `press` (armed → POST /sos), `cancel` (sent → POST /sos/annuler).
- **Écrans d'appareils (D-032/D-033)** (`DISPLAYS`, cinq, avec `label`, dessinés par la scène) : `tache` « Carnet de tâches », `carte` « Traceur de carte », `porte` « Navigateur de la porte de sortie », `qg` « Radio du QG » (0,34 × 0,24 m, bas de la planche, y = -0,115, x = ±0,2 et ±0,6), `center` « Ordinateur de bord » (0,5 × 0,26 m, console, y = -0,56). Zones sans chevauchement : planche (-0,8…0,8 × -0,25…0,25) et console (-0,35…0,35 × -0,70…-0,25) ; commandes sur la console.
- **Conventions pour la scène** : angles de `FaceMark` en radians ; sur un `disc`, x, y, radius, size sont des fractions du rayon ; sur un `box`, x et y couvrent la largeur et la hauteur (de -1 à 1), `size` se mesure sur le plus petit côté (convention S026) ; une pose donne position ET rotation absolues du centre de la pièce (pivots déjà calculés par `swing`, `flap`, `lever`) ; rotation `z` antihoraire comme three ; `lit` + `glow` + `color` pour les voyants ; la rose du compas tourne de +cap.
- **Vérifié** : `npx vitest run src/ui/cockpit3d/instruments src/ui/cockpit3d/panel.test.ts` et `npm run check` verts ; `instrumentProblems` prouve pour chaque instrument : pose dans ses bornes, pièces nommées existantes, commandes ↔ pièces cliquables, ≤ 12 pièces, phrase `describe` ; la planche : ids uniques, chacun dans la planche ou la console, sans chevauchement.
- **Pas fait** : rendu jamais vu (pas de scène avant S026 ; aperçu local refusé) ; textes imprimés très petits (lisibles après `lookAt`) ; pas de bouton « Je sors / Je suis rentré » sur la planche (restent sur l'écran `porte`).
- **Contrat** : rien à changer ; manque seulement un texte dynamique sur une face, d'où la rampe de voyants du compas pour la distance (paliers 0,5/1/2/5/10 km, échelle imprimée).
- **Révision D-032/D-033** : les cinq écrans sont des écrans d'appareils nommés (`label` : Carnet de tâches, Traceur de carte, Navigateur de la porte de sortie, Radio du QG, Ordinateur de bord), dessinés par la scène, ids inchangés ; nouvel instrument `view` (`pushButton` de `switches.ts`, valeur `null`, commande `classic`, étiquette « POSTE CLASSIQUE ») ; tests : labels non vides, `view` déclare `classic` portée par une pièce. `npm run check` vert (1910 tests).
- **Correctif capot SOS** : le capot était `glass`, que la scène exclut du clic (le clic tombait sur le bouton, commande `press`) ; il est maintenant opaque, et levé à -1,5 rad pour dégager le bouton. Tests : fermé, il porte `cover`, passe devant le bouton et le recouvre ; levé, le bouton est dégagé.
- **Correctif « Poste classique »** : cible trop petite (un clic à 5 px du centre la ratait) ; la plaque entière (0,13 × 0,06 m) porte maintenant `classic` avec le bouton (rayon 0,018), étiquette sur deux lignes ; test : la plus grande pièce cliquable de `view` couvre au moins toute la surface cliquable de `mode`.
- **Plus tard** : 🧑 Dimitri : révisions du rendu (tailles, couleurs, plus de pièces).

## S023 révision 1 — Poste de pilotage : clic stable, instruments sans défilement — 2026-12-04 00h20

- **Fait** : les ailes et la console ne se redressent plus qu'au clavier (`:has(:focus-visible)`), un clic ne déplace plus sa cible. Nouvelle disposition : tâche puis QG à gauche, verdict au centre (sa hauteur, au plus 55 %) et la carte sur la console en dessous, porte de sortie sur toute la hauteur à droite avec Toktok à ses pieds, SOS au bout du bandeau. Instruments resserrés dans `cockpit.css` seulement (marges, chiffres, cadrans du camp à 7rem, verdict en deux colonnes `@container (min-width: 30rem)`, carte et rejeu côte à côte, silhouette de la porte après le bouton « Je sors », choix de la porte en lignes à partir de 22rem). Aucun fichier de `screens/`, `instruments/` ni `main.ts` touché.
- **Vérifié** : `npm run check` vert (1704 tests) ; à l'œil, mesure du bas de l'essentiel de chaque panneau (tâche entière, formulaire du verdict, bouton « Je sors », faits du QG, chiffres de la carte) : dans le panneau sans défiler à 1440×900 et 1920×1080, aucun débordement horizontal ; à 1024×768 tout reste utilisable, le défilement sert de repli.
- **Pas fait** : le journal du QG et la silhouette de la porte restent sous le pli à 1440×900 (secondaires).
- **Relais S024** : l'emplacement `scenery` ne bouge pas ; `slots.sos` est maintenant dans `.cockpit__bar`, `slots.mascot` dans l'aile droite.

## Orchestrateur — passage de relais — 2026-12-04 00h35
- **Fait** : 25 plans sur 28 fusionnés sur `main` (e8c59af), Toyota vert à chaque fusion, dernière mesure SonarCloud : couverture 95 %, 3 code smells à ramasser, sécurité C (ligne du fichier Toyota). Renvois : S002 1/3, S011 1/3, corrigés.
- **En cours** : S026 (scène), S027 (instruments, PR #38 ouverte), S028 (pilotage), lancés sur D-031 avec du HTML plaqué pour les écrans. D-032 change ce point : à réviser avant validation, aucune des trois n'est validée.
- **Sessions** : chaque plan a déjà sa session (S026, S027, S028, S021 en attente du GO de 7h15) : les réutiliser, ne pas en relancer.
- **Pas fait** : site de l'IUT pas redéployé depuis S003 (`npm run deploy` refusé par le mode auto, à faire lancer par Dimitri) ; `npm run e2e` contre le site en ligne ; avis de Dimitri sur le rendu 3D.
- **Pièges vus** : chaque fusion met les autres PR en conflit sur PROGRESS, INDEX et DECISIONS (resynchroniser la PR suivante pendant le run Toyota) ; un message envoyé à une session en plein tour reste en file jusqu'à la fin du tour ; ne jamais lier le `node_modules` racine dans un worktree jetable (il a été abîmé une fois, réinstallé) ; le hook Stop des sessions tourne dans le dossier racine.
- **Plus tard** : 404 et chemins sans `/` final en texte sur l'Apache de l'IUT (demande un `.htaccess`) ; un fichier PROGRESS par plan pour supprimer les conflits.

## S026 — Cockpit 3D : scène, cabine, caméra — 2026-12-04 00h40

- **Fait** : `src/ui/cockpit3d/` : `cabin.ts` (cabine en pièces du contrat), `face.ts` (cadrans au canevas), `build.ts` (objets three d'un `InstrumentSpec`, poses, mise en avant ambre `HIGHLIGHT_COLOR`), `rig.ts` (caméra pure), `stage.ts` (`createStage`, et `mountStage` aux dépendances injectées : moteur, boucle, peintre de faces). `three.d.ts` complété (Group, Raycaster, Vector2/3, MeshStandardMaterial, ShaderMaterial, géométries de révolution, textures).
- **Contrat** : aucun type changé. Conventions tenues (à écrire dans le contrat après accord de l'orchestrateur) : un `cone` pointe vers +y ; la face d'une `box` est sa face +z. `host` doit être positionné, et la scène y ajoute son canevas en premier enfant. (Les écrans HTML plaqués sont remplacés par la révision D-033 ci-dessous.)
- **Placement** : repère de cabine en mètres (plancher à y = 0, pilote à z = 0), œil en (0 ; 1,4 ; 0). La planche est centrée en (0 ; 0,95 ; -0,75), inclinée de -0,45 rad (`DASH_MOUNT`) ; sa face affleure z = 0, et la planche peinte fait 2,02 m de large. Le pare-brise mesure 1,9 m sur 0,62 m. Les instruments et les écrans se placent dans le repère du contrat (x de -0,8 à 0,8, y de -0,25 à 0,25).
- **Dehors** : dunes de `terrain.ts` agrandies 120 fois (relief × 0,4), sable à -8 m sous le plancher ; ciel peint au pixel (dégradé, halo du soleil, brume), étoiles de `starPositions`, lumières et brouillard de `skyAt(heure locale de now())`. Lumières : soleil, ciel (hémisphère), et un appoint venu de derrière le siège.
- **Vérifié** : la commande de l'en-tête (65 tests). Elle couvre : chaque pièce créée, une pose qui déplace la bonne pièce, un clic sur une commande qui appelle `onPress` (et rien ailleurs ni sur une pièce sans commande), le curseur main, la caméra bornée qui se penche puis revient et reste immobile en mouvement réduit, une `matrix3d` finie pour chaque écran déclaré, `destroy` qui libère tout, et `null` sans WebGL. `npm run check` vert (1868 tests). À l'œil, page de démo locale non committée, en 1280 × 720 : à 7 h, 10 h, 14 h 30, 18 h 36 et 23 h ; clic sur un bouton, vue penchée, retour, regard à la souris.
- **Pas fait** : images par seconde non mesurées de façon fiable (le volet du navigateur était caché, ce qui ralentit son `requestAnimationFrame`). Coût estimé : environ 20 maillages de cabine et de monde, plus les instruments, 3 lumières, sans ombres ni post-traitement.
- **Plus tard** : 🧑 révisions de Dimitri. Pistes : ombre simulée de la casquette sur la planche, reflet sur le verre des cadrans, montants plus fins, relief des dunes plus fin près du véhicule, lune la nuit.

## S026 révision D-032 / D-033 — Écrans dessinés dans la scène, première personne — 2026-12-04 01h05

- **Fait** : `screen.ts` met en page et dessine un `DisplayContent` au canevas : titre, texte replié aux mots (un mot trop long est coupé), barre de niveau bornée, tracé et repères, filet, bouton. Il rend le rectangle de chaque bouton ; une ligne qui ne tient plus en entier n'est pas dessinée. Dans `stage.ts`, chaque `DisplaySlot` devient un appareil : un boîtier, et un écran lumineux en texture de canevas (`createScreen` injecté). `setDisplay` ne redessine que si le contenu ou la mise en avant change. La visée lit les coordonnées UV : `onPress(écran, commande)`. `highlight(écran, commande)` entoure le bouton ; sans commande, tout l'écran. Retirés : `onDisplayMove`, l'homographie, les matrices CSS et `DISPLAY_PX_PER_METER`.
- **Première personne** : la tête tourne de ±35° en lacet et de ±20° en tangage (`AIM_LIMITS`). `lookAt` tourne la tête vers l'appareil et avance de 20 % (`LEAN`). Le champ de vision passe à 58°, le regard au repos à environ -18°. Les portières ont désormais des vitres latérales et des montants arrière.
- **Vérifié** : `npx vitest run src/ui/cockpit3d` (80 tests). Ils couvrent : chaque ligne dessinée sur le canevas de son écran ; un contenu identique qui ne redessine rien ; un clic dans un bouton d'écran qui appelle `onPress`, un clic à côté rien ; le curseur main sur un bouton ; un texte trop long replié sans sortir de l'écran ; aucun élément HTML sur le canevas. `npm run check` vert (1883 tests). À l'œil en 1440 × 900 sur la démo locale : écrans lisibles sans se pencher, vitre latérale vue en tournant la tête.
- **Vraie planche (S027, `panel.ts`)** : vue à l'œil en 1440 × 900 avec `COCKPIT` posé et les cinq `DISPLAYS` remplis : les cadrans, les quatre écrans de planche et les commandes de console sont visibles d'un coup, et l'ordinateur de bord s'affiche en baissant le regard. Aucun chevauchement visible avec la cabine (rebords de planche amincis).
- **Cadrage au repos** (demande de l'orchestrateur) : l'œil recule à z = 0,45 ; regard au repos à -23,5° ; champ de vision de 62°, défini dans `rig.ts` (`FIELD_OF_VIEW`). La planche entière, la console avec l'ordinateur de bord, et l'horizon (dans le quart haut de l'image) tiennent dans la vue à 1440 × 900 comme à 1920 × 1080. Règle calculée par `viewportOf` et testée dans `rig.test.ts`, en projetant les coins des deux surfaces et l'horizon. Vérifié à l'œil aux deux tailles. Le prix à payer : le désert n'occupe plus que le haut de l'image.
- **Scintillement** (renvoi de relecture 1/3) : la face de la planche et celle de la console reculent à `SURFACE_Z` = -0,002. Ce qui est posé à z = 0 (boîtiers d'écran, plaques de S027) passe devant sans être coplanaire. Test de régression avec les vrais `DISPLAYS` et `INSTRUMENTS` de `panel.ts` : il échoue avec `SURFACE_Z` = 0. Cadrage et clic sur un bouton d'écran vérifiés à l'œil, inchangés.
- **Pas fait** : images par seconde toujours non mesurées (volet du navigateur caché).
- **Plus tard** : 🧑 révisions de Dimitri ; reflet léger sur la vitre des écrans ; texte des écrans plus net (canevas au double de résolution sur les écrans haute densité).

## S028 — Cockpit 3D : pilotage, écrans de bord, accessibilité — 2026-12-04 03h00

- **Fait** : `src/ui/cockpit3d/bindings.ts` (valeur de chaque instrument tirée du domaine, typée sur `CockpitValues` ; commandes : durée, mode, capot / bouton / annulation du SOS par `SOS_REQUEST` et `SOS_CANCEL_REQUEST`, « Poste classique »), `displays.ts` (contenu des 5 écrans, D-033 : verdict = raisons + fenêtre ; tâche = « Fait » ou « Valider / − / + » et retards ; carte = tracé + camp ; porte = ce qui manque ou « Je sors », « Je suis rentré » en sortie ; QG = raisons, dernier signe, position, message), `proxies.ts` (bouton masqué par commande et par bouton d'écran, focus → `highlight` + `lookAt`, Entrée / Espace pressent une fois, `aria-live` groupé par rendu), `mount.ts` (`startCockpit3d` : vraie scène S026 + vraie planche S027 ; poste classique et « Retour au cockpit »), `cockpit3d.css`, `main.ts` (`mountCockpit3dLater`, décor S024 en repli sans WebGL, sur échec de chargement ou si la scène plante).
- **Table instrument → valeur** : jauges ← `campGauges` ; `risk`, `decision` ← `decideRaid` du raid qui compte (sortie en cours, sinon raid envisagé, synchronisé avec le formulaire du verdict) ; `silence` ← `hqReport().silentForMs` en minutes ; `hq` ← `hqReport().status` ; `lastRaid` ← `bearingTo(camp, farthestPoint)` ; `gate` ← `checkGate` ; `sos` ← `ready / armed / sent` (capot local).
- **Vérifié** : `npm run check` vert (90 fichiers, 2077 tests) ; `npm run build` : cockpit dans le morceau `mount-*.js` + `scene-*.js` chargés à la demande ; à l'œil (`php -S -t dist`) à 1440×900 et 1920×1080 : scène, 5 écrans remplis, clic sur bouton d'écran (citerne −10 L), SOS capot puis bouton → envoyé, « Poste classique » → panneaux → « Retour au cockpit », console sans erreur ; clavier seul : Tab tourne la tête vers la commande, Entrée règle la durée et le formulaire suit.
- **Pas fait** : « Pas fait » d'une tâche n'est pas sur l'écran (au poste classique) ; les 7 contrôles du verdict et le paquetage complet restent au poste classique.
- **Plus tard** : dans la scène, un clic au centre du SOS capot fermé touche le bouton (attendu : le capot) — à voir avec S026 / S027 ; 🧑 révisions de rendu de Dimitri.

## Déploiement automatique — 2026-12-04 01h40

- **Fait** : `.github/workflows/deploy.yml` (push sur `main` + lancement manuel : `npm ci --ignore-scripts`, clé SSH du secret `DEPLOY_SSH_KEY`, clé du serveur épinglée, `npm run deploy`, `curl` de la racine), actions épinglées par SHA comme `ci.yml`. Mise en place de la clé dans `Docs/DEPLOIEMENT.md`, D-034, lignes d'AGENTS.md.
- **Vérifié** : clé ed25519 du serveur relevée par `ssh-keyscan` et identique au `known_hosts` d'un poste qui dépose déjà ; `scoring.py` du dépôt Haingue filtre les runs par nom (« TPS Challenge … ») ; `npm run check` vert.
- **Mis en place** : clé ed25519 dédiée créée, partie privée dans le secret `DEPLOY_SSH_KEY` puis effacée du poste, partie publique ajoutée au compte `paped` avec `restrict` (sortie `cle-ajoutee`). Le dépôt est revenu chez `StebanSchrader` après un transfert qui coupait le lien SonarCloud des PR ; le secret a suivi.
- **Pas fait** : premier dépôt automatique jamais lancé (au premier push sur `main`) ; port 6666 peut-être injoignable depuis les runners GitHub, à constater.
- **Plus tard** : lancer `npm run e2e` après le dépôt si le premier run passe.

## Restes du cockpit 3D — 2026-12-04 02h30

- **Fait** : « Pas fait » sur l'écran du carnet de tâches (`displays.ts`, `Local.skipped`), même logique que le poste classique ; test de régression du clic au centre du SOS capot fermé dans la vraie scène (`stage.test.ts`, vraie pièce de `panel.ts`).
- **Vérifié** : `npm run check` vert ; le test SOS échoue si le capot redevient `glass` (essayé) ; un test dessine l'écran du carnet à sa vraie taille et vérifie que chaque bouton y tient.
- **Constat** : le « clic au centre du SOS capot fermé touche le bouton » noté par S028 était déjà corrigé par S027 (capot opaque, 3754626) ; la note datait d'avant.
- **Pas fait** : « Pas fait » sous une tâche à valeur (4 boutons empilés ne tiennent pas sur l'écran ; reste au poste classique).

## Heure du Namib et bout en bout — 2026-12-04 02h55

- **Fait** (PR #50) : la coque, la mission, la carte, le casino et le ciel 3D lisent l'heure du Namib (`localTime`, `localHour` du domaine), comme le verdict et le terminal ; plus d'heure du navigateur.
- **Vérifié** : `vitest run` vert sous `TZ=Europe/Paris`, `UTC` et `America/New_York` ; `SITE_URL=…/~paped/NuitInfo/ npm run e2e` : 13/13 vert contre le site en ligne (encore la version de S003, avant le premier dépôt automatique).
- **Constat** : après le transfert du dépôt, SonarCloud ne lisait plus les PR (« Something went wrong while trying to get the pullrequest ») ; réparé par Stéban (accès de l'app GitHub SonarQube Cloud au dépôt, liaison du projet).
- **Plus tard** : relancer `npm run e2e` après le premier dépôt automatique.
