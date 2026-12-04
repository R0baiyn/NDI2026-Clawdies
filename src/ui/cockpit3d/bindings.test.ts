import { describe, expect, it } from 'vitest';
import { campGauges, GAUGE_TASK } from '../../domain/camp';
import { checkGate } from '../../domain/gate';
import { MISSION } from '../../domain/mission';
import type { OutingPlan } from '../../domain/risk';
import { initialState, OUTING_DURATIONS, OUTING_MODES, type SharedState } from '../../domain/state';
import { localHour } from '../../domain/tasks';
import { decideRaid } from '../../domain/verdict';
import { hqReport, SILENCE_AFTER_MS } from '../../domain/vigilance';
import { bearingTo, farthestPoint } from '../instruments/compass';
import { SOS_CANCEL_REQUEST, SOS_REQUEST } from '../sos';
import {
  ANNOUNCE_KEYS,
  bindCockpit,
  COMMANDS,
  commandFor,
  currentPlan,
  type Inputs,
  type Local,
  nextOf,
  readAll,
  readInstrument,
  settleLocal,
  VALUES,
} from './bindings';
import type { Instrument } from './contract';

const NOW = Date.UTC(2026, 11, 4, 8, 0);
const PLAN: OutingPlan = { duration: '2h', mode: 'pied' };
const READY: Local = { plan: PLAN, sosArmed: false, draft: null, skipped: [], error: null, offline: null };
const ARMED: Local = { ...READY, sosArmed: true };

const inputs = (state: SharedState = initialState(), local: Local = READY, now = NOW): Inputs => ({
  state,
  now,
  mission: MISSION,
  local,
});
const sent = (): SharedState => ({ ...initialState(), sos: { active: true, at: NOW } });
const away = (): SharedState => ({ ...initialState(), outing: { active: true, duration: '4j', mode: 'qrx16', startedAt: NOW } });

/** Doublure d'instrument : montre sa valeur en mots. */
const instrument = (id: string, controls: Instrument<unknown>['controls'] = []): Instrument<unknown> => ({
  spec: { id, label: id, position: [0, 0, 0], parts: [] },
  controls,
  pose: (value) => ({ face: { color: String(value) } }),
  describe: (value) => JSON.stringify(value),
});

describe('valeurs des instruments, tirées du domaine', () => {
  it.each(['energy', 'water', 'shelter'] as const)('%s : la jauge du camp', (id) => {
    const state: SharedState = { ...initialState(), tasksDone: { ...initialState().tasksDone, [GAUGE_TASK[id]]: true } };
    expect(VALUES[id](inputs(state))).toBe(campGauges(state)[id]);
  });

  it('risque et décision : le verdict du raid envisagé, à l’heure du Namib', () => {
    const verdict = decideRaid(MISSION, { duration: '4j', mode: 'qrx16' }, localHour(NOW));
    const local: Local = { ...READY, plan: { duration: '4j', mode: 'qrx16' } };
    expect(VALUES.risk(inputs(initialState(), local))).toBe(verdict.risk);
    expect(VALUES.decision(inputs(initialState(), local))).toBe(verdict.decision);
  });

  it('pendant une sortie, durée, mode, risque et porte suivent la sortie en cours', () => {
    expect(VALUES.duration(inputs(away()))).toBe('4j');
    expect(VALUES.mode(inputs(away()))).toBe('qrx16');
    expect(VALUES.risk(inputs(away()))).toBe(decideRaid(MISSION, { duration: '4j', mode: 'qrx16' }, localHour(NOW)).risk);
  });

  it.each([
    [null, null],
    [NOW - 59_000, 0],
    [NOW - 45 * 60_000 - 1, 45],
    [NOW - SILENCE_AFTER_MS, 120],
  ])('silence : dernier signe %s → %s min entières', (last, minutes) => {
    expect(VALUES.silence(inputs({ ...initialState(), lastSignOfLife: last }))).toBe(minutes);
  });

  it.each([NOW, NOW - SILENCE_AFTER_MS])('statut du QG : celui de hqReport (dernier signe %i)', (last) => {
    const state: SharedState = { ...initialState(), lastSignOfLife: last };
    expect(VALUES.hq(inputs(state))).toBe(hqReport(state, NOW).status);
  });

  it('dernier raid : cap et distance du point le plus loin de la trace', () => {
    const far = farthestPoint(MISSION.camp.position, MISSION.gpsTrace);
    expect(VALUES.lastRaid(inputs())).toEqual(far ? bearingTo(MISSION.camp.position, far) : null);
    expect(VALUES.lastRaid({ ...inputs(), mission: { ...MISSION, gpsTrace: [] } })).toBeNull();
  });

  it.each(OUTING_DURATIONS.flatMap((duration) => OUTING_MODES.map((mode) => ({ duration, mode }))))(
    'porte pour %j : ouverte si le paquetage passe, fermée sinon',
    (plan) => {
      expect(VALUES.gate(inputs(initialState(), { ...READY, plan }))).toBe(checkGate(MISSION, plan).blocked ? 'off' : 'on');
    },
  );

  it.each([
    [initialState(), READY, 'ready'],
    [initialState(), ARMED, 'armed'],
    [sent(), READY, 'sent'],
    [sent(), ARMED, 'sent'],
  ] as const)('SOS → %#', (state, local, stage) => {
    expect(VALUES.sos(inputs(state, local))).toBe(stage);
  });
});

