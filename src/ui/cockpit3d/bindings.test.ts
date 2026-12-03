import { describe, expect, it } from 'vitest';
import { initialState, type SharedState } from '../../domain/state';
import { type Binding, commandFor, readAll, readInstrument, send, sos } from './bindings';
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

const clock: Instrument<number> = {
  spec: { id: 'clock', label: 'Horloge', position: [0, 0, 0], parts: [] },
  controls: [],
  pose: (hours) => ({ hand: { rotation: [0, 0, hours] } }),
  describe: (hours) => `${hours} h`,
};

const CANCEL = { method: 'POST', path: '/sos/annuler', body: {} } as const;

const bindings: Binding<unknown>[] = [
  { instrument: lamp, value: (state: SharedState) => state.sos.active, commands: { press: sos, reset: send(CANCEL) } },
  { instrument: clock, value: (_state: SharedState, now: number) => now },
] as Binding<unknown>[];

const withSos = (active: boolean): SharedState => ({ ...initialState(), sos: { active, at: null } });

describe('lecture des instruments', () => {
  it.each([
    [false, 0, 'pas de SOS'],
    [true, 1, 'SOS envoyé'],
  ])('SOS actif %s : voyant %d, « %s »', (active, glow, description) => {
    expect(readInstrument(bindings[0], withSos(active), 0)).toEqual({ id: 'sos-lamp', pose: { bulb: { glow } }, description });
  });

  it('lit chaque instrument de la planche, dans l’ordre, avec l’heure donnée', () => {
    expect(readAll(bindings, withSos(false), 7).map(({ id, description }) => [id, description])).toEqual([
      ['sos-lamp', 'pas de SOS'],
      ['clock', '7 h'],
    ]);
  });
});

describe('commandes', () => {
  it.each([
    ['sos-lamp', 'press', { kind: 'sos' }],
    ['sos-lamp', 'reset', { kind: 'send', request: CANCEL }],
    ['sos-lamp', 'inconnue', null],
    ['clock', 'press', null],
    ['inconnu', 'press', null],
  ])('%s / %s → %j', (instrument, control, expected) => {
    expect(commandFor(bindings, instrument, control, withSos(false), 0)).toEqual(expected);
  });
});
