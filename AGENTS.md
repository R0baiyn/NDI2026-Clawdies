# AGENTS.md — Clawdies, Nuit de l'Info 2026

Lu par **toutes les IA de l'équipe** (Cursor directement, Claude Code via `CLAUDE.md`). Court et à jour.

**Namib 121** (nom de travail) : le cockpit numérique de poche d'un explorateur seul dans le désert du Namib (sujet NDI 2018, rejoué pour la 20e édition). Il l'aide à décider de partir ou non, à vérifier son paquetage, à enchaîner ses tâches et à rester suivi par le QG, même épuisé. Livrable final : le site en ligne sur le serveur de l'IUT (navigateur **et** `curl`), dépôt GitHub public au Quality Gate vert, pour le **vendredi 4 décembre à 8h01**. Vision : [PLAN.md](PLAN.md).

## 0. Règles de session — à lire d'abord

1. Tu démarres avec **un plan** : `Plans/<NN Catégorie>/SNNN-*.md`. Lis seulement : ce fichier, **ton plan**, les **3 dernières entrées** de `Docs/PROGRESS.md`, et les fichiers ou sections que ton plan nomme.
2. **N'ouvre pas les autres fichiers de `Plans/`** (ni `ORCHESTRATOR.md`, ni tout `PLAN.md`).
3. **Coche chaque case de ton plan dès qu'elle est faite**, une par une, jamais par lots, puis synchronise le tracker (voir Tracker). Un plan interrompu reprend à sa première case vide.
4. **Reste dans ton périmètre.** Les idées hors plan vont dans `Docs/PROGRESS.md` (« Plus tard »), pas dans le code.
5. **N'invente rien** : vérifie dans le code et les docs. S'il manque un fait, demande à l'**orchestrateur** si c'est lui qui t'a lancé (jamais directement à l'humain), sinon à l'humain. **Avance sans déranger l'humain** : décide d'après le code, les docs et `Docs/DECISIONS.md`, note ton choix, continue. Ne t'arrête que pour une étape 🧑, une action irréversible ou visible de l'extérieur, ou une décision qui change le but.
6. **Qualité du code** : applique `.claude/skills/code-principles/SKILL.md` (KISS > DRY > SOLID) au code que tu écris ou touches, et relis ton diff avec avant de committer.
7. **Prouve en exécutant** (`.claude/skills/verify/SKILL.md`) : tests de la zone pendant le travail, `npm run check` avant chaque commit. **Avant chaque push ou PR** : `.claude/skills/ci-local/SKILL.md` (les deux contrôles exigés sur `main`, rejoués en local, puis le verdict SonarCloud de la PR).
8. **3 essais** : le même contrôle échoue encore après 3 corrections → arrête d'éditer et rapporte ce qui échoue, ce que tu as tenté, quelle hypothèse est peut-être fausse.
9. **N'affaiblis jamais un juge** : pas de test supprimé, sauté ou assoupli, pas de seuil baissé, pas de critère de fin modifié, sauf raison écrite dans ton entrée PROGRESS.
10. **Fin de session** : (a) critères de fin vérifiés **par commande** ; (b) entrée dans `Docs/PROGRESS.md` (≤ 15 lignes : fait, vérifié comment, pas fait, plus tard) ; (c) `Docs/DECISIONS.md` si une décision engage les plans suivants ; (d) coche ta ligne dans `Plans/INDEX.md` ; (e) commit, push de ta branche et PR (§6) ; (f) court rapport : fait, pas fait, ce que l'humain ou l'orchestrateur doit faire.
11. **Sous-agents** : confie les morceaux indépendants de ton plan à des sous-agents en parallèle (un module et ses tests chacun, fichiers disjoints), puis relis et vérifie tout toi-même. La vitesse compte, la qualité ne se négocie pas.
12. **Langues** : réponds en français. Docs, commentaires, messages de commit et textes de l'interface en français. Identifiants de code en anglais.

**Tracker** https://claude.ai/artifact/7ULemH7W4LDtjU5kJCw8MR — après chaque case cochée : `ArtifactData update` (à charger une fois : ToolSearch `select:ArtifactData`), `collection: "plans"`, `doc_id: "SNNN"`, `data: {"status": "running"|"done", "items": [{"text", "done"} pour chaque case, dans l'ordre], "updated": ISO}`, `if_version` = version de ton écriture précédente (la première fois, un `get`). En cas d'échec (autre compte Claude, autre outil) continue et dis-le dans ton rapport : le fichier du plan fait foi.

