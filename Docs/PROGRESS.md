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
