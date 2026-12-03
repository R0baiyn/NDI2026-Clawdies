/**
 * Ce qui relie la planche à l'état partagé (D-031), sans DOM ni three : la valeur montrée par
 * chaque instrument, et ce que déclenche chaque commande pressée. Les valeurs et les actions
 * viennent des fonctions du domaine ; rien ici ne recopie une règle métier.
 */
import type { ActionRequest } from '../../domain/actions';
import type { OutingPlan } from '../../domain/risk';
import type { SharedState } from '../../domain/state';
import type { Instrument, InstrumentPose } from './contract';

/** Ce que lit la planche : l'état partagé, l'heure, et le raid envisagé (formulaire du verdict ou sélecteurs). */
export interface Inputs {
  readonly state: SharedState;
  readonly now: number;
  readonly plan: OutingPlan;
}

/**
 * Ce que déclenche une commande : une action du store, le bouton SOS (même voie, même
 * confirmation), ou un autre raid envisagé.
 */
export type Command =
  | { readonly kind: 'send'; readonly request: ActionRequest }
  | { readonly kind: 'sos' }
  | { readonly kind: 'plan'; readonly plan: OutingPlan };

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

/** Le raid qui compte : celui en cours s'il y en a un, sinon celui qu'on envisage. */
export function currentPlan({ outing }: SharedState, chosen: OutingPlan): OutingPlan {
  return outing.active && outing.duration && outing.mode ? { duration: outing.duration, mode: outing.mode } : chosen;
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

/** Une action du store, toujours la même. */
export const send =
  (request: ActionRequest): CommandOf =>
  () => ({ kind: 'send', request });

/** Le bouton SOS : appuyer, puis confirmer, comme le bouton de la coque. */
export const sos: CommandOf = () => ({ kind: 'sos' });

/** La valeur qui suit `current` dans `values`, en boucle (sélecteur rotatif). */
export function nextOf<T>(values: readonly T[], current: T): T {
  return values[(values.indexOf(current) + 1) % values.length];
}