## 1. Arborescence

```
src/domain/   règles pures (verdict, paquetage, tâches, jauges, vigilance, jeux) — ne dépend de rien
src/term/     rendu texte 80 colonnes pour curl (dépend de domain) ; un écran = un fichier de src/term/screens/
src/ui/       écrans web, mascotte, 3D (dépend de domain et store) ; un écran = un fichier de src/ui/screens/
src/store/    accès à l'état partagé (HTTP vers le serveur, mémoire pour les tests)
server/       PHP minimal du serveur IUT : stockage de l'état et envoi des écrans pré-rendus
public/       images, sons, polices
Plans/ Docs/  plans de session, journaux PROGRESS et DECISIONS
.github/workflows/  ci.yml (nos contrôles de PR) + appeler-tps-challenge.yml (Toyota)
```
Ne jamais modifier : `.github/workflows/appeler-tps-challenge.yml` (fichier Toyota, vérifié par empreinte : la moindre modification disqualifie), les PDF du sujet.

## 2. Faits

- **Nuit** : jeudi 3 décembre 16h39 → vendredi 4 décembre 8h01. Le site reste en ligne jusqu'au 11 décembre.
- **Sujet** : NDI 2018, « l'assistance numérique d'un explorateur en conditions extrêmes » (`NI2018.pdf`), suivi fidèlement : désert du Namib, robot mule QrX16, robot capteur CH2019, QG « Star Command ».
- **Stack** : TypeScript strict + Vite, sans framework d'interface, CSS écrit à la main (ni Tailwind ni Bootstrap), Vitest, ESLint. `three` (3D) est déjà installé. Dépendance déjà acceptée pour le jour où un plan en a besoin : `happy-dom` (tests du DOM). Toute autre dépendance : accord de l'équipe.
- **Serveur** : Apache + PHP de l'IUT de Montpellier, sans Node. Le site vit dans un **sous-dossier** : `https://webinfo.iutmontp.univ-montp2.fr/~LOGIN/NuitInfo/` (LOGIN = le compte étudiant qui héberge : **`paped`**, soit https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/ ; PHP 8.5 en FPM). Tous les chemins du site sont donc relatifs, et on les écrit avec le `/` final (Apache redirige les autres en 301). Dépôt : **automatique à chaque push sur `main`** (`.github/workflows/deploy.yml`, D-034) ; à la main, `npm run deploy` (`scp -P 6666`, clé SSH du poste de Dimitri) ; aucune session ne manipule le mot de passe ni la clé. Détails et écarts avec `php -S` : `Docs/DEPLOIEMENT.md`.
- **IA** : embarquée, sans clé d'API ni appel réseau.
- **Commandes** : installer `npm ci` · lancer `npm run dev` · tout vérifier `npm run check` · construire `npm run build`. Déploiement : `npm run deploy` · bout en bout contre le site en ligne : `SITE_URL=<adresse> npm run e2e`.
- **Défis** (détails et critères dans PLAN.md) : Toyota « Développez façon TPS » (01) · CGI « All in sur l'expérience utilisateur » (06) · Capgemini « Casse-site » (07) · Othila « curl-moi ça » (04) · CESI « Faire revenir une mascotte d'antan » (05).
- **Score Toyota** : Quality Gate vert 20, maintenabilité A 15, sécurité A 10, couverture ≥ 60 % 10, zéro vulnérabilité haute ou critique 5, progression 20, redressements 10, régularité des commits 10. Éligible seulement avec ≥ 20 commits sur la nuit et le gate vert à la fin. Classement : https://haingue.github.io/nuitdelinfo2026/
- **Barème réel** (`scoring/scoring.py` du dépôt Haingue, relevé toutes les 15 min environ, lu le 4 décembre) : les 60 points de qualité sont acquis (gate, A, A, couverture, dépendances) ; la progression est plafonnée à 4,67 (calculée depuis notre premier relevé, à 53/60) ; il reste à tenir la **régularité** (piège 5), le **+5** si aucun run Toyota n'a échoué parmi les 100 derniers runs du dépôt, et à éviter le **−5** si le dernier relevé est plus bas que le précédent. Les redressements exigeraient de casser `main` exprès : on n'y joue pas. L'alerte `githubactions:S7637` sur le fichier d'appel Toyota est passée en « Accept » dans SonarCloud (le fichier ne peut pas changer) : ne pas la rouvrir.
- **Quality Gate réel** (lu après le premier scan vert) : sur le nouveau code, notes de fiabilité, de sécurité et de maintenabilité à A, duplication ≤ 3 %, 100 % des points chauds revus. La couverture globale vue par SonarCloud inclut les fichiers de config à la racine (`eslint.config.js`, `vite.config.ts`), comptés comme non couverts.

