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

## Défi CESI — Mascotte

**Concept.** Toktok est un ténébrion du Namib, le scarabée qui boit le brouillard et tambourine sur le sable. Il vit en bas à gauche du cockpit et tapote pour prévenir l'explorateur. Il ne parle que de l'état réel de la mission (paquetage, tâches, vigilance), et se tait pendant une alerte.

Site : https://45-140-200-50.sslip.io/

**Avant de tester en quelques minutes** : cliquez sur Toktok et cochez **Mode Clippy (très insistant)**. Au niveau par défaut (« modérée »), Toktok attend 3 minutes entre deux messages et 10 minutes d'inactivité : c'est voulu pour un explorateur épuisé, mais trop lent pour une démonstration. En mode Clippy : 20 secondes entre deux messages, inactivité signalée après 1 minute.

**Situations déclenchantes et comment les reproduire**

| Situation | Comment la déclencher | Ce que fait Toktok |
|---|---|---|
| Arrivée sur la porte de sortie | Onglet **Sac** | Annonce les lignes rouges du paquetage (« Foulard absent : risque de coup de chaleur +5 points ») ; le bouton **Pourquoi ?** explique le risque. |
| Erreur / blocage : départ refusé | Onglet **Sac**, laisser le foulard manquant, cliquer **Je sors** (désactivé) | Rappelle la ligne rouge qui bloque le départ, avec son explication ; ce message passe même en mode réduit. |
| Tâche réussie | **Plus → Tâche**, valider la tâche | « … : fait. Ensuite : … » avec un bouton qui mène à la tâche suivante. |
| Inactivité | Ne rien toucher (1 min en mode Clippy, contrôle toutes les 30 s) | Propose un test de vigilance (réflexes ou cartes) avec un bouton pour le lancer. |

**Régler ou couper l'intrusion.** Cliquez sur Toktok : **Présente / Réduite / Muette**, curseur **Discrète ↔ bavarde**, case **Mode Clippy** (bonus, volontairement insistant, pour comparer). Les choix sont mémorisés dans le navigateur (`localStorage`) : rechargez la page, ils restent. Pour rappeler Toktok, cliquez de nouveau sur lui et choisissez **Présente**.

**Accessibilité.** Tout se fait au clavier (Tab, Entrée, Échap ferme la bulle), chaque message est aussi annoncé aux lecteurs d'écran (`aria-live`), rien ne dépend du son, et le tapotement est coupé sous `prefers-reduced-motion`.
