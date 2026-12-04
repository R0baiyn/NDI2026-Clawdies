---
name: ci-local
description: Rejouer en local les deux contrôles exigés sur chaque PR (« Types, lint, tests et couverture » et « Quality Gate SonarCloud ») avant de pousser, puis lire le verdict réel de SonarCloud sur la PR. À utiliser avant chaque push ou PR vers main, et quand un contrôle de PR est rouge.
---

# ci-local — les GitHub Actions au vert avant de pousser

`main` exige deux contrôles (`.github/workflows/ci.yml`) : **Types, lint, tests et couverture** et **Quality Gate SonarCloud**. Ce skill les rejoue au plus près en local, puis lit le vrai résultat SonarCloud une fois la PR ouverte. Lance tout depuis la racine du dépôt, dans Git Bash.

**Ne lance jamais `sonar-scanner` en local** : il publierait une analyse dans le projet SonarCloud partagé (celui que lit Toyota) et fausserait `main`. Le vrai scan ne tourne que dans la CI.

## 1. Job « Types, lint, tests et couverture »

```bash
npm ci --ignore-scripts          # seulement si package-lock.json a changé ou si node_modules manque
npm run check                    # types + ESLint (règles sonarjs, architecture, Math.random) + tests + couverture ≥ 80 %
npm run build                    # la CI construit aussi le site
```

- En CI, `REQUIRE_PHP=1` : les tests du serveur PHP (`server/server.test.ts`, ~41 tests) **doivent** tourner. Sans `php` en local, ils sont sautés (« skipped ») : si tu as touché à `server/` ou `src/term/`, installe PHP et relance avec `REQUIRE_PHP=1 npm run check`, sinon c'est la CI qui le découvrira.
- ESLint charge `eslint-plugin-sonarjs` : la plupart des règles JavaScript de SonarCloud sont déjà vues par `npm run lint`.

## 2. Job « Quality Gate SonarCloud » — ce qui se vérifie en local

Le gate juge **le nouveau code de la PR** : notes A en fiabilité, sécurité, maintenabilité ; couverture du nouveau code ≥ 80 % ; duplication ≤ 3 % ; 100 % des points chauds revus.

### 2a. Couverture des lignes nouvelles (après `npm run check`, qui écrit `coverage/lcov.info`)

```bash
awk '/^```js new-code-coverage/{f=1;next} /^```/{f=0} f' .claude/skills/ci-local/SKILL.md | node --input-type=module - origin/main
```

Compare la branche (commits et fichiers non commités) à `origin/main` (`git fetch` avant). Approximation par lignes : SonarCloud compte aussi les branches, donc vise nettement plus que 80 %. Le PHP n'est pas mesuré ici (en PR, SonarCloud le mesure par Xdebug).

```js new-code-coverage
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const base = process.argv[2] ?? 'origin/main';
const mergeBase = execSync(`git merge-base ${base} HEAD`, { encoding: 'utf8' }).trim();
const diff = execSync(`git diff -U0 --no-color ${mergeBase} -- src`, { encoding: 'utf8' });

const added = new Map();
let file = null;
for (const line of diff.split('\n')) {
  if (line.startsWith('+++ ')) {
    const path = line.slice(4).replace(/^b\//, '');
    file = path.endsWith('.ts') && !path.endsWith('.test.ts') ? path : null;
    if (file) added.set(file, new Set());
  } else if (file && line.startsWith('@@')) {
    const [, start, count = '1'] = /\+(\d+)(?:,(\d+))?/.exec(line);
    for (let n = 0; n < Number(count); n += 1) added.get(file).add(Number(start) + n);
  }
}

const hits = new Map();
let current = null;
for (const line of readFileSync('coverage/lcov.info', 'utf8').split(/\r?\n/)) {
  if (line.startsWith('SF:')) {
    current = line.slice(3).replaceAll('\\', '/');
    hits.set(current, new Map());
  } else if (line.startsWith('DA:')) {
    const [lineNo, count] = line.slice(3).split(',').map(Number);
    hits.get(current).set(lineNo, count);
  }
}

let total = 0;
let covered = 0;
for (const [path, lines] of added) {
  const fileHits = hits.get(path) ?? new Map();
  const executable = [...lines].filter((n) => fileHits.has(n));
  const missed = executable.filter((n) => fileHits.get(n) === 0);
  total += executable.length;
  covered += executable.length - missed.length;
  if (missed.length > 0) console.log(`${path} : lignes non couvertes ${missed.join(', ')}`);
}
const percent = total === 0 ? 100 : (100 * covered) / total;
console.log(`Nouveau code : ${covered}/${total} lignes couvertes (${percent.toFixed(1)} %)`);
process.exit(percent >= 80 ? 0 : 1);
```

### 2b. Ce qui fait tomber le gate ou disqualifie (AGENTS.md §4)

```bash
git fetch -q origin
git diff --quiet origin/main -- .github/workflows/appeler-tps-challenge.yml || echo "ROUGE : fichier d'appel Toyota modifié (disqualification)"
git grep -n 'NOSONAR' -- . ':!*.md' && echo "ROUGE : NOSONAR interdit"
git ls-files | grep -E '(^|/)(model|dto|entity|vendor)/|sonar-project\.properties' && echo "ROUGE : dossier exclu du scan ou config Sonar"
grep -nE 'uses: [^ ]+@[^ ]+' .github/workflows/*.yml | grep -v 'appeler-tps-challenge.yml' | grep -vE '@[0-9a-f]{40}( |$)' && echo "ROUGE : action non épinglée par SHA (le fichier Toyota, imposé, est exclu)"
grep -n 'npm ci' .github/workflows/*.yml | grep -v -- '--ignore-scripts' && echo "ROUGE : npm ci sans --ignore-scripts"
node -e "process.exit(Object.keys(require('./package.json').dependencies ?? {}).length ? 0 : 1)" || echo "ROUGE : plus de dépendance de production (le job Toyota Supply chain échoue)"
echo "contrôles 2b terminés"
```

Aucune ligne « ROUGE » = rien de bloquant. Les points chauds (`Math.random`, expressions régulières lentes, etc.) sont surtout attrapés par `npm run lint` ; la duplication n'est mesurée que par SonarCloud : `it.each` plutôt que des tests copiés.

## 3. Après le push : le vrai verdict

```bash
gh pr checks <N> --watch                 # les deux contrôles de la PR
K=StebanSchrader_NDI2026-Clawdies; S=https://sonarcloud.io/api
curl -s "$S/qualitygates/project_status?projectKey=$K&pullRequest=<N>"                      # OK ou ERROR, et la condition en faute
curl -s "$S/issues/search?componentKeys=$K&pullRequest=<N>&resolved=false&ps=50"           # problèmes du nouveau code
curl -s "$S/hotspots/search?projectKey=$K&pullRequest=<N>&status=TO_REVIEW"                # points chauds à revoir (humain, SonarCloud)
```

- Contrôle **annulé** (« cancelled ») : un run plus récent du même groupe l'a coupé (`cancel-in-progress`). Relance le run du **dernier commit** de la PR, jamais celui d'un ancien commit (il annulerait le bon).
- « Something went wrong while trying to get the pullrequest » : SonarCloud ne voit plus le dépôt (app GitHub ou liaison d'organisation perdue, par exemple après un transfert du dépôt). C'est au propriétaire de réinstaller l'app SonarQubeCloud et de relier l'organisation.
- Point chaud à revoir : c'est une étape humaine dans SonarCloud (« Safe » ou correction), pas une modification de code pour le cacher.
- Après fusion : surveille le run Toyota sur `main` (`gh run watch --exit-status`), il doit rester vert.
