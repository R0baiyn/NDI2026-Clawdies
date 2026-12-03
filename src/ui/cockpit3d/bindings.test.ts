import { describe, expect, it } from 'vitest';
import type { OutingPlan } from '../../domain/risk';
import { initialState, OUTING_DURATIONS, type SharedState } from '../../domain/state';
import { type Binding, commandFor, currentPlan, type Inputs, nextOf, readAll, readInstrument, send, sos } from './bindings';
import type { Instrument } from './contract';

/** Doublure d'instrument : un voyant allumé quand le SOS est actif. */
const lamp: Instrument<boolean> = {
  spec: { id: 'sos-lamp', label: 'SOS', position: [0, 0, 0], parts: [] },
  controls: [
    { id: 'press', label: 'Envoyer un SOS', kind: 'button' },
    { id: 'reset', label: 'Annuler le SOS', kind: 'button' },
  ],
  pose: (on) => ({ bulb: { glow: on ? 1 : 0 } }),
  describe: (on) => (on ? 'SOS envoyé' : 'pas de SOS'),
};

const clock: Instrument<string> = {
  spec: { id: 'clock', label: 'Horloge', position: [0, 0, 0], parts: [] },
  controls: [{ id: 'duration', label: 'Durée', kind: 'selector' }],
  pose: () => ({}),
  describe: (text) => text,
};

const CANCEL = { method: 'POST', path: '/sos/annuler', body: {} } as const;
const PLAN: OutingPlan = { duration: '2h', mode: 'pied' };

const bindings = [
  { instrument: lamp, value: ({ state }: Inputs) => state.sos.active, commands: { press: sos, reset: send(CANCEL) } },
  {
    instrument: clock,
    value: ({ now, plan }: Inputs) => `${now} h, ${plan.duration}`,
    commands: { duration: ({ plan }: Inputs) => ({ kind: 'plan', plan: { ...plan, duration: nextOf(OUTING_DURATIONS, plan.duration) } }) },
  },
] as Binding<unknown>[];

const withSos = (active: boolean): SharedState => ({ ...initialState(), sos: { active, at: null } });
const inputs = (state: SharedState, now = 0): Inputs => ({ state, now, plan: PLAN });

describe('lecture des instruments', () => {
  it.each([
    [false, 0, 'pas de SOS'],
    [true, 1, 'SOS envoyé'],
  ])('SOS actif %s : voyant %d, « %s »', (active, glow, description) => {
    expect(readInstrument(bindings[0], inputs(withSos(active)))).toEqual({ id: 'sos-lamp', pose: { bulb: { glow } }, description });
  });

  it('lit chaque instrument de la planche, dans l’ordre, avec l’heure et le raid donnés', () => {
    expect(readAll(bindings, inputs(withSos(false), 7)).map(({ id, description }) => [id, description])).toEqual([
      ['sos-lamp', 'pas de SOS'],
      ['clock', '7 h, 2h'],
    ]);
  });
});

describe('commandes', () => {
  it.each([
    ['sos-lamp', 'press', { kind: 'sos' }],
    ['sos-lamp', 'reset', { kind: 'send', request: CANCEL }],
    ['clock', 'duration', { kind: 'plan', plan: { duration: 'demi-journee', mode: 'pied' } }],
    ['sos-lamp', 'inconnue', null],
    ['clock', 'press', null],
    ['inconnu', 'press', null],
  ])('%s / %s → %j', (instrument, control, expected) => {
    expect(commandFor(bindings, instrument, control, inputs(withSos(false)))).toEqual(expected);
  });
});

describe('raid qui compte', () => {
  it('sans sortie en cours, le raid envisagé', () => {
    expect(currentPlan(initialState(), PLAN)).toBe(PLAN);
  });

  it('pendant une sortie, la sortie en cours', () => {
    const state: SharedState = { ...initialState(), outing: { active: true, duration: '4j', mode: 'qrx16', startedAt: 1 } };
    expect(currentPlan(state, PLAN)).toEqual({ duration: '4j', mode: 'qrx16' });
  });
});

describe('sélecteur rotatif', () => {
  it.each([
    ['2h', 'demi-journee'],
    ['demi-journee', '4j'],
    ['4j', '2h'],
  ] as const)('après %s vient %s', (current, next) => {
    expect(nextOf(OUTING_DURATIONS, current)).toBe(next);
  });
});