describe('commandes de la planche', () => {
  it('le bouton « Poste classique » ne montre rien et bascule vers le poste à panneaux', () => {
    expect(VALUES.view()).toBeNull();
    expect(COMMANDS.view.classic(inputs())).toEqual({ view: 'classic' });
  });

  const press = (id: string, control: string, given: Inputs) => COMMANDS[id][control](given);

  it.each([
    ['2h', '2h'],
    ['demi-journee', 'demi-journee'],
    ['4j', '4j'],
  ])('durée : %s choisit %s', (control, duration) => {
    expect(press('duration', control, inputs(initialState(), { ...READY, plan: { ...PLAN, duration: '4j' } }))).toEqual({
      local: { ...READY, plan: { ...PLAN, duration } },
    });
  });

  it('durée : « next » passe au cran suivant, en boucle', () => {
    expect(press('duration', 'next', inputs())?.local?.plan.duration).toBe('demi-journee');
  });

  it.each([
    ['pied', 'pied'],
    ['qrx16', 'qrx16'],
    ['toggle', 'qrx16'],
  ])('mode : %s → %s', (control, mode) => {
    expect(press('mode', control, inputs())?.local?.plan).toEqual({ ...PLAN, mode });
  });

  it('SOS : le capot se lève puis se rabat, sans rien envoyer', () => {
    expect(press('sos', 'cover', inputs())).toEqual({ local: ARMED });
    expect(press('sos', 'cover', inputs(initialState(), ARMED))).toEqual({ local: READY });
  });

  it('SOS : appuyer capot levé envoie l’action du bouton SOS et rabat le capot ; capot baissé, rien', () => {
    expect(press('sos', 'press', inputs(initialState(), ARMED))).toEqual({ local: READY, send: SOS_REQUEST });
    expect(press('sos', 'press', inputs())).toBeNull();
  });

  it('SOS envoyé : seule l’annulation agit, par l’action d’annulation du bouton SOS', () => {
    expect(press('sos', 'cancel', inputs(sent()))).toEqual({ local: READY, send: SOS_CANCEL_REQUEST });
    expect(press('sos', 'cancel', inputs())).toBeNull();
    expect(press('sos', 'cover', inputs(sent()))).toBeNull();
    expect(press('sos', 'press', inputs(sent(), ARMED))).toBeNull();
  });
});

describe('planche reliée', () => {
  const bindings = bindCockpit([
    instrument('sos', [{ id: 'cover', label: 'Capot', kind: 'toggle' }]),
    instrument('hq'),
    instrument('inconnu'),
  ]);

  it('relie chaque instrument connu à sa valeur et à ses commandes, ignore les autres', () => {
    expect(bindings.map(({ instrument: { spec } }) => spec.id)).toEqual(['sos', 'hq']);
    expect(readAll(bindings, inputs()).map(({ description }) => description)).toEqual(['"ready"', '"RALENTI"']);
    expect(readInstrument(bindings[0], inputs(sent()))).toEqual({ id: 'sos', pose: { face: { color: 'sent' } }, description: '"sent"' });
  });

  it.each([
    ['sos', 'cover', { local: ARMED }],
    ['sos', 'inconnue', null],
    ['hq', 'press', null],
    ['inconnu', 'press', null],
  ])('%s / %s → %j', (id, control, expected) => {
    expect(commandFor(bindings, id, control, inputs())).toEqual(expected);
  });
});

describe('outils', () => {
  it('le raid qui compte : la sortie en cours, sinon le raid envisagé', () => {
    expect(currentPlan(initialState(), PLAN)).toBe(PLAN);
    expect(currentPlan(away(), PLAN)).toEqual({ duration: '4j', mode: 'qrx16' });
  });

  it.each([
    ['2h', 'demi-journee'],
    ['4j', '2h'],
  ] as const)('après %s vient %s', (current, next) => {
    expect(nextOf(OUTING_DURATIONS, current)).toBe(next);
  });
});

describe('régressions de la relecture', () => {
  it('constat 4 : annuler rabat le capot, et un SOS parti par un autre chemin le rabat aussi', () => {
    expect(COMMANDS.sos.cancel(inputs(sent(), ARMED))).toEqual({ local: READY, send: SOS_CANCEL_REQUEST });
    expect(settleLocal(sent(), ARMED)).toEqual(READY);
    expect(settleLocal(initialState(), ARMED)).toBe(ARMED);
    expect(settleLocal(sent(), READY)).toBe(READY);
  });

  it('constat 6 : les jauges partent des jauges de la mission, comme l’écran des tâches', () => {
    const mission = { ...MISSION, gauges: { energy: 11, water: 22, shelter: 33 } };
    const given = { ...inputs(), mission };
    const expected = campGauges(initialState(), mission.gauges);
    expect([VALUES.energy(given), VALUES.water(given), VALUES.shelter(given)]).toEqual([expected.energy, expected.water, expected.shelter]);
    expect(VALUES.energy(given)).not.toBe(VALUES.energy(inputs()));
  });

  it('constat 3 : la clé d’annonce du silence ne bouge qu’au changement de palier du QG', () => {
    const state: SharedState = { ...initialState(), lastSignOfLife: NOW };
    const key = (minutes: number) => ANNOUNCE_KEYS.silence(inputs(state, READY, NOW + minutes * 60_000));
    expect(key(1)).toBe(key(5));
    expect(key(1)).not.toBe(key(SILENCE_AFTER_MS / 60_000));
  });
});
