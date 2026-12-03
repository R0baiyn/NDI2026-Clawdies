# S007 — Domaine : tâches, jauges du camp, vigilance, alertes

> Catégorie 03 Cockpit · Modèle : Opus · Effort : moyen · Risque : moyen · Dépend de : S001 · Taille : M · Humain : non
> Fichiers touchés : `src/domain/tasks.ts`, `src/domain/camp.ts`, `src/domain/vigilance.ts`, `src/domain/alerts.ts` et leurs tests voisins
> Tests : `npx vitest run src/domain/tasks.test.ts src/domain/camp.test.ts src/domain/vigilance.test.ts src/domain/alerts.test.ts`

## But
Les règles du quotidien de l'explorateur et de son suivi par le QG : quelle tâche vient ensuite, dans quel état est le camp, l'explorateur est-il encore vigilant, quelle alerte prend l'écran (PLAN.md, écrans Prochaine tâche, Statut QG, Alertes).

## À lire
`AGENTS.md` ; `PLAN.md` lignes « Prochaine tâche », « Statut QG », « Alertes », « Bouton SOS » ; `NI2018.pdf` page 2, « Télé-assistance vie » ; `src/domain/mission.ts`, `src/domain/state.ts` (S001).

## Étapes
- [x] `tasks.ts` : la prochaine tâche (la première non faite, sauf si une jauge basse passe devant), les tâches en retard, et le journal envoyé au QG (heure, tâche, résultat)
- [x] `camp.ts` : les trois jauges (énergie, eau, abri) d'après la mission et les tâches faites ; une jauge sous son seuil devient une tâche prioritaire
- [x] `vigilance.ts` : le statut QG — OK, RALENTI ou SILENCE — d'après l'âge du dernier signe de vie, les tâches en retard et les scores de réflexes et de cartes ; sans réaction, proposition de retour par QrX16 au camp ou à l'hélisurface
- [x] `alerts.ts` : les alertes actives (orage imminent, serpent détecté par CH2019, coup de chaleur), leur action unique (s'abriter, rentrer au camp, acquitter) et l'effet de l'acquittement
- [x] Tests : tables de cas pour chaque seuil, ordre des tâches, passage OK → RALENTI → SILENCE avec une heure injectée
- [x] Vérifier (skill `verify`) : tests ciblés, puis `npm run check`
- [x] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve qu'une jauge basse devient la prochaine tâche.
- Un test prouve le passage à SILENCE après le délai sans signe de vie.

## Pièges
- Les seuils (délais, niveaux) sont exportés en constantes : les écrans terminal les utilisent tels quels dans leurs segments.
- Fonctions pures, heure en paramètre.
- Quatre modules indépendants : un sous-agent par module, puis relecture d'ensemble.

## Passage de relais (→ PROGRESS.md)
Les signatures, les seuils exportés, les identifiants des alertes.
