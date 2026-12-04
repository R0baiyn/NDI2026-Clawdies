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

## Ce que calcule vraiment `scoring/scoring.py` (lu le 4 déc. vers 02h25 UTC)
- **Qualité 60** : gate `main` vert 20, maintenabilité A 15, sécurité A 10, couverture globale / 60 % × 10, Trivy sans CRITICAL ni HIGH 5. Acquis.
- **Pente 20** : (qualité − premier relevé) / 30 × 20. Premier relevé à 53 → plafond 4,67, déjà atteint.
- **Résilience 10** : 2,5 par run Toyota rouge suivi d'un vert (max 10). Exige des runs rouges, qui font perdre le +5 : on n'y joue pas (AGENTS.md).
- **Heijunka 10** : entropie de Shannon des commits par **heure UTC de la date d'auteur**, divisée par le maximum pour le nombre d'heures présentes. Seuls les commits atteignables depuis `main` comptent (`/commits?since=` sur la branche par défaut), mais avec leur **heure d'auteur** : un commit écrit à 02h UTC et fusionné à 05h compte pour 02h.
  - Une heure presque vide fait baisser la note (relevé à 02h25 UTC : 2 commits à 02h → 7,71 au lieu de 7,88).
  - Simulation : ~40 à 50 commits par heure de 02h à 06h UTC (3h à 7h40 à Paris) → ~9,0. Trois commits isolés à 07h UTC → la note baisse.
- **Bonus +5** : aucun run « TPS Challenge — Appel de l'usine qualité » en échec parmi les 100 derniers runs terminés du dépôt (tous workflows confondus, puis filtrés).
- **Malus −5** : le total du dernier relevé est plus bas que celui d'avant (relevés toutes les ~15 min). Le classement final prend le dernier relevé : ne plus rien pousser après 06h40 UTC, pour que les derniers relevés soient identiques.
- **Malus −10** : gate de `main` rouge. **Éligible** : ≥ 20 commits et gate vert.
- Le champ `tests: unavailable` du classement n'entre dans aucun calcul.

## Notes du dépôt du défi (Haingue/nuitdelinfo2026)
- Gate rouge à 8h = −10 points et perte d'éligibilité.
- Points chauds de sécurité non revus = gate rouge.
- Score : qualité (gate 20, maintenabilité 15, sécurité 10, couverture 10, supply chain 5), pente, résilience, heijunka (régularité horaire), bonus/malus.
