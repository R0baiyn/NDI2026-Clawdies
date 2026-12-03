# S003 — Déploiement sur le serveur de l'IUT et test curl de bout en bout

> Catégorie 02 Socle · Modèle : Sonnet · Effort : élevé · Risque : moyen · Dépend de : S002 · Taille : M · Humain : 🧑 préparer le dossier sur le serveur et lancer le dépôt
> Fichiers touchés : `Docs/DEPLOIEMENT.md`, `tests/e2e/` (tests contre le site en ligne), `package.json` (scripts `deploy` et `e2e`), `AGENTS.md` §2 et §5, `README.md`
> Tests : `SITE_URL=<adresse du site> npm run e2e`

## But
Mettre le site en ligne pour la première fois et prouver le palier éliminatoire de curl-moi ça avec le vrai `curl`, depuis l'extérieur (PLAN.md, D-013). À partir d'ici, chaque fusion peut être redéployée par une seule commande.

## À lire
`AGENTS.md` ; `Docs/DECISIONS.md` D-013 ; l'entrée PROGRESS de S002 ; `.claude/skills/verify/SKILL.md` (flux critiques 1 et 2).

## Étapes
- [x] `Docs/DEPLOIEMENT.md` : la préparation à faire une seule fois par le compte étudiant qui héberge — `ssh LOGIN@162.38.222.93 -p 6666`, créer `~/public_html/NuitInfo`, donner les droits au serveur web (`setfacl -R -m u:www-data:rwx,d:u:www-data:r-x NuitInfo`), rendre `NuitInfo/etat` inscriptible par `www-data` — puis la commande de dépôt
- [x] Script `deploy` : construit puis copie `dist/` vers `public_html/NuitInfo/` par `scp` (port 6666), en gardant `etat/etat.json` déjà présent sur le serveur ; le login vient d'une variable d'environnement, le mot de passe est demandé à l'humain dans son propre terminal, rien n'est écrit dans le dépôt
- [x] 🧑 Demander à l'orchestrateur : qui héberge (son login), puis faire faire la préparation et le premier dépôt
- [x] Tests de bout en bout paramétrés par `SITE_URL`, sans réseau dans `npm test` : la racine répond en texte sans balise en moins de 10 s ; un `POST` change l'état, visible dans l'écran terminal et dans `api/etat`
- [x] Lancer `curl.exe -sL --max-time 10 <adresse>` et `npm run e2e` contre le site en ligne ; noter la version de PHP constatée
- [x] Écrire l'adresse du site dans `AGENTS.md` §2 et `README.md` ; ajouter la ligne `npm run e2e` dans AGENTS.md §5
- [ ] Vérifier (skill `verify`) : `npm run check`
- [ ] Entrée PROGRESS, ligne d'INDEX, commit, push et PR (AGENTS.md §6)

## Critères de fin
- `curl.exe -sL --max-time 10 <adresse>` renvoie le nom de l'application, trois lignes de propos et la liste des commandes, sans `<`.
- La commande de l'en-tête passe contre le site en ligne.
- `npm test` reste vert sans `SITE_URL` et sans réseau.

## Pièges
- Aucune session ne saisit ni ne stocke le mot de passe du compte étudiant : c'est l'humain qui lance la commande.
- Pas de script JavaScript hors de `src/` sans test : préférer une ligne de script npm et de la documentation.
- Le dépôt ne doit jamais écraser l'état partagé déjà en ligne.
- Si le serveur refuse l'écriture dans `etat/`, c'est un problème de droits (`setfacl`), pas de code.
- Certains hébergeurs bloquent `curl` : tester depuis un autre réseau que celui de l'IUT (partage de connexion).

## Passage de relais (→ PROGRESS.md)
L'adresse du site, le login qui héberge, la commande de dépôt exacte, la version de PHP, et tout écart entre le serveur de l'IUT et `php -S`.
