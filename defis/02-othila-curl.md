# Othila Academy — curl-moi ça

Source : https://www.nuitdelinfo.com/defis/01a22bfb-7700-71ba-8812-1cc70aa7f82b (relevé le 4 déc. 2026, ~02h)
Clawdies inscrite : oui. Thème : terminal, HTTP, backend.

## Principe
Le jury n'ouvre pas de navigateur. Il tape : `curl -sL --max-time 10 https://votre-site`
- Un navigateur voit le site normal à la même adresse ; curl reçoit la version terminal (texte 80 colonnes, pas de HTML).
- Même application, mêmes données, servie à un autre client.
- Conseils : détecter `User-Agent` / `Accept`, répondre en `text/plain; charset=utf-8`, prévoir une fonction côté serveur, tester avec le vrai curl depuis un autre réseau.

## Paliers et barème (/20)
- [ ] **Accueil — éliminatoire** : la racine renvoie du texte lisible : nom de l'app, propos en 3 lignes, liste des commandes. Aucune balise HTML.
- [ ] **Parcours — 6 pts** : au moins 3 écrans accessibles par leur chemin, contenu réel, navigation claire.
- [ ] **Interaction — 6 pts** : au moins une action qui modifie l'état (ex. `curl -d ...`), effet visible côté terminal ET côté web.
- [ ] **Panache — 6 pts** : mise en page, couleurs, tableaux, ASCII, animation, inventivité.
- [ ] **Lien avec le sujet national — 2 pts.**

## Règles
- [ ] Chaque commande répond en moins de 10 s (animation sans fin coupée à 10 s).
- [ ] 80 colonnes, UTF-8, couleurs ANSI autorisées.
- [ ] Aucune authentification sur les écrans présentés.
- [ ] Site en ligne jusqu'au vendredi 11 décembre.
- [ ] Pas de contenu choquant.
- Égalité : la lisibilité à 80 colonnes départage.
- Le jury lit d'abord une copie enregistrée (seules les couleurs rendues) ; animations vues en direct pour le top 10 → soigner l'écran fixe d'abord.
