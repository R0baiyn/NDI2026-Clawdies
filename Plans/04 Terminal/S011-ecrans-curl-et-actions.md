# S011 — Écrans curl du cockpit et actions (paliers 2 et 3)

> Catégorie 04 Terminal · Modèle : Opus · Effort : moyen · Risque : moyen · Dépend de : S002, S006, S007 · Taille : M · Humain : non
> Fichiers touchés : `src/term/screens/verdict.ts`, `src/term/screens/porte.ts`, `src/term/screens/taches.ts`, `src/term/screens/statut.ts` et leurs tests ; `tests/e2e/` (flux ajoutés) ; `server/server.test.ts` (cas ajoutés)
> Tests : `npx vitest run src/term server`

## But
La console de Star Command : le QG interroge le cockpit avec `curl` et agit dessus. Vise les paliers « parcours » (6 points : au moins trois écrans par chemin, contenu réel, navigation claire) et « interaction » (6 points : une action qui change l'état, visible sur le terminal et sur le web) de curl-moi ça.

## À lire
`AGENTS.md` ; `PLAN.md` ligne « Othila — curl-moi ça » ; l'entrée PROGRESS de S002 (types de segment, déclaration d'un écran) ; `src/domain/verdict.ts`, `gate.ts`, `tasks.ts`, `camp.ts`, `vigilance.ts` ; `src/domain/actions.ts`.

## Étapes
- [x] `screens/verdict.ts` : le verdict de raid, ses raisons, la prochaine fenêtre, les risques en tableau
- [x] `screens/porte.ts` : le paquetage en lignes vertes et rouges selon la sortie en cours
- [x] `screens/taches.ts` : la liste des tâches avec leur état, la prochaine tâche mise en avant, les trois jauges du camp ; chaque tâche a son chemin (`taches/<id>`) et la commande `curl -d` qui la marque faite est écrite à côté
- [x] `screens/statut.ts` : OK, RALENTI ou SILENCE, dernier signe de vie, scores de vigilance, message du QG et la commande pour en envoyer un
- [x] Chaque écran finit par une ligne de navigation vers les autres ; l'accueil les liste tous
- [x] Tests : chaque écran rendu pour plusieurs états (`it.each`), 80 colonnes au plus pour toutes les variantes, aucune balise ; test serveur : `POST taches/<id>` puis lecture de l'écran et de `api/etat`
- [x] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis les vraies commandes `curl.exe` contre `php -S`
- [x] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe avec `REQUIRE_PHP=1` ; `npm run check` est vert.
- Au moins quatre chemins en plus de la racine répondent en texte.
- `curl -d "fait=1" <base>/taches/<id>` change l'écran `taches` et `api/etat` (test serveur).

## Pièges
- **Ne modifie pas `server/index.php`.** S'il manque un type de segment, arrête-toi et demande à l'orchestrateur : c'est un plan dédié.
- Les règles viennent du domaine : l'écran pré-rend une variante par cas, il ne recalcule rien côté serveur.
- Les commandes affichées utilisent l'adresse de base fournie par le serveur, pas une adresse codée en dur.
- Le jury lit d'abord une copie fixe : l'écran doit être complet sans animation.

## Passage de relais (→ PROGRESS.md)
La liste des chemins et des commandes `curl`, à reprendre dans l'écran « À propos » et le texte de rendu.
