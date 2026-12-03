# Namib 121 — vision

## But

Rendre, le vendredi 4 décembre 2026 à 8h01, un site en ligne qui répond au sujet NDI 2018 « l'assistance numérique d'un explorateur en conditions extrêmes » et à cinq défis, depuis une usine logicielle qui reste verte toute la nuit. Destinataires : le jury national, les cinq jurys de défis, et l'équipe elle-même (dépôt public).

Le point clé du sujet : **l'interface doit rester simple même quand l'explorateur est épuisé.** Tout écran qui demande de réfléchir est raté.

## Le concept (fusion des idées de l'équipe)

Un téléphone de terrain, pas un site vitrine. L'explorateur vit 121 jours seul dans le Namib ; l'app lui pose une question à la fois.

| Écran | Ce qu'il fait | Idée de |
|---|---|---|
| **Coque smartphone** | Cadre de tableau de bord au format téléphone. S'adapte à l'heure et à la fatigue : la nuit et quand la vigilance baisse, moins d'éléments, plus gros. | Stéban |
| **Verdict de raid** | Plein écran : PARTIR, ATTENDRE ou RENTRER. Deux raisons au plus, et la prochaine fenêtre favorable. | Alex |
| **Porte de sortie** | Bouton « Je sors », durée (2 h, demi-journée, 4 jours) et mode (à pied, avec QrX16). Liste courte verte ou rouge : eau, radio, batterie, trousse, position du camp. Une ligne rouge bloque le départ et dit pourquoi en une phrase. Le paquetage se voit sur la silhouette de l'explorateur : sans foulard, la conséquence est chiffrée. | Alex + Lucie |
| **Prochaine tâche** | L'accueil ne montre que la prochaine tâche : un geste, une preuve (fait, pas fait, valeur), puis la suivante. Le camp tient en trois jauges (énergie, eau, abri) ; une jauge basse devient la prochaine tâche. Le journal part seul vers le QG. | Alex + Lucie |
| **Statut QG** | Côté explorateur, aucun formulaire : l'app suit les tâches, le délai de réaction, le dernier signe de vie. Côté QG, une ligne : OK, RALENTI ou SILENCE, avec le dernier point GPS. | Alex |
| **Carte et trace** | Relief de dunes en 3D, position, météo, et la trace du raid que l'on peut rejouer avec ses chiffres utiles (distance, eau bue, pauses). | Lucie + Dimitri |
| **Alertes** | Orage ou serpent détecté par CH2019 : l'alerte remplace tout l'écran, avec une seule action (s'abriter, rentrer, acquitter) et une animation sobre. | Alex + Lucie |
| **Bouton SOS** | Toujours atteignable. Prévient le QG ; sans réaction de l'explorateur, QrX16 propose le retour au camp ou à l'hélisurface. | Lucie + Alex |

## Les cinq défis, intégrés au produit

Idée directrice : **chaque mini-jeu est un capteur de vigilance déguisé.** Le sujet demande de vérifier automatiquement que l'explorateur est « actif, conscient, dynamique » ; les jeux le mesurent sans formulaire et alimentent le statut QG.

| Défi | Dans l'app | Exigences à vérifier |
|---|---|---|
| **Toyota — Développez façon TPS** (catégorie 01) | L'usine : CI Toyota sur `main`, nos contrôles sur chaque PR, `main` protégée. | Dépôt public ; fichier d'appel intact ; `main` protégée (fusion bloquée si gate rouge) ; `SONAR_TOKEN` de l'équipe ; ≥ 20 commits ; rapport de couverture LCOV ; gate vert à la fin. |
| **Othila — curl-moi ça** (04) | La console de Star Command : le QG interroge le cockpit avec `curl`. Mêmes données que le site. | Éliminatoire : la racine renvoie du texte (nom, propos en 3 lignes, commandes), zéro balise. 6 pts : ≥ 3 écrans par chemin. 6 pts : une action `curl -d` qui change l'état, visible sur le terminal et sur le web. 6 pts : panache (couleurs ANSI, tableaux, ASCII, animation ≤ 10 s). 2 pts : lien avec le sujet. 80 colonnes, < 10 s, sans authentification, en ligne jusqu'au 11 décembre. |
| **CESI — mascotte d'antan** (05) | **Toktok**, un ténébrion du Namib (le scarabée qui boit le brouillard et tambourine sur le sable). Il tapote pour prévenir. | Originale ; réagit à ≥ 3 situations réelles (arrivée sur la porte de sortie, départ bloqué, tâche réussie, inactivité) ; une aide concrète au moins ; réductible, muette, curseur « discrète ↔ bavarde » mémorisé ; clavier, sans le son, `prefers-reduced-motion`. Bonus : un « mode Clippy » insistant. |
| **CGI — All in sur l'expérience** (06) | **La table des risques** : avant un raid, une roulette dont les secteurs ont la taille des vrais risques calculés (coup de chaleur, orage, panne radio). On la relance pour sentir les probabilités. Puis une main de cartes contre un croupier qui bluffe et s'adapte au joueur : le temps de réaction et la justesse mesurent la vigilance. Les jetons sont les marges d'eau et d'énergie. | Intégrée ; utile ; mécanique de casino détournée ; composante IA utile (modèle de risque + adversaire adaptatif, embarqués) ; aucun argent réel. Bonus : +1 par clin d'œil casino (page 404, sons, œufs de Pâques), +1 si le jury accède au site en ligne. |
| **Capgemini — Casse-site** (07) | **Test de réflexes** : un casse-briques de 30 secondes dont les briques sont les données du jour (heures de chaleur, tâches en retard). Le score de réflexes part au QG. | Originalité, réalisation, mécaniques, plaisir ; hébergé et intégré au site ; rien d'offensant ; présentable en 5 minutes. |

## Direction visuelle (Dimitri)

Réaliste et sobre : un instrument de terrain, à l'opposé d'un jeu kawaii. Matières et couleurs du Namib (sable, roche, ciel dur), typographie d'instrument de bord, gros contrastes lisibles en plein soleil. Pas de dégradé violet, pas de cartes arrondies partout, pas d'emoji en guise d'icônes, rien qui sente le gabarit. CSS écrit à la main. La 3D sert à lire le terrain, pas à décorer. Toute nouvelle direction visuelle est validée par Dimitri (🧑).

## Architecture

- **Le domaine en TypeScript pur** (`src/domain/`) porte toutes les règles et se teste sans navigateur. L'heure et le hasard lui sont injectés.
- **Deux rendus de la même donnée** : `src/ui/` (web) et `src/term/` (texte 80 colonnes).
- **Serveur IUT = Apache + PHP, sans Node.** La CI Toyota ne sait pas tester le PHP : chaque ligne PHP compte comme non couverte. Donc `server/` reste minimal et sans règle métier : il stocke l'état partagé dans un fichier, valide les écritures par liste blanche, et envoie à `curl` des écrans **pré-rendus par le TypeScript à la construction**, dont il choisit les variantes selon l'état. Ajouter un écran terminal ne touche pas au PHP.
- **État partagé** : petit, plat, lu par le web et par le terminal ; modifié depuis les deux.
- **IA embarquée** : aucun appel réseau, aucune clé.

## État actuel (S000)

Cadre de travail, squelette TypeScript testé, contrôles locaux et CI de PR en place. Aucune fonctionnalité. L'équipe n'est pas encore inscrite au défi Toyota.

## Phases (une catégorie de plans par phase)

1. **01 Usine** — inscription Toyota, fichier d'appel, premier scan, lecture des vraies conditions du gate, analyse SonarCloud des PR, protection de `main`. À finir en premier.
2. **02 Socle** — sonde du serveur IUT (version de PHP, réécriture d'URL, écriture de fichier, accès `curl` depuis l'extérieur), état partagé (PHP + `src/store/`), données de mission, coque smartphone et jetons de design, déploiement.
3. **03 Cockpit** — verdict, porte de sortie, prochaine tâche, statut QG, alertes, SOS, puis carte et trace.
4. **04 Terminal** — palier éliminatoire d'abord, puis parcours, interaction, panache.
5. **05 Mascotte** — Toktok et ses réglages.
6. **06 Casino** — table des risques, croupier, jetons.
7. **07 Casse-site** — test de réflexes.
8. **08 Finitions** — accessibilité, légèreté, clins d'œil casino, page 404, texte de présentation, gel et livraison.

Couches de test encore absentes, à créer par les premiers plans concernés : tests du DOM (`happy-dom`), comparaison des écrans terminal entre le TypeScript et le PHP (fichiers de référence), test de bout en bout `curl` contre le site déployé.

**Ordre de sacrifice si la nuit manque** : 3D de la carte → rejeu de la trace → mode Clippy → animation terminal → casse-briques réduit à un niveau. On ne sacrifie jamais : le gate vert, le palier éliminatoire de curl, les quatre écrans du cockpit.

## Étapes humaines 🧑

- **Stéban (propriétaire du dépôt)** : passer le dépôt en public ; importer le dépôt dans SonarCloud, désactiver l'analyse automatique, noter la clé d'organisation ; créer le secret `SONAR_TOKEN` ; ouvrir l'issue d'inscription Toyota et transmettre le fichier d'appel généré ; protéger `main` ; revoir les points chauds de sécurité dans SonarCloud quand il y en a.
- **Le compte étudiant qui héberge** (à désigner) : sur le serveur de l'IUT, créer `~/public_html/NuitInfo`, donner les droits au serveur web (`setfacl`), puis lancer `npm run deploy` à chaque dépôt (détail dans S003).
- **Dimitri** : valider la direction visuelle.
- **Toute l'équipe** : remplir « Qui fait quoi » dans `AGENTS.md`.

## Hors périmètre

Vrais capteurs et vrai GPS (tout est simulé par un scénario de mission), comptes utilisateurs, application native, base de données, appel à un modèle de langage, argent réel, traduction.
