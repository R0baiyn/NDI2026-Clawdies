# Déploiement sur le serveur de l'IUT

Site : https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/ (compte étudiant `paped`, D-016). Apache 2.4 + PHP 8.5 (FPM), sans Node. Le site vit dans un sous-dossier : tous ses chemins sont relatifs.

## Préparation (une seule fois, déjà faite le 3 déc.)

Par le compte qui héberge, sur le serveur :

```
ssh paped@162.38.222.93 -p 6666
mkdir -p ~/public_html/NuitInfo/etat
setfacl -R -m u:www-data:rwx,d:u:www-data:r-x ~/public_html/NuitInfo
setfacl -R -m u:www-data:rwx,d:u:www-data:rwx ~/public_html/NuitInfo/etat
```

`etat/` doit rester inscriptible par le serveur web : c'est là que `etat.json` est créé au premier `POST`. Si une écriture échoue, c'est un problème de droits (`getfacl`), pas de code.

## Déposer automatiquement (D-034)

`.github/workflows/deploy.yml` construit et dépose le site à chaque push sur `main`, puis vérifie que la racine répond. On peut aussi le lancer à la main : onglet Actions → « Déploiement sur le serveur de l'IUT » → « Run workflow ». Un seul dépôt tourne à la fois ; les pushes arrivés pendant ce temps se résument au dernier. Un échec ici ne touche pas au score Toyota.

Il lit la clé privée dans le secret `DEPLOY_SSH_KEY` ; la clé publique du serveur (ed25519, port 6666) est épinglée dans le workflow. Mise en place, une seule fois, par un humain :

```
ssh-keygen -t ed25519 -N "" -C "deploiement-github" -f deploy_key
```

1. Ajouter le contenu de `deploy_key.pub` au compte `paped`, précédé de `restrict ` (ni terminal ni redirection, `scp` marche toujours) : `ssh paped@162.38.222.93 -p 6666`, puis une ligne `restrict ssh-ed25519 AAAA… deploiement-github` dans `~/.ssh/authorized_keys`.
2. Mettre la clé privée dans le secret du dépôt : `gh secret set DEPLOY_SSH_KEY < deploy_key`.
3. Effacer `deploy_key` et `deploy_key.pub` du poste.

Pour couper le déploiement automatique : retirer la ligne de `authorized_keys` (ou le secret).

## Déposer à la main

Depuis ce dépôt (clé SSH installée sur le serveur, sinon le mot de passe est demandé **dans ton terminal**, jamais à une IA) :

```
npm run deploy
```

Construit `dist/` puis le copie dans `public_html/NuitInfo/` par `scp -P 6666`. Le dépôt :

- **garde l'état partagé** : `etat/etat.json` n'est jamais dans `dist/` (créé seulement au premier `POST`, et `npm run build` vide `dist/`), donc jamais écrasé ;
- n'efface rien : un fichier retiré du site reste sur le serveur jusqu'à suppression à la main (`ssh`, dans `public_html/NuitInfo/` seulement) ;
- a le login du compte écrit dans `package.json` (ce n'est pas un secret : il est dans l'adresse du site). Un autre compte : changer `paped@` dans le script `deploy`.

## Vérifier le site en ligne

```
curl.exe -sL --max-time 10 https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/
$env:SITE_URL = 'https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/'; npm run e2e
```

(sous bash : `SITE_URL=… npm run e2e`). Les tests de bout en bout sont dans `tests/e2e/`, un fichier `<flux>.e2e.ts` par flux ; ils remettent l'état partagé comme ils l'ont trouvé. Hors de `npm test` : ils ont besoin du réseau.

## Écarts constatés entre l'Apache de l'IUT et `php -S` (3 déc., S003)

- `etat/etat.json` et `etat/` : **403** en lecture directe (`etat/.htaccess` est pris en compte).
- Chemin **sans `/` final** : Apache répond **301** (page HTML) vers le chemin avec `/`. Un `curl -d` sans `-X POST` suivi avec `-L` devient un `GET` : « Méthode non permise ». Toujours écrire le `/` final (D-021) ; `-L --post301` suivrait, mais ne pas compter dessus.
- Chemin **inconnu** (`/nimportequoi/`, `/foo.txt`) : **404 HTML** d'Apache (`text/html`), pas le 404 texte du routeur. Un dossier sans `index.php` (`assets/`) : 404 PHP-FPM en texte (« File not found. »).
- Le routeur tourne sous le compte `paped` (fichiers d'état créés par `paped`, mode 660).
- La racine envoie la page web à un navigateur (`Accept: text/html`) et le texte à `curl`.
- Un `scp` remet des droits `755` sur les dossiers déposés ; l'écriture dans `etat/` reste possible.
