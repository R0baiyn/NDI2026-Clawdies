# Refonte de l'interface — plan de la fin de nuit (4 déc., 4h → 7h40)

Décidé par Stéban (D-035). Chaque lot est une **issue GitHub** (étiquette `refonte-ui`) : prends-en une, crée ta branche, livre une petite PR. Lis ce fichier, l'issue, et rien d'autre de `Plans/`.

## Pourquoi
Le sujet (NI2018) décrit un outil pour un explorateur **seul, épuisé, en plein soleil**, sur un appareil de poche. Le cockpit 3D (D-031 à D-033) impressionne mais ne sert pas ce survivant : texte minuscule, il faut viser des appareils, lourd sur téléphone. On repart du **mobile d'abord** : une colonne, de gros chiffres, de gros boutons, une action principale par écran.

## Direction visuelle (maquettes Figma de Stéban)
- [da-propositions.png](refonte-ui/da-propositions.png) : cinq pistes d'écrans (Cockpit, Bandes, Trois blocs, Sac, QG).
- [da-clair.png](refonte-ui/da-clair.png) : thème clair, téléphone et grand écran.
- [da-sombre.png](refonte-ui/da-sombre.png) : thème sombre.
Les éléments affichés sont des exemples : on reprend **le style**, pas forcément chaque donnée.

| Élément | Règle |
|---|---|
| Fond | sable crème (clair) ou encre presque noire (sombre) ; pas de dégradé, pas d'ombre |
| Cartes | rectangles à angles droits, bordure fine couleur encre, fond = fond de page |
| Carte héros | une seule par écran : fond encre, texte crème (inversé en sombre) ; le verdict y vit |
| Étiquettes | petites capitales espacées (`--tracking-label`), au-dessus de chaque valeur |
| Chiffres | très gros, très gras (82, 4 MIN, 142 L) ; l'unité en petit à côté |
| Accent | rouge-orangé, réservé à ce qui compte : danger, valeur à surveiller, SOS, action d'urgence |
| Boutons | pleine largeur, ≥ 48 px de haut, capitales ; principal plein, secondaire bordé ; SOS orange en bas ou en carré en haut à droite |
| Navigation | téléphone : barre d'onglets en bas, 4 entrées à icône + « Plus » ; grand écran : rail d'icônes à gauche et grille de cartes |
| Thèmes | `day` = clair, `night` = sombre, `fatigue` = sombre, moins d'éléments, plus gros (mécanisme existant de `src/ui/mode.ts`) |
| Polices | polices système, aucune police à télécharger (pages légères) |

Contraste AA obligatoire (4,5:1 pour le texte, 3:1 pour les gros chiffres et les bordures utiles) : l'accent pour du **texte** sur crème doit être assez sombre, la teinte vive sert aux aplats.

## Lots

Fichiers **disjoints** d'un lot à l'autre : deux personnes ne touchent jamais le même fichier. Un lot = une branche `prenom/UI-n-sujet` = une PR courte, fusionnée dès qu'elle est verte.

| Lot | Contenu | Fichiers | Pour |
|---|---|---|---|
| UI-1 | Jetons de la DA : palette clair / sombre / fatigue, polices, bordures ; petit kit commun (carte, carte héros, étiquette, gros chiffre, boutons) | `src/ui/styles/tokens.css`, nouveau `src/ui/styles/kit.css` (importé par `main.ts`) | Stéban |
| UI-2 | Retrait du cockpit 3D : une seule coque à toutes les tailles ; suppression de `cockpit3d/`, du décor et du poste à panneaux, avec leurs tests et CSS | `src/main.ts`, `src/ui/cockpit/`, `src/ui/cockpit3d/`, `cockpit.css`, `cockpit3d.css`, `scenery.css` | Stéban |
| UI-3 | Coque : en-tête (micro-ligne heure · mode · jour, gros titre), barre d'onglets du bas à icônes (Cockpit, Sac, QG, Carte, Plus), écran « Plus » qui liste les autres, rail à gauche sur grand écran, SOS en carré | `src/ui/shell.ts`, `shell.css`, nouveau `src/ui/screens/plus.ts`, `src/ui/sos.ts` | Stéban (après UI-2) |
| UI-4 | Écran Verdict = accueil « Cockpit » : carte héros (verdict, score /100, barre, sol/air/hygro, prochaine fenêtre, Je sors / Différer) ; carte **météo 24 h** (barres horaires de `mission.forecast`, heures de chaleur en accent, prochaines heures en cases) : le sujet exige la météo en temps réel et prévisionnelle | `src/ui/screens/verdict.ts`, `verdict.css` | Stéban |
| UI-5 | Écran Mission : grille de cartes (jauges du camp, eau, énergie, mule) façon DA | `src/ui/screens/mission.ts`, `mission.css` | le premier libre |
| UI-6 | Écran Tâche : une tâche, gros boutons Fait / Pas fait, état « tout est fait » | `src/ui/screens/tache.ts`, `tache.css` | Alexis |
| UI-7 | Écran Sac (porte de sortie) façon proposition D : progression en segments, durée et mode en boutons, liste cochée, ligne rouge encadrée en accent | `src/ui/screens/porte.ts`, `porte.css` | Alexis |
| UI-8 | Écran QG façon proposition E : « 4 MIN » sans signe de vie, OK / RALENTI / SILENCE, carte test de réflexes, bouton « Envoyer un signe de vie » ; sort son style de `tache.css` vers un nouveau `qg.css` | `src/ui/screens/qg.ts`, nouveau `qg.css` | Alexis (après UI-6) |
| UI-9 | Défis aux couleurs de la DA, en CSS seulement : table des risques, réflexes, mascotte, alerte plein écran, 404, à propos, œufs | `casino.css`, `reflexes.css`, `mascotte.css`, `alerte.css`, `introuvable.css`, `apropos.css`, `egg.css` | le premier libre |
| UI-10 | Carte **voxel 3D** et position réelle (environnement, position, itinéraire du sujet) : voir « Carte » plus bas | `src/ui/screens/carte.ts`, `carte.css`, `src/ui/map/`, nouveaux `src/domain/geo.ts` et `src/ui/geo.ts` | Stéban |
| UI-11 | Position envoyée au QG **avec accord** : sinon texte rouge « Le QG ne reçoit pas votre position actuelle » | `src/domain/actions.ts`, `src/domain/state.ts`, `src/ui/screens/carte.ts` (après UI-10) | Stéban |
| UI-12 | Charge des équipements dans le Sac : téléphone, Bluetooth étiqueté, saisie manuelle ; sous 20 %, ligne rouge | `src/domain/gate.ts`, nouveau `src/ui/power.ts`, `porte.ts`, `porte.css` (après UI-7) | Alexis |

