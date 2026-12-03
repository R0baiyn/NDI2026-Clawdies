# Namib 121 — équipe Clawdies, Nuit de l'Info 2026

Le cockpit numérique de poche d'un explorateur seul dans le désert du Namib (sujet NDI 2018, rejoué pour la 20e édition).

```
npm ci           # installer
npm run dev      # lancer en local
npm run check    # types, lint, tests et couverture (à passer avant chaque commit)
npm run build    # construire le site dans dist/
npm run deploy   # construire puis déposer sur le serveur de l'IUT
SITE_URL=<adresse> npm run e2e   # tests de bout en bout contre le site en ligne
```

- Site en ligne : https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/ (essayer `curl.exe -sL https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/`) ; déploiement : [Docs/DEPLOIEMENT.md](Docs/DEPLOIEMENT.md)
- Règles communes aux humains et aux IA : [AGENTS.md](AGENTS.md)
- Vision, concept et défis : [PLAN.md](PLAN.md)
- Plans de session : [Plans/INDEX.md](Plans/INDEX.md)
