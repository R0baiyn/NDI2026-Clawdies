# S022 — Heure locale dans le terminal : verdict de maintenant, retards, alertes

> Catégorie 04 Terminal · Modèle : Opus · Effort : élevé · Risque : élevé · Dépend de : S011 · Taille : M · Humain : non
> Fichiers touchés : `src/term/segments.ts`, `src/term/bundle.ts`, `server/index.php`, `server/server.test.ts` et leurs tests ; `src/term/screens/verdict.ts`, `src/term/screens/statut.ts`, `src/term/screens/taches.ts` et leurs tests
> Tests : `REQUIRE_PHP=1 npx vitest run src/term server`

## But
Le terminal ne connaît pas l'heure qu'il est : `curl` ne peut ni donner le verdict de maintenant, ni dire quelles tâches sont en retard, ni suivre les alertes déclenchées par l'heure (écarts notés par S011). Ce plan ajoute au socle un seul type de segment, « heure locale », interprété à l'identique par le TypeScript et le PHP, puis branche les écrans de S011 dessus : `curl` et le web disent la même chose à la même heure.

## À lire
`AGENTS.md` ; D-014, D-019, D-020, D-021 et D-022 dans `Docs/DECISIONS.md` ; les entrées PROGRESS de S002 (segments) et de S011 (écarts terminal ↔ web, variantes pré-rendues par heure) ; `src/term/segments.ts`, `server/index.php`, `src/domain/tasks.ts` (`NAMIB_UTC_OFFSET_HOURS`, `localHour`).

## Étapes
- [x] `segments.ts` : un type de segment qui choisit une variante d'après l'heure locale (décalage UTC donné par le segment) ; l'heure vient du `now` déjà passé au rendu, jamais d'une horloge lue dans le module
- [x] `server/index.php` : le même segment, le plus petit ajout possible, sans règle métier ; les tests fixent l'heure comme ils le font déjà pour `age`
- [x] `server/server.test.ts` : sortie identique octet pour octet entre `renderScreen` et le PHP à plusieurs heures, dont le passage de 23 h à 0 h et le décalage UTC+2
- [x] Écran verdict : la décision de maintenant en tête (variante de l'heure locale pour le plan en cours), le tableau des 24 heures de S011 conservé dessous
- [x] Écrans tâches et statut : les tâches en retard et les alertes actives à l'heure locale, pré-rendues avec `overdueTasks`, `activeAlerts` et `decideRaid`, sans recopier une règle du domaine
- [x] Vérifier (skill `verify`) : tests ciblés, `npm run check`, `npm run build`, puis `curl.exe` contre `php -S`
- [x] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe avec `REQUIRE_PHP=1` ; `npm run check` est vert.
- Un test prouve que le PHP et `renderScreen` rendent le même écran verdict à deux heures locales qui donnent des décisions différentes.
- Un test prouve qu'une tâche dont l'échéance est passée apparaît en retard à l'heure locale, et pas une heure avant.
- Le Quality Gate SonarCloud de la PR est vert ; la couverture de `main` reste ≥ 84 % avec le PHP compté à zéro (calcul écrit dans PROGRESS).

## Pièges
- `server/` : seul ce plan y touche, et son diff passe une revue indépendante. Aucune nouvelle entrée lue dans la requête, aucune saisie brute renvoyée.
- Un seul type de segment : ni compteur, ni arithmétique générique. Si la règle « 2 tâches en retard → RALENTI » ne s'exprime pas sans cela, laisse-la au web et écris l'écart sur l'écran.
- `term.json` grossit avec les variantes par heure : mesure sa taille et le temps de réponse (moins de 10 s exigés, vise moins d'une seconde).
- Chaque ligne de PHP compte à zéro sur `main` (D-020) : ajoutes-en le moins possible.

## Passage de relais (→ PROGRESS.md)
La forme du segment, pour S012 qui retouche la mise en page des mêmes écrans, et les écarts terminal ↔ web qui restent.