Ordre conseillé : UI-1 d'abord (30 min, les autres lots n'utilisent que les variables `--color-*`, ils peuvent démarrer en parallèle). Ne pas toucher : `src/domain/`, `src/term/`, `server/` (le terminal curl ne change pas).

## Carte (UI-10, UI-11)
- **Voxel** : le relief de `src/ui/map/terrain.ts` en cubes (`InstancedMesh` de `three`, une seule géométrie), vu de trois quarts, avec le curseur de position et la trace ; léger sur téléphone (grille ≤ 64 × 64, rendu seulement quand ça bouge, `prefers-reduced-motion` = pas de rotation).
- **Mode « Ma position »** (par défaut) : `navigator.geolocation.watchPosition` ; latitude, longitude, précision et cap affichés ; curseur au centre d'un sol voxel neutre. Aucune tuile de carte en ligne : la position ne part chez aucun tiers.
- **Bouton « Simulation Namib »** : le premier relevé GPS devient le camp ; chaque mètre réellement parcouru déplace le curseur sur la carte du Namib, et la carte suit. Le calcul (mètres depuis deux coordonnées, passage dans le repère de la carte) est une fonction pure de `src/domain/geo.ts`, testée.
- Sans GPS (refus, appareil, `http`) : message clair, la trace simulée de la mission reste affichée.
- **QG (UI-11)** : bouton « Partager ma position avec le QG » qui dit que l'envoi est public ; avec accord, action `position` (latitude et longitude arrondies à 0,01°, bornées, liste blanche comme les autres actions, sans toucher au PHP) ; sans accord, texte rouge « Le QG ne reçoit pas votre position actuelle ».

## Charge des équipements (UI-12)
- **Téléphone** : `navigator.getBattery()` (Chrome, Edge) ; ailleurs, la ligne dit « non mesurable sur ce navigateur ».
- **Bluetooth** : bouton « Associer un équipement » (Web Bluetooth, service batterie standard) avec une étiquette (Radio, Lampe, Batterie, ou texte libre) ; bouton caché si le navigateur ne le permet pas.
- **Repli** : saisie manuelle du pourcentage.
- Les équipements et leurs étiquettes restent sur l'appareil (`localStorage`). Sous 20 %, l'équipement devient une ligne rouge du Sac : `gate.ts` reçoit les charges en paramètre (le domaine ne touche à aucune API du navigateur). Les adaptateurs navigateur restent très fins (AGENTS.md piège 3).

## Pour chaque lot
1. `git switch main && git pull`, puis `git switch -c prenom/UI-n-sujet`.
2. Petits commits réels, message `UI-n: phrase courte` (un composant, un état, un test) : 3 à 8 par lot.
3. Tests DOM voisins mis à jour (`happy-dom`, modèle `src/ui/shell.test.ts`) : un test supprimé doit l'être avec le code qu'il couvrait, jamais pour faire passer.
4. Regard sur le site à 375 px de large puis sur grand écran, en clair et en sombre (`npm run dev`).
5. Avant de pousser : skill `ci-local` (`.claude/skills/ci-local/SKILL.md`), sections 1 et 2 sans ligne ROUGE.
6. PR vers `main` qui cite l'issue (`Closes #n`), CI verte, fusion par **commit de fusion**, puis le run Toyota sur `main` doit finir vert avant la fusion suivante.

## Calendrier (heure de Paris)
- **4h → 7h** : chaque personne fusionne au moins une PR par heure ; des commits chaque heure, réguliers (barème heijunka, AGENTS.md piège 5).
- **7h15** : gel, seulement des corrections. **7h40** : dernière fusion sur `main`, puis plus rien, même après 8h.
- Un lot pas fini à 7h15 reste sur sa branche : on ne fusionne pas un écran à moitié refait.

## Hors périmètre (plus tard)
Bascule manuelle clair / sombre, nouvelles données (énergie solaire détaillée) si le domaine ne les a pas déjà, changements du terminal curl.
