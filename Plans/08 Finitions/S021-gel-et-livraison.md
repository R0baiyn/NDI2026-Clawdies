# S021 — Gel et livraison

> Catégorie 08 Finitions · Modèle : Sonnet · Effort : élevé · Risque : moyen · Dépend de : tous les plans fusionnés à 7h15 · Taille : S · Humain : 🧑 dernier dépôt sur le serveur et rendu sur la plateforme NDI
> Fichiers touchés : `Docs/LIVRAISON.md`, `README.md`, `Docs/PROGRESS.md`
> Tests : `npm run check` puis `SITE_URL=<adresse du site> npm run e2e`

## But
Livrer à 8h01 un site en ligne et un dépôt au Quality Gate vert, sans régression au dernier scan (PLAN.md, AGENTS.md §4 pièges 4 à 6). **À démarrer à 7h15 quoi qu'il reste dans l'INDEX.**

## À lire
`AGENTS.md` ; `PLAN.md` tableau des défis et « Ordre de sacrifice » ; `Docs/DEPLOIEMENT.md` ; les 5 dernières entrées de `Docs/PROGRESS.md`.

## Étapes
- [ ] Gel : plus aucune fonctionnalité ; lister les PR ouvertes et dire à l'orchestrateur lesquelles fusionner ou fermer
- [ ] `npm run check` et `npm run build` sur `main` à jour
- [ ] 🧑 Dernier dépôt sur le serveur de l'IUT (`Docs/DEPLOIEMENT.md`)
- [ ] `npm run e2e` contre le site en ligne, puis les commandes `curl.exe` de chaque chemin à la main
- [ ] `Docs/LIVRAISON.md` : pour chacun des cinq défis, chaque exigence de PLAN.md avec sa preuve (une commande, un chemin, un écran) et ce qui n'a pas été fait
- [ ] Usine : dernier run Toyota vert, Quality Gate OK, au moins 20 commits sur la nuit, score du classement noté ; aucune fusion après 7h40
- [ ] 🧑 Rendu sur la plateforme de la Nuit de l'Info : adresse du site, adresse du dépôt, texte de présentation tiré de `Docs/LIVRAISON.md`
- [ ] Vérifier (skill `verify`) : tout ce qui précède, avec PASS ou FAIL pour chaque ligne
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- La commande de l'en-tête passe contre le site en ligne.
- `curl.exe -sL --max-time 10 <adresse>` renvoie l'accueil en texte.
- Le dernier run Toyota sur `main` est vert et le classement affiche l'équipe comme éligible.

## Pièges
- Un scan rouge à 8h coûte 10 points et l'éligibilité : mieux vaut ne pas fusionner qu'une fusion douteuse à 7h35.
- Le dernier scan ne doit pas être en régression par rapport au précédent (5 points).
- Le site doit rester en ligne jusqu'au 11 décembre : ne rien supprimer sur le serveur après le rendu.

## Passage de relais (→ PROGRESS.md)
Le score final, ce qui a été sacrifié, ce qu'il faut surveiller jusqu'au 11 décembre.
