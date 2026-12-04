/**
 * Ce qui relie la planche à l'état partagé (D-031), sans DOM ni three : la valeur montrée par
 * chaque instrument, et ce que déclenche chaque commande pressée. Les valeurs et les actions
 * viennent des fonctions du domaine ; rien ici ne recopie une règle métier.
 */
import type { ActionRequest } from '../../domain/actions';
import { campGauges, type GaugeId } from '../../domain/camp';
import { checkGate } from '../../domain/gate';
import type { Mission } from '../../domain/mission';
import type { OutingPlan } from '../../domain/risk';
import { OUTING_DURATIONS, OUTING_MODES, type OutingDuration, type OutingMode, type SharedState } from '../../domain/state';
import { localHour } from '../../domain/tasks';
import { decideRaid, type RaidDecision } from '../../domain/verdict';
import { hqReport, type HqStatus } from '../../domain/vigilance';
import { type Bearing, bearingTo, farthestPoint } from '../instruments/compass';
import type { LampState } from '../instruments/lamp';
import { SOS_CANCEL_REQUEST, SOS_REQUEST } from '../sos';
import type { Instrument, InstrumentPose } from './contract';
import type { SosState } from './instruments/switches';
import type { CockpitValues } from './panel';

/**
 * Ce que le cockpit garde pour lui : le raid envisagé, le capot du SOS levé, la valeur en cours
 * de saisie, les tâches passées par « Pas fait », la dernière action refusée (et l'écran qui la montre),
 * la liaison perdue.
 */
export interface Local {
  readonly plan: OutingPlan;
  readonly sosArmed: boolean;
  readonly draft: { readonly taskId: string; readonly value: number } | null;
  /** Tâches passées : l'écran propose la suivante ; quand toutes le sont, il repart de la première. */
  readonly skipped: readonly string[];
  readonly error: { readonly display: string; readonly message: string } | null;
  readonly offline: string | null;
}

/** Le capot retombe dès qu'un SOS est parti, par quelque chemin que ce soit : le suivant redemande les deux temps. */
export const settleLocal = (state: SharedState, local: Local): Local =>
  state.sos.active && local.sosArmed ? { ...local, sosArmed: false } : local;

/** Ce que lit la planche. */
export interface Inputs {
  readonly state: SharedState;
  /** Heure courante, en millisecondes Unix. */
  readonly now: number;
  readonly mission: Mission;
  readonly local: Local;
}

/** Ce que déclenche une commande : un nouvel état local, une action du store, le poste classique. */
export interface Command {
  readonly local?: Local;
  readonly send?: ActionRequest;
  readonly view?: 'classic';
}

/** `null` : la commande ne fait rien en ce moment. */
export type CommandOf = (inputs: Inputs) => Command | null;

export interface Binding<V> {
  readonly instrument: Instrument<V>;
  /** La valeur montrée. */
  readonly value: (inputs: Inputs) => V;
  /** Par identifiant de commande (`Control.id`). */
  readonly commands?: Readonly<Record<string, CommandOf>>;
}

/** Ce qu'un instrument montre en ce moment : la pose de ses pièces et la même chose en mots. */
export interface Reading {
  readonly id: string;
  readonly pose: InstrumentPose;
  readonly description: string;
}

export function readInstrument<V>({ instrument, value }: Binding<V>, inputs: Inputs): Reading {
  const shown = value(inputs);
  return { id: instrument.spec.id, pose: instrument.pose(shown), description: instrument.describe(shown) };
}

export const readAll = (bindings: readonly Binding<unknown>[], inputs: Inputs): Reading[] =>
  bindings.map((binding) => readInstrument(binding, inputs));

/** La commande `control` de l'instrument `instrument`, ou `null` si la planche ne la connaît pas. */
export function commandFor(bindings: readonly Binding<unknown>[], instrument: string, control: string, inputs: Inputs): Command | null {
  const binding = bindings.find((candidate) => candidate.instrument.spec.id === instrument);
  return binding?.commands?.[control]?.(inputs) ?? null;
}

/** La valeur qui suit `current` dans `values`, en boucle (sélecteur rotatif). */
export function nextOf<T>(values: readonly T[], current: T): T {
  return values[(values.indexOf(current) + 1) % values.length];
}

/** Le raid qui compte : celui en cours s'il y en a un, sinon celui qu'on envisage. */
export function currentPlan({ outing }: SharedState, chosen: OutingPlan): OutingPlan {
  return outing.active && outing.duration && outing.mode ? { duration: outing.duration, mode: outing.mode } : chosen;
}

