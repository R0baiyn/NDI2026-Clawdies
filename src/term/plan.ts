/**
 * Sortie annoncée dans l'état partagé, vue par un écran terminal : le serveur
 * ne calcule rien, donc l'écran pré-rend une variante par plan de sortie
 * possible et la choisit d'après `outing.duration` et `outing.mode`.
 */
import { OUTING_LABELS, type OutingPlan } from '../domain/risk';
import { OUTING_DURATIONS, OUTING_MODES, type OutingMode } from '../domain/state';
import type { Segment, Variant } from './segments';

/** Chaque sortie qu'on peut annoncer : durée × mode. */
export const OUTING_PLANS: readonly OutingPlan[] = OUTING_DURATIONS.flatMap((duration) =>
  OUTING_MODES.map((mode) => ({ duration, mode })),
);

/** Plan montré tant qu'aucune sortie n'a été annoncée : le raid le plus court, à pied. */
export const DEFAULT_PLAN: OutingPlan = { duration: '2h', mode: 'pied' };

const MODE_LABELS: Readonly<Record<OutingMode, string>> = { pied: 'à pied', qrx16: 'avec QrX16' };

/** `2 heures à pied`, `4 jours avec QrX16`. */
export function planLabel(plan: OutingPlan): string {
  return `${OUTING_LABELS[plan.duration]} ${MODE_LABELS[plan.mode]}`;
}

/** Variante rendue par `render` pour la sortie annoncée, ou pour `DEFAULT_PLAN` (`announced` faux) sans annonce. */
export function byPlan(render: (plan: OutingPlan, announced: boolean) => Variant): Segment {
  return {
    match: 'outing.duration',
    cases: Object.fromEntries(
      OUTING_DURATIONS.map((duration) => [
        duration,
        [
          {
            match: 'outing.mode',
            cases: Object.fromEntries(OUTING_MODES.map((mode) => [mode, render({ duration, mode }, true)])),
            otherwise: render(DEFAULT_PLAN, false),
          },
        ],
      ]),
    ),
    otherwise: render(DEFAULT_PLAN, false),
  };
}

/** Commande qui termine la sortie en cours. */
export const RETURN_COMMAND = 'Retour au camp : curl -X POST ${B}sortie/retour/';

/** `outside` pour la sortie en cours si l'explorateur est dehors (`outing.active`), sinon `ready`. */
export function byOuting(outside: (plan: OutingPlan) => Variant, ready: (plan: OutingPlan, announced: boolean) => Variant): Segment {
  return { match: 'outing.active', cases: { true: [byPlan(outside)] }, otherwise: [byPlan(ready)] };
}

/** Commande qui annonce une sortie (et change la variante choisie), puis les valeurs permises. */
export const ANNOUNCE_HELP: readonly string[] = [
  `Annoncer une sortie : curl -d duree=4j -d mode=qrx16 \${B}sortie/depart/`,
  `  duree = ${OUTING_DURATIONS.join(', ')}   mode = ${OUTING_MODES.join(', ')}`,
];
