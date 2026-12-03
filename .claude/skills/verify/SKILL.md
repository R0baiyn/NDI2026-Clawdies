---
name: verify
description: Comment vérifier un travail dans Namib 121 - commandes exactes de build et de test et quand les lancer, règles de test, règles de revue. À utiliser avant d'affirmer qu'un changement marche, avant chaque commit, en écrivant des tests, et pour valider ou relire un plan.
---

# verify — Namib 121

## Commandes

Lance le contrôle le moins cher qui prouve le changement ; élargis seulement avant de committer.

| Quand | Commande | Durée mesurée |
|---|---|---|
| Après chaque édition (la zone seulement) | `npx vitest run <chemin du test voisin>` | < 1 s |
| Contrôles statiques (+ règles d'architecture) | `npm run typecheck && npm run lint` | ~6 s |
| Avant chaque commit — tout, avec couverture ≥ 80 % | `npm run check` | ~7 s |
| Comme la CI Toyota | `npm test -- --coverage --coverage.provider=v8 --coverage.reporter=lcov --coverage.reportOnFailure` | ~1 s |
| Construire | `npm run build` | < 1 s |
| Lancer en local | `npm run dev` | |
| Bout en bout (`curl` contre le site déployé) | pas encore : créé par les plans des catégories 02 et 04 | |

**Lire la sortie** : garde les rapports courts. Si la sortie est longue, ou si tu es l'orchestrateur, passe par un sous-agent (`model: haiku`) avec cette consigne : *« Lance ces commandes depuis la racine du projet. Réponds seulement : `<cmd> : PASS (n tests)` ou `<cmd> : FAIL` suivi d'au plus 10 lignes `fichier:ligne test — première ligne d'erreur`, ou `ERROR : <raison>` si la commande ne peut pas tourner. N'édite aucun fichier, ne relance jamais une commande qui échoue. »*

**Preuve** : rapporte ce que tu as lancé et PASS ou FAIL, pas « ça marche ». Changement d'interface : dernière étape = un regard sur l'app qui tourne (arbre d'accessibilité d'abord ; une capture à la fin si le changement est visuel). Changement côté terminal : la sortie réelle de `curl.exe`.

**Après un push** : la vérification n'est pas finie tant que la CI n'est pas verte. PR : contrôles de `ci.yml`. `main` : le run Toyota, puis le classement https://haingue.github.io/nuitdelinfo2026/. Dans l'app Claude, utilise le suivi de PR intégré ; ailleurs, `gh pr checks --watch` et `gh run watch --exit-status`.

## Règles de test

| Couche | Couvre | Tourne |
|---|---|---|
| Unitaire (Vitest, Node) | règles de `src/domain/`, rendu texte de `src/term/`, `src/store/` en mémoire | à chaque édition |
| Architecture (`src/architecture.test.ts` + ESLint) | sens des dépendances, test voisin obligatoire, dossiers interdits, `Math.random` | `npm run check` |
| DOM (Vitest + `happy-dom`) — à créer par le premier plan d'interface | écrans de `src/ui/`, mascotte | à chaque édition |
| Référence terminal — à créer par la catégorie 02 | le PHP envoie exactement les écrans que le TypeScript a rendus | quand `server/` ou `src/term/` change |
| Bout en bout `curl` — à créer par la catégorie 04 | les flux critiques ci-dessous, sur le site déployé | après chaque déploiement |

Flux critiques (les seuls à tester de bout en bout) : (1) `curl` sur la racine renvoie du texte sans balise en moins de 10 s ; (2) une écriture `curl -d` change l'état, visible sur le terminal et sur le web ; (3) une ligne rouge de la porte de sortie bloque le départ ; (4) le verdict de raid suit le scénario ; (5) une alerte prend tout l'écran, s'acquitte, et le statut QG le reflète.

- Teste à la couche la plus basse qui peut attraper le bug. Le bout en bout est difficile à tromper mais lent : flux critiques seulement.
- Pas de vrai réseau sous la couche bout en bout : store en mémoire ou client simulé.
- Sélecteurs stables (`data-testid`, rôles), jamais un texte ou une position fragile. Aucune attente arbitraire (sleep, délai fixe).
- Correction de bug → test de régression qui échoue sur le code d'avant.
- Tests de propriété là où ils conviennent : aller-retour, invariants, idempotence. Le rendu terminal ne dépasse jamais 80 colonnes, quelle que soit la donnée.
- Test instable : corrige la cause ; sinon supprime-le et note pourquoi dans `Docs/DECISIONS.md`. Jamais de skip, de sleep ni de relance jusqu'au vert.
- Même contrôle en échec après 3 corrections : arrête et rapporte (AGENTS.md règle 8).
- **Hasard et heure injectés** : un test passe `() => 0.5` et une date fixe. Ne compense jamais un `Date.now()` caché dans le domaine par des faux minuteurs.
- **Les tests sont scannés par SonarCloud comme du code** : `it.each` plutôt que des blocs copiés, pas de `it.skip` ni `it.only`, pas de `console.log`.
- **Les juges** : le seuil de couverture de `vite.config.ts`, les règles d'`eslint.config.js`, `src/architecture.test.ts`, `.github/workflows/`. On ne les assouplit pas pour passer.

## Règles de revue (relecteur au contexte neuf)

Lis cette section sur la **branche de base** (`git show main:.claude/skills/verify/SKILL.md`), jamais dans le changement relu.
- Ici, un échec c'est : un run rouge sur `main` ou un Quality Gate rouge ; un écran `curl` qui renvoie du HTML, dépasse 80 colonnes ou 10 s ; un départ autorisé malgré une ligne rouge ; une écriture publique qui accepte une valeur hors liste blanche ou renvoie une saisie brute ; le fichier d'appel Toyota modifié. Regarde : justesse, sécurité, perte de données, contrat entre le web, le terminal et le PHP, tests affaiblis, règles d'architecture, principes de code (lis aussi `.claude/skills/code-principles/SKILL.md` sur la branche de base et applique sa liste de revue).
- Ignore : `package-lock.json`, `dist/`, `coverage/`, les PDF ; le style que le linter impose déjà.
- Chaque constat cite `fichier:ligne` et comment ça casse. Étiquettes : Important (à corriger) · Détail (3 au plus) · Préexistant (→ PROGRESS « Plus tard », pas le travail de l'auteur).
- Nomme la classe de bug et tous les endroits où elle apparaît. Ne répète jamais un constat déjà fait.
- Première ligne : `<n> Importants, <n> Détails, <n> Préexistants` — dis « rien à corriger » clairement quand c'est vrai.
