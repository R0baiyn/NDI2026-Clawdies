# Décisions

`D-NNN — date — décision — pourquoi — plans concernés`. Ne jamais réécrire une entrée ; la remplacer par une nouvelle.

- D-001 — 2026-12-03 19h40 — Sujet NDI 2018 (explorateur en conditions extrêmes), décor du Namib suivi fidèlement, pas de transposition sur Mars — les quatre idées de l'équipe y convergent, et le défi Toyota retire 50 points à un projet hors sujet — tous.
- D-002 — 2026-12-03 19h40 — TypeScript + Vite sans framework d'interface, CSS écrit à la main, Vitest ; `three` pour la 3D — léger, entièrement testable pour le Quality Gate, et pas d'allure de gabarit — tous.
- D-003 — 2026-12-03 19h50 — Hébergement sur le serveur de l'IUT (Apache + PHP, HTTPS public, pas de Node). PHP minimal, sans règle métier, figé après le socle ; les écrans terminal sont pré-rendus par le TypeScript à la construction — la CI Toyota ne teste pas le PHP, chaque ligne PHP compte comme non couverte — 02, 04.
- D-004 — 2026-12-03 19h50 — IA embarquée sans clé (modèle de risque probabiliste, croupier adaptatif). Un modèle de langage ne viendra que par un plan optionnel décidé par l'équipe — zéro secret, zéro coût, fonctionne en démonstration — 06.
- D-005 — 2026-12-03 19h50 — Tracker en artifact Claude seulement, pas de page locale — SonarCloud scanne tout le dépôt, une page générée y ajouterait du code à couvrir — tous.
- D-006 — 2026-12-03 19h55 — Branche `prenom/SNNN-sujet` → PR → commit de fusion, jamais de squash ; l'orchestrateur fusionne après validation — le défi Toyota compte les commits et leur répartition par heure — tous.
- D-007 — 2026-12-03 19h55 — Seuil de couverture local à 80 % (lignes, branches, fonctions) — aligné sur le Quality Gate par défaut de SonarCloud pour le nouveau code ; à confirmer au premier scan par le plan d'usine, qui corrigera le seuil si le gate réel diffère — tous.
- D-008 — 2026-12-03 19h55 — Noms de travail : application « Namib 121 », mascotte « Toktok » (ténébrion du Namib) — l'équipe peut les changer par une nouvelle décision — 03, 05.
- D-009 — 2026-12-03 20h54 — Quality Gate du projet : « Sonar way » (gate par défaut), nouveau code = « previous version ». Le seuil local de 80 % (D-007) est maintenu — nom du gate et période lus sur l'API SonarCloud ; les conditions exactes ne sont lisibles que par un membre de l'organisation — tous.
- D-010 — 2026-12-03 20h54 — `three` installé dès maintenant en dépendance de production, avant le plan de la carte 3D — Trivy ignore les dépendances de développement : sans dépendance de production son rapport n'a pas de champ `Results` et le job Toyota « Supply chain » échoue — 01, 03.
