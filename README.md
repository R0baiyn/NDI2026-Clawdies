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

- Site en ligne : https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/ ; déploiement : [Docs/DEPLOIEMENT.md](Docs/DEPLOIEMENT.md)
- Mêmes données en texte, 80 colonnes, sans compte (sous Windows, `curl.exe`) :

```
curl -sL https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/          # accueil : écrans et actions
curl https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/verdict/      # partir ou rester ?
curl https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/porte/        # le paquetage
curl https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/taches/       # la prochaine tâche
curl https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/statut/       # ce que voit le QG
curl -X POST https://webinfo.iutmontp.univ-montp2.fr/~paped/NuitInfo/taches/panneaux/fait/   # change l'état partagé
```

- Tests : `npm test` (tout), `npx vitest run src/ui/a11y.test.ts` (accessibilité des écrans et contrastes) ; `REQUIRE_PHP=1 npx vitest run src/term server` ajoute les tests du serveur PHP (exige `php`).
- Règles communes aux humains et aux IA : [AGENTS.md](AGENTS.md)
- Vision, concept et défis : [PLAN.md](PLAN.md)
- Plans de session : [Plans/INDEX.md](Plans/INDEX.md)
