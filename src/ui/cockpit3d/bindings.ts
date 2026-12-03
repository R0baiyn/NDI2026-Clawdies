/**
 * Ce qui relie la planche à l'état partagé (D-031), sans DOM ni three : la valeur montrée par
 * chaque instrument, et ce que déclenche chaque commande pressée. Les valeurs et les actions
 * viennent des fonctions du domaine ; rien ici ne recopie une règle métier.
 */
import type { ActionRequest } from '../../domain/actions';
import type { SharedState } from '../../domain/state';
import type { Instrument, InstrumentPose } from './contract';

/** Ce que déclenche une commande : une action du store, ou le bouton SOS (même voie, même confirmation). */
export type Command = { readonly kind: 'send'; readonly request: ActionRequest } | { readonly kind: 'sos' };

/** Lit l'état partagé à l'heure `now` ; `null` : la commande ne fait rien en ce moment. */
export type CommandOf = (state: SharedState, now: number) => Command | null;

export interface Binding<V> {
  readonly instrument: Instrument<V>;
  /** La valeur montrée, tirée de l'état partagé et de l'heure. */
  readonly value: (state: SharedState, now: number) => V;
  /** Par identifiant de commande (`Control.id`). */
  readonly commands?: Readonly<Record<string, CommandOf>>;
}

/** Ce qu'un instrument montre en ce moment : la pose de ses pièces et la même chose en mots. */
export interface Reading {
  readonly id: string;
  readonly pose: InstrumentPose;
  readonly description: string;
}

export function readInstrument<V>({ instrument, value }: Binding<V>, state: SharedState, now: number): Reading {
  const shown = value(state, now);
  return { id: instrument.spec.id, pose: instrument.pose(shown), description: instrument.describe(shown) };
}

export const readAll = (bindings: readonly Binding<unknown>[], state: SharedState, now: number): Reading[] =>
  bindings.map((binding) => readInstrument(binding, state, now));

/** La commande `control` de l'instrument `instrument`, ou `null` si la planche ne la connaît pas. */
export function commandFor(
  bindings: readonly Binding<unknown>[],
  instrument: string,
  control: string,
  state: SharedState,
  now: number,
): Command | null {
  const binding = bindings.find((candidate) => candidate.instrument.spec.id === instrument);
  return binding?.commands?.[control]?.(state, now) ?? null;
}

/** Une action du store, toujours la même. */
export const send =
  (request: ActionRequest): CommandOf =>
  () => ({ kind: 'send', request });

/** Le bouton SOS : appuyer, puis confirmer, comme le bouton de la coque. */
export const sos: CommandOf = () => ({ kind: 'sos' });
