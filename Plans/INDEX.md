# Plans — index

Une session = un plan. Les plans vivent dans des dossiers de catégorie `Plans/<NN Catégorie>/SNNN-slug.md` ; un titre `##` par dossier ci-dessous. Pour démarrer : `Lis AGENTS.md puis exécute Plans/<NN Catégorie>/SNNN-xxx.md (celui-là seulement).` — ou laisse l'orchestrateur les lancer (`/orchestrate` dans une nouvelle session). Les sessions cochent leur ligne ici, sans commentaire. 🧑 = demande un humain.

Tracker : https://claude.ai/artifact/7ULemH7W4LDtjU5kJCw8MR

## 01 Usine

- [x] S000 Mise en place de l'usine : inscription Toyota, fichier d'appel, premier scan vert, Quality Gate sur les PR, protection de `main` (faite hors plan, voir `Docs/PROGRESS.md`)

## 02 Socle

- [x] [S001](02%20Socle/S001-mission-etat-actions.md) Données de mission, état partagé et actions
- [x] [S002](02%20Socle/S002-terminal-de-bout-en-bout.md) Terminal de bout en bout : moteur 80 colonnes, pré-rendu, serveur PHP
- [x] [S003](02%20Socle/S003-deploiement-iut.md) Déploiement sur le serveur de l'IUT et test curl de bout en bout 🧑
- [x] [S004](02%20Socle/S004-store-web.md) Accès à l'état partagé côté web
- [x] [S005](02%20Socle/S005-coque-smartphone.md) Coque smartphone, jetons de design et tests du DOM 🧑

## 03 Cockpit

- [x] [S006](03%20Cockpit/S006-domaine-risque-verdict-porte.md) Domaine : risque, verdict de raid, porte de sortie
- [x] [S007](03%20Cockpit/S007-domaine-taches-jauges-vigilance.md) Domaine : tâches, jauges du camp, vigilance, alertes
- [x] [S008](03%20Cockpit/S008-ecran-verdict-alertes-sos.md) Écran Verdict de raid, alertes plein écran, bouton SOS
- [x] [S009](03%20Cockpit/S009-ecran-porte-de-sortie.md) Écran Porte de sortie
- [x] [S010](03%20Cockpit/S010-ecran-tache-jauges-statut.md) Écrans Prochaine tâche, jauges du camp et statut QG
- [x] [S023](03%20Cockpit/S023-poste-de-pilotage-pc.md) Poste de pilotage PC : coque à panneaux inclinés, plus de téléphone dessiné 🧑
- [x] [S024](03%20Cockpit/S024-decor-3d-du-poste.md) Décor 3D du poste de pilotage : dunes, ciel, pare-brise 🧑
- [x] [S025](03%20Cockpit/S025-instruments-de-bord.md) Instruments de bord : cadrans, compas, voyants 🧑
- [x] [S026](03%20Cockpit/S026-cockpit-3d-scene.md) Cockpit 3D : scène, cabine, caméra 🧑
- [x] [S027](03%20Cockpit/S027-cockpit-3d-instruments.md) Cockpit 3D : instruments réalistes 🧑
- [x] [S028](03%20Cockpit/S028-cockpit-3d-pilotage.md) Cockpit 3D : pilotage, écrans de bord, accessibilité 🧑

## 04 Terminal

- [x] [S011](04%20Terminal/S011-ecrans-curl-et-actions.md) Écrans curl du cockpit et actions (paliers 2 et 3)
- [x] [S022](04%20Terminal/S022-segment-heure-locale.md) Heure locale dans le terminal : verdict de maintenant, retards, alertes
- [x] [S012](04%20Terminal/S012-panache-terminal.md) Panache du terminal : ASCII, couleurs, animation

## 05 Mascotte

- [x] [S013](05%20Mascotte/S013-toktok-regles.md) Toktok : règles de réaction et réglages
- [x] [S014](05%20Mascotte/S014-toktok-interface.md) Toktok : dessin, bulles, réglages, accessibilité

## 06 Casino

- [x] [S015](06%20Casino/S015-table-des-risques-domaine.md) Table des risques et croupier : les règles
- [x] [S016](06%20Casino/S016-table-des-risques-interface.md) Table des risques : l'interface

## 07 Casse-site

- [x] [S017](07%20Casse-site/S017-casse-briques-moteur.md) Test de réflexes : le moteur du casse-briques
- [x] [S018](07%20Casse-site/S018-casse-briques-interface.md) Test de réflexes : l'interface du casse-briques

## 08 Finitions

- [x] [S019](08%20Finitions/S019-carte-et-trace-3d.md) Carte du raid et trace en 3D
- [x] [S020](08%20Finitions/S020-accessibilite-clins-d-oeil-a-propos.md) Accessibilité, légèreté, clins d'œil casino, écran « À propos »
- [ ] [S021](08%20Finitions/S021-gel-et-livraison.md) Gel et livraison 🧑

## 09 Refonte UI

- [ ] [Refonte de l'interface, mobile d'abord](../Docs/REFONTE-UI.md) : un lot par issue GitHub (étiquette `refonte-ui`), D-035
