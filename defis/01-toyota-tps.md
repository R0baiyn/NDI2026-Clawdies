# Toyota — Développez façon TPS

Source : https://www.nuitdelinfo.com/defis/01a22d66-47a5-78af-bc8f-61b1e59273e3 (relevé le 4 déc. 2026, ~02h)
Clawdies inscrite : oui (issue https://github.com/Haingue/nuitdelinfo2026/issues/76)
Thème : sécurité, qualité, kaizen. Classement : https://haingue.github.io/nuitdelinfo2026/

## Ce qui est jugé
Discipline de production : Quality Gate vert, tests, couverture, régularité des commits, trajectoire Kaizen. « Le produit qui gagne n'est pas celui qui a le plus de fonctionnalités, mais la meilleure qualité. »

## Exigences
- [ ] Dépôt GitHub public, actif de l'inscription à la clôture.
- [ ] Fichier d'appel du workflow Toyota strictement conforme au modèle (non modifiable).
- [ ] `main` protégée : fusion bloquée si le Quality Gate SonarCloud est rouge.
- [ ] Token SonarCloud propre à l'équipe, créé par le propriétaire, dans le secret `SONAR_TOKEN`.
- [ ] Empreinte d'identité de l'inscription présente dans le fichier d'appel.
- [ ] Au moins 20 commits sur la nuit.
- [ ] Projet testé et scanné, avec rapport de couverture (JaCoCo, pytest-cov ou LCOV/Vitest).

## Notes du dépôt du défi (Haingue/nuitdelinfo2026)
- Gate rouge à 8h = −10 points et perte d'éligibilité.
- Points chauds de sécurité non revus = gate rouge.
- Score : qualité (gate 20, maintenabilité 15, sécurité 10, couverture 10, supply chain 5), pente, résilience, heijunka (régularité horaire), bonus/malus.