export const planOf = ({ state, local }: Inputs): OutingPlan => currentPlan(state, local.plan);
export const verdictOf = (inputs: Inputs) => decideRaid(inputs.mission, planOf(inputs), localHour(inputs.now));
const gauge = (id: GaugeId) => ({ state, mission }: Inputs) => campGauges(state, mission.gauges)[id];

/** Valeur de chaque instrument de la planche de S027, par identifiant. */
export const VALUES = {
  energy: gauge('energy'),
  water: gauge('water'),
  shelter: gauge('shelter'),
  risk: (inputs: Inputs): number | null => verdictOf(inputs).risk,
  decision: (inputs: Inputs): RaidDecision => verdictOf(inputs).decision,
  silence: ({ state, now }: Inputs): number | null => {
    const { silentForMs } = hqReport(state, now);
    return silentForMs === null ? null : Math.floor(silentForMs / 60_000);
  },
  lastRaid: ({ mission }: Inputs): Bearing | null => {
    const far = farthestPoint(mission.camp.position, mission.gpsTrace);
    return far ? bearingTo(mission.camp.position, far) : null;
  },
  hq: ({ state, now }: Inputs): HqStatus => hqReport(state, now).status,
  gate: (inputs: Inputs): LampState => (checkGate(inputs.mission, planOf(inputs)).blocked ? 'off' : 'on'),
  duration: (inputs: Inputs): OutingDuration => planOf(inputs).duration,
  mode: (inputs: Inputs): OutingMode => planOf(inputs).mode,
  sos: ({ state, local }: Inputs): SosState => {
    if (state.sos.active) return 'sent';
    return local.sosArmed ? 'armed' : 'ready';
  },
  /** Le bouton « Poste classique » ne montre rien. */
  view: (): null => null,
} satisfies { readonly [K in keyof CockpitValues]: (inputs: Inputs) => CockpitValues[K] };

/**
 * Ce qui, sur un instrument, mérite d'être dit à voix haute quand il change ; par défaut, sa phrase.
 * Le silence compte les minutes : seul le passage d'un palier du QG (OK, RALENTI, SILENCE) est dit.
 */
export const ANNOUNCE_KEYS: Readonly<Record<string, (inputs: Inputs) => string>> = {
  silence: ({ state, now }) => hqReport(state, now).status,
};

const choosePlan =
  (change: (plan: OutingPlan) => Partial<OutingPlan>): CommandOf =>
  ({ local }) => ({ local: { ...local, plan: { ...local.plan, ...change(local.plan) } } });

/** Les commandes de la planche de S027, par instrument puis par commande. */
export const COMMANDS: Readonly<Record<string, Readonly<Record<string, CommandOf>>>> = {
  duration: {
    ...Object.fromEntries(OUTING_DURATIONS.map((duration) => [duration, choosePlan(() => ({ duration }))])),
    next: choosePlan(({ duration }) => ({ duration: nextOf(OUTING_DURATIONS, duration) })),
  },
  mode: {
    ...Object.fromEntries(OUTING_MODES.map((mode) => [mode, choosePlan(() => ({ mode }))])),
    toggle: choosePlan(({ mode }) => ({ mode: nextOf(OUTING_MODES, mode) })),
  },
  sos: {
    // Le capot : lever puis appuyer, comme « SOS » puis « Confirmer le SOS » sur la coque.
    cover: ({ state, local }) => (state.sos.active ? null : { local: { ...local, sosArmed: !local.sosArmed } }),
    press: ({ state, local }) =>
      local.sosArmed && !state.sos.active ? { local: { ...local, sosArmed: false }, send: SOS_REQUEST } : null,
    cancel: ({ state, local }) => (state.sos.active ? { local: { ...local, sosArmed: false }, send: SOS_CANCEL_REQUEST } : null),
  },
  view: { classic: () => ({ view: 'classic' }) },
};

/** Relie chaque instrument de la planche à sa valeur et à ses commandes. */
export function bindCockpit(instruments: readonly Instrument<unknown>[]): Binding<unknown>[] {
  const values: Partial<Record<string, (inputs: Inputs) => unknown>> = VALUES;
  return instruments.flatMap((instrument) => {
    const value = values[instrument.spec.id];
    return value ? [{ instrument, value, commands: COMMANDS[instrument.spec.id] }] : [];
  });
}
