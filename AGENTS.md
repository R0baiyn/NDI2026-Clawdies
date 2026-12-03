# AGENTS.md — Équipe Clawdies, Nuit de l'Info 2026

Ce fichier est lu par **toutes les IA de l'équipe** (Cursor le lit tout seul, Claude Code via `CLAUDE.md`).
Gardez-le court et à jour : c'est la mémoire commune du projet. Une décision prise sur Discord = une ligne ici.

## Contexte

- Événement : Nuit de l'Info 2026 — une nuit, rendu au petit matin. **La vitesse et un rendu qui marche passent avant la perfection.**
- Sujet : _à remplir au lancement_
- Défis choisis : _à remplir (nom du défi → qui s'en occupe)_
- URL de déploiement : _à remplir_

## Stack

_À remplir dès qu'elle est choisie (langage, framework, comment lancer, comment déployer)._

```
# installer :
# lancer en local :
# déployer :
```

## Règles pour les IA (et les humains)

1. **Ne jamais casser `main`.** `main` doit toujours se lancer et pouvoir être déployé. Travailler sur une branche `prenom/sujet`, ouvrir une PR, la fusionner vite.
2. **Petits changements.** Une PR = une fonctionnalité ou un correctif. Pas de gros refactor sans en parler sur Discord.
3. **Ne pas toucher au travail des autres** sans prévenir : regarder qui est dessus (tableau ci-dessous).
4. **Pas de nouvelle dépendance ou de changement de stack** sans accord de l'équipe.
5. **Pas de secrets dans le dépôt** (clés d'API, mots de passe) : utiliser `.env`, qui est ignoré par git, et un `.env.example`.
6. **Tester avant de pousser** : au minimum lancer l'app et vérifier que la page / la fonctionnalité marche.
7. **Code et commentaires** : noms clairs, commentaires seulement là où c'est utile. Messages de commit courts, en français.
8. **Accessibilité et éco-conception** comptent souvent dans les défis de la NDI : HTML sémantique, contrastes, textes alternatifs, pages légères.
9. En cas de doute sur ce que veut l'équipe : **demander à l'humain** plutôt que deviner.

## Qui fait quoi

| Personne | Partie / défi | Branche |
|----------|---------------|---------|
| _..._    | _..._         | _..._   |

## Arborescence

_À remplir quand la structure existe (dossier → rôle)._

## Décisions prises

_Une ligne par décision, avec l'heure. Ex. : `22h10 — on part sur React + Vite, déploiement Vercel.`_