## 3. Règles de code

- Écris comme le code voisin. KISS, DRY, YAGNI ; pas d'abstraction sans 2 usages réels (on factorise au 3e doublon).
- Petits changements réversibles. Toute logique nouvelle a son test ; toute correction de bug a son test de régression.
- Architecture (vérifiée par `npm run lint` et `src/architecture.test.ts`) :
  - `src/domain/` n'importe ni `ui`, ni `term`, ni `store`, et ne touche ni au DOM, ni à l'horloge, ni au hasard : l'heure et le hasard lui sont passés en paramètre.
  - `src/term/` et `src/ui/` importent `domain`, jamais l'un l'autre. L'état partagé passe toujours par `src/store/`.
  - `server/` (PHP) ne contient aucune règle métier et reste figé après le socle ; le modifier demande un plan dédié.
  - Chaque `src/**/x.ts` a son `x.test.ts` voisin. Module de référence à copier : `src/domain/rng.ts`.
- HTML sémantique, contrastes suffisants, tout utilisable au clavier, `prefers-reduced-motion` respecté, pages légères.
- Pas de secret dans le dépôt, même factice. Noms clairs, commentaires seulement là où ils aident.

## 4. Pièges (toutes les IA)

1. **SonarCloud scanne tout le dépôt, tests compris.** Pas de `// NOSONAR`, pas de `sonar-project.properties`, pas de dossier nommé `model`, `dto`, `entity` ou `vendor` (exclus du scan, donc tricherie).
2. **`Math.random()` est interdit** (point chaud de sécurité qui fait tomber le gate) : passe par `Rng` de `src/domain/rng.ts`.
3. **Couverture du nouveau code ≥ 80 %** et duplication ≤ 3 %, **jugées PR par PR** sur les seules lignes nouvelles. Sur une PR, le PHP est mesuré par ses tests d'intégration (Xdebug, D-020) ; sur `main`, le scan Toyota ne lit pas ce rapport et compte le PHP à zéro, donc une PR qui en ajoute doit toujours apporter au moins quatre fois plus de TypeScript testé. Le code impossible à tester (WebGL, canvas) reste dans des adaptateurs très fins ; dans les tests, `it.each` plutôt que des blocs copiés.
4. **Un run rouge sur `main` passe avant tout** : on arrête, on corrige en moins de 30 minutes, on ne pousse rien d'autre entre-temps. Un seul run Toyota en échec coûte le bonus de +5.
5. **Régularité (10 pts)** : la note mesure l'égalité du nombre de commits de `main` entre les heures où il y en a (heure d'auteur, depuis le 3 décembre 12h). Cible : **35 à 50 commits par heure, chaque heure jusqu'à 7h40** ; une heure creuse coûte plus qu'un commit en plus ne rapporte. Seuls les commits arrivés sur `main` comptent : petits commits réels (un test, une correction, un écran), PR fusionnées au fil de l'eau, pas de squash, pas de gros lot final. Jamais de commit vide ni de date d'auteur modifiée : c'est de la triche, et Toyota archive l'historique à chaque run.
6. **Gel à 7h15** : après, uniquement des corrections. Remplir l'heure de 7h tôt ; dernier push ou fusion sur `main` avant 7h40, puis **plus rien, même après 8h** (le classement compte tous les commits sans heure de fin, et une heure presque vide fait baisser la note). Le dernier scan doit être vert et sans régression.
7. **curl** : chaque écran répond en moins de 10 s, 80 colonnes au plus, UTF-8, aucune balise HTML, aucune authentification. Sous Windows, tester avec `curl.exe`.
8. **L'envoi de données au serveur est public et sans mot de passe** : valider par liste blanche, borner les tailles, ne jamais renvoyer une saisie brute vers le terminal (retirer les caractères de contrôle).
9. Aucun argent réel dans le casino, aucune mascotte reprise d'une œuvre existante, aucun contenu choquant.
10. **Garder au moins une dépendance de production** dans `package.json` (aujourd'hui `three`) : sans elle, le rapport Trivy est vide et le job Toyota « Supply chain » échoue.
11. **Workflows GitHub** : actions épinglées par SHA complet, `npm ci --ignore-scripts`. SonarCloud compte le contraire comme une vulnérabilité.

## 5. Outils de vérification

| Outil | Rôle | Disponible depuis |
|---|---|---|
| `.claude/skills/verify/SKILL.md` | commandes, règles de test, règles de revue | S000 |
| `.claude/skills/code-principles/SKILL.md` | KISS, DRY, SOLID : signes de violation et d'excès | S000 |
| `.claude/skills/ci-local/SKILL.md` | avant de pousser : rejoue les deux contrôles de PR (check + build, couverture des lignes nouvelles, interdits du gate), puis lit le Quality Gate SonarCloud de la PR par son API | refonte |
| Hook Stop (`.claude/settings.json`) | `npm run check` quand une session Claude s'arrête, seulement si `git status` montre des changements | S000 |
| `.github/workflows/ci.yml` | types, lint, tests, couverture et Quality Gate SonarCloud sur chaque PR | S000 |
| `.github/workflows/deploy.yml` | construit et dépose le site sur le serveur de l'IUT à chaque push sur `main` (ou à la main : onglet Actions), puis vérifie qu'il répond ; secret `DEPLOY_SSH_KEY` | D-034 |
| Tests du DOM (`happy-dom`) | écrans web : `// @vitest-environment happy-dom` en tête du fichier de test, modèle `src/ui/shell.test.ts` | S005 |
| `server/server.test.ts` | intégration PHP : construit le site, lance `php -S`, compare octet pour octet à `renderScreen` et à `applyAction` ; obligatoire si `REQUIRE_PHP=1` (CI), ignoré sinon sans `php` | S002 |
| `npm run e2e` (`tests/e2e/*.e2e.ts`) | bout en bout contre le site en ligne (`SITE_URL`), un fichier par flux, helpers dans `tests/e2e/support.ts` ; hors de `npm test` | S003 |
| Couverture PHP (`PHP_COVERAGE_FILE`) | job `sonar` de `ci.yml` : Xdebug mesure le routeur pendant `server/server.test.ts`, rapport Clover lu par SonarCloud (PR seulement, D-020) | S002 |

Ne suppose pas qu'un outil existe : vérifie. Quand ton plan crée un outil, ajoute sa ligne ici. **Les IA hors Claude Code (Cursor, Codex, Copilot…) lisent ces fichiers de skills directement et les appliquent comme une IA Claude** : ce sont des consignes en Markdown, et les commandes de `ci-local` sont du bash et du Node ordinaires, à lancer dans Git Bash depuis la racine du dépôt.

## 6. Git

`main` doit toujours se lancer et se déployer. Travaille sur une branche `prenom/SNNN-sujet`, un commit par étape logique, message `SNNN: phrase courte en français`. Avant la PR, fusionne `origin/main` dans ta branche et passe **tout** `.claude/skills/ci-local/SKILL.md` (sections 1 et 2, quelle que soit l'IA ou l'outil). Pousse ta branche, ouvre une PR, **surveille la CI jusqu'au vert**, puis fusion par **commit de fusion, jamais de squash** (l'orchestrateur fusionne après validation ; hors orchestrateur, dès que la CI est verte). Après chaque fusion, surveille le run Toyota sur `main` jusqu'à son résultat. Pas de `reset --hard` ni de push forcé sans demande explicite. Ne touche pas au travail des autres sans prévenir (tableau ci-dessous).

## 7. Définition de terminé

Un plan est terminé quand : tous ses critères de fin sont **vérifiés par commande ou test** ; `npm run check` est vert ; rien n'a régressé ; aucun test ni critère n'a été affaibli sans raison écrite ; `PROGRESS` et `DECISIONS` sont à jour ; la ligne d'INDEX et le tracker sont cochés ; le travail est committé, poussé, et sa PR est verte. Dis explicitement ce qui n'a **pas** été fait ou vérifié.

## Qui fait quoi

| Personne (GitHub) | Partie | Branche |
|---|---|---|
| Stéban (`StebanSchrader`, propriétaire du dépôt) | étapes 🧑 Toyota : dépôt public, SonarCloud, secret, inscription, protection de `main` | — |
| Dimitri (`Bourinou`) | orchestrateur des plans, direction visuelle | `dimitri/*` |
| Lucie (`lucie-valette`) | _à remplir_ | `lucie/*` |
| Alexis (`Alex060822`) | _à remplir_ | `alexis/*` |
| Robin (`R0baiyn`) | _à remplir_ | `robin/*` |
