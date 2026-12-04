# Bilan des 5 défis — Clawdies (relevé le 4 déc. 2026 vers 02h10 UTC / 03h10 Paris)

Sources : fiches 01 à 05 de ce dossier ; dépôt StebanSchrader/NDI2026-Clawdies (`main` = 04365df, PR #51) ; site en ligne https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/ (déployé automatiquement depuis `main`, à jour) ; classement Toyota.
Vérifié en lecture seule : aucun POST envoyé au site.

## Sujet national (NI2018.pdf) : ✅ les 3 volets couverts
- Check-list / suivi ✅ : écran Prochaine tâche (une tâche à la fois, fait / pas fait / valeur), jauges énergie-eau-abri, journal vers le QG. Porte de sortie : durée + mode (à pied / QrX16), liste verte ou rouge, une ligne rouge bloque le départ.
- Cockpit portable ✅ : coque format téléphone et poste de pilotage 3D, verdict PARTIR / ATTENDRE / RENTRER avec la prochaine fenêtre favorable (vent, hygrométrie, prévision dans les données de mission), carte et trace 3D, alertes plein écran orage / serpent / chaleur, SOS (QrX16 ramène au camp ou à l'hélisurface). Mode fatigue / nuit qui simplifie l'écran.
- Télé-assistance ✅ : vigilance mesurée sans formulaire (inactivité, délai de réaction, jeux de réflexes et de cartes), statut QG OK / RALENTI / SILENCE.
- Limites assumées (PLAN.md, hors périmètre) : capteurs, GPS et météo simulés par un scénario ; pas de caméra du téléphone ; pas d'interopérabilité avec de vrais appareils.

## Toyota — TPS : ✅ conforme, à tenir jusqu'à 8h
- Dépôt public ✅, fichier d'appel conforme ✅, empreinte ✅, `SONAR_TOKEN` ✅, `main` protégée (tests + Quality Gate) ✅.
- 280 commits ✅ (≥ 20). Couverture 96,1 % (LCOV) ✅. Gate `main` vert ✅. Points chauds à revoir : 0 ✅.
- Classement : 21e / 52, score 77,55, éligible. Qualité 60/60 ; pente 4,67 ; résilience 0 ; heijunka 7,88/10 ; bonus +5.
- À surveiller : le classement affiche `tests: unavailable` (0 détecté) alors que le job Tests passe ; heijunka bas (2 commits à 02h, 3 à 16h) → garder des commits réguliers chaque heure jusqu'à 8h.

## Othila — curl-moi ça : ✅ paliers couverts, 2 risques
- Accueil (éliminatoire) ✅ : texte, nom, propos en 3 lignes, liste des commandes, 0 balise, 80 colonnes, < 1 s.
- Parcours ✅ : verdict/, porte/, taches/, statut/, veille/, introuvable/ (tous 80 colonnes, < 1 s).
- Interaction ✅ (déclarée et testée en e2e par l'équipe ; pas re-testée ici pour ne rien modifier).
- Panache ✅ : ASCII, couleurs, animation veille/ en ~5 s (< 10 s).
- Lien avec le sujet ✅.
- Risque 1 : un chemin inconnu renvoie le 404 HTML d'Apache (pas le texte « Rien ne va plus »). Connu dans PROGRESS (ErrorDocument à faire).
- Risque 2 : `api/etat/` est listé comme écran mais renvoie du JSON de 425 colonnes.

## CESI — mascotte (Toktok) : ✅ socle couvert
- Originale, liée au sujet ✅ ; ≥ 3 situations ✅ ; aide utile ✅ ; réduire / muette / curseur mémorisé + mode Clippy ✅ ; clavier, sans son, reduced-motion ✅.
- Petit manque déclaré : « départ bloqué » n'est vu qu'à la souris/au toucher (pas au clavier).

## CGI — casino (table des risques) : ✅ couvert, IA à bien défendre
- Intégré ✅, utile (probabilités réelles des risques) ✅, roulette + cartes + jetons ✅, aucun argent ✅.
- Composante IA : croupier adaptatif à règles (bluffe selon le joueur) + modèle de risque. Pas d'apprentissage : à présenter clairement comme « IA embarquée ».
- Bonus casino : 404 « Rien ne va plus » (web + curl), œuf 777, œuf « Les jeux sont faits » ✅. Pas de sons.
- Bonus démo : site en ligne ✅.
- Manque déclaré : jetons non persistés, `earnForTask` non branché.

## Capgemini — casse-site (test de réflexes) : ✅ couvert
- Hébergé et intégré ✅ (onglet Réflexes) ; briques = tâches en retard / heures de chaleur ✅ ; score envoyé au QG ✅.
- Reste : démo de 5 min à préparer.

## Reste à faire côté équipe
- S021 « Gel et livraison » non coché (GO prévu à 7h15).
- Vérifier sur nuitdelinfo.com s'il faut déposer un rendu / texte par défi avant 8h.
- Optionnel : ErrorDocument 404 → `introuvable/` ; retirer `api/etat/` de la liste des écrans curl ou le dire « JSON ».
