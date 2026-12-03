# S002 — Terminal de bout en bout : moteur 80 colonnes, pré-rendu, serveur PHP

> Catégorie 02 Socle · Modèle : Opus · Effort : élevé · Risque : élevé · Dépend de : S001 · Taille : L · Humain : non
> Fichiers touchés : `src/term/layout.ts`, `src/term/segments.ts`, `src/term/bundle.ts`, `src/term/screens/accueil.ts` et leurs tests ; `server/index.php`, `server/etat/.htaccess`, `server/server.test.ts` ; `package.json` (script `build`) ; `vite.config.ts` ; `.github/workflows/ci.yml`
> Tests : `npx vitest run src/term server`

## But
Qu'un `curl` sur la racine reçoive du texte servi par le PHP (palier éliminatoire de curl-moi ça, PLAN.md) avec une architecture où ajouter un écran terminal ne touche plus jamais au PHP (D-003, D-014 points 3 et 4). Le moteur TypeScript et le PHP partent dans **la même PR** : SonarCloud juge chaque PR sur ses seules lignes nouvelles, et le PHP y compte comme non couvert.

## À lire
`AGENTS.md` ; `Docs/DECISIONS.md` D-003, D-013, D-014 ; `PLAN.md` ligne « Othila — curl-moi ça » ; `src/domain/state.ts` et `src/domain/actions.ts` (S001) ; `.claude/skills/verify/SKILL.md` section « Règles de test ».

## Étapes
- [x] `layout.ts` : fonctions pures de mise en page (largeur visible sans les codes ANSI, cadre titré, jauge, tableau, couleurs) ; aucune ligne de plus de 80 colonnes visibles, garanti par un test de propriété
- [x] `segments.ts` : type `TermScreen` (chemin, titre, segments, images d'animation facultatives) et 6 types de segment au plus — texte fixe, variante selon une clé d'état, variante selon un seuil numérique, variante selon l'âge d'une date, première clé d'une liste dans un état donné, valeur insérée (texte borné ou adresse de base) ; `renderScreen(screen, state, contexte)` en TypeScript
- [x] Vérifier sur papier que ces segments suffisent aux écrans de S011 (verdict, porte de sortie, tâches avec « prochaine tâche », statut QG avec seuils et âge du dernier signe de vie, message du QG) ; sinon ajuster maintenant, pas plus tard
- [ ] `screens/accueil.ts` : nom de l'application, propos en trois lignes, liste des commandes disponibles (construite depuis les écrans et la table `ACTIONS`), sans aucune balise
- [ ] `bundle.ts` : rassemble les écrans par `import.meta.glob('./screens/*.ts')`, la table `ACTIONS` et l'état initial en un objet sérialisable ; `npm run build` écrit `dist/term.json`, copie `server/` dans `dist/`, renomme la page web en `dist/app.html`, et crée pour chaque chemin d'écran et d'action un dossier `dist/<chemin>/index.php` d'une ligne qui inclut le routeur (aucune dépendance à la réécriture d'URL)
- [ ] `server/index.php` (zéro règle métier, le plus court possible) : lit `term.json` ; client terminal si l'en-tête `Accept` ne contient pas `text/html` ; `GET` terminal → segments choisis et concaténés en `text/plain; charset=utf-8` ; `GET` navigateur → `app.html` ; `GET api/etat` → JSON ; `POST` → interprète générique de la table d'actions, écriture atomique sous verrou dans `etat/etat.json`, réponse texte ou JSON selon `Accept` ; chemin inconnu → 404 en texte ; lecture d'animation plafonnée à 8 secondes
- [ ] Sécurité du `POST` public : liste blanche seule, corps limité à 2 Ko, caractères de contrôle retirés, aucune saisie dans un chemin de fichier, `etat/` interdit en lecture directe, erreurs PHP jamais affichées
- [ ] `server/server.test.ts` : construit le site dans un dossier temporaire, lance `php -S`, et vérifie — racine en texte sans balise, navigateur en HTML, un `POST` valide visible dans `api/etat` et dans l'écran terminal, un `POST` invalide refusé sans changer l'état, sortie PHP identique octet pour octet à `renderScreen` sur un état de référence, lignes ≤ 80 colonnes. Ces tests ne sont ignorés que si `php` est absent et que `REQUIRE_PHP` n'est pas défini ; `ci.yml` définit `REQUIRE_PHP=1`
- [ ] Vérifier (skill `verify`) : tests ciblés, puis `npm run check`, puis `curl.exe -s http://127.0.0.1:<port>/` à la main
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6) ; ajouter dans AGENTS.md §5 la ligne des tests d'intégration PHP

## Critères de fin
- La commande de l'en-tête passe avec `REQUIRE_PHP=1` ; `npm run check` est vert.
- `npm run build` produit `dist/term.json`, `dist/index.php`, `dist/app.html`.
- Le Quality Gate SonarCloud de la PR est vert (couverture des lignes nouvelles comprise).

## Pièges
- Le site vit dans un sous-dossier (`/~LOGIN/NuitInfo/`) : le PHP calcule son adresse de base, rien n'est codé en dur, tous les liens sont relatifs.
- `index.html` passerait avant `index.php` chez Apache : d'où le renommage en `app.html`.
- Le PHP est scanné par SonarCloud : pas de `eval`, pas d'inclusion dynamique, pas de point chaud de sécurité.
- Le PHP fait foi pour personne : la référence est `renderScreen`, le test différentiel les maintient égaux.
- Plan large : confie le moteur de mise en page, les segments et le PHP à des sous-agents distincts, puis intègre et relis tout.

## Passage de relais (→ PROGRESS.md)
Les types de segment disponibles, comment déclarer un écran et une animation, la forme de `dist/`, la commande pour lancer le serveur PHP en local.
