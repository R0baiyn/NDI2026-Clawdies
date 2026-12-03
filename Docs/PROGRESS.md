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
