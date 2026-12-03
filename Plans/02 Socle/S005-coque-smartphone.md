# S005 — Coque smartphone, jetons de design et tests du DOM

> Catégorie 02 Socle · Modèle : Opus · Effort : élevé · Risque : moyen · Dépend de : S004 · Taille : M · Humain : 🧑 avis de Dimitri sur le rendu, sans bloquer la suite
> Fichiers touchés : `index.html`, `src/main.ts`, `src/ui/shell.ts`, `src/ui/screen.ts`, `src/ui/mode.ts`, `src/ui/screens/mission.ts`, `src/ui/styles/*.css` et les tests voisins
> Tests : `npx vitest run src/ui src/main.test.ts`

## But
Le cadre dans lequel vivent tous les écrans : un tableau de bord au format téléphone, sobre et réaliste, qui se simplifie la nuit et quand la vigilance baisse (PLAN.md « Coque smartphone » et « Direction visuelle »). C'est aussi le plan qui crée la couche de test du DOM.

## À lire
`AGENTS.md` ; `PLAN.md` sections « Le concept » (ligne Coque) et « Direction visuelle » ; `Docs/DECISIONS.md` D-014 point 4 ; `src/store/store.ts` (S004) ; `src/domain/mission.ts`.

## Étapes
- [ ] `styles/` : jetons de design en propriétés CSS (couleurs du Namib, typographie d'instrument de bord, espacements, tailles de cible ≥ 44 px), thèmes jour, nuit et fatigue portés par un attribut sur la racine
- [ ] `screen.ts` : contrat `UiScreen` (identifiant, libellé, ordre, `mount(racine, contexte)` qui renvoie son nettoyage) ; le contexte fournit le store, la mission, le hasard et l'heure
- [ ] `shell.ts` : cadre téléphone sur grand écran et plein écran sur mobile, navigation entre écrans par l'ancre de l'adresse, écrans trouvés par `import.meta.glob('./screens/*.ts')`, emplacements nommés pour le bouton SOS, la mascotte et l'alerte plein écran
- [ ] `mode.ts` : fonction pure qui choisit le mode (jour, nuit, fatigue) d'après l'heure et les scores de vigilance ; en mode fatigue, moins d'éléments et plus gros
- [ ] `screens/mission.ts` : premier écran réel, la fiche du jour (jour de mission, météo de l'heure, état des robots)
- [ ] `main.ts` : câblage (store HTTP, hasard `cryptoRng`, horloge) ; `index.html` sémantique, sans script en ligne
- [ ] Tests du DOM avec `happy-dom` (déjà installé, à activer par fichier) : navigation, écran inconnu, changement de mode, emplacements présents, rôles et noms accessibles
- [ ] 🧑 Dire à l'orchestrateur que le rendu est prêt à être regardé par Dimitri (`npm run dev`) ; ne pas attendre sa réponse
- [ ] Vérifier (skill `verify`) : tests ciblés, `npm run check`, puis un regard sur l'app qui tourne
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6) ; ajouter dans AGENTS.md §5 la ligne des tests du DOM

## Critères de fin
- La commande de l'en-tête passe ; `npm run check` est vert.
- Un test prouve qu'ajouter un fichier dans `src/ui/screens/` suffit à faire apparaître l'écran.
- Aucune dépendance de style ajoutée ; ni Tailwind, ni Bootstrap.

## Pièges
- Rien qui sente le gabarit : pas de dégradé violet, pas de cartes arrondies partout, pas d'emoji comme icônes. Les icônes sont dessinées en SVG.
- Ne touche ni à `package.json` ni à `vite.config.ts` (S002 les modifie en parallèle).
- Le DOM se construit avec `textContent`, jamais avec une chaîne HTML venue de l'état partagé.
- `prefers-reduced-motion` et navigation au clavier dès ce plan : les écrans suivants en héritent.

## Passage de relais (→ PROGRESS.md)
Le contrat `UiScreen`, les noms des emplacements, les jetons de design disponibles, comment écrire un test du DOM.
