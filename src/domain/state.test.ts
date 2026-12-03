import { describe, expect, it } from 'vitest';
import { ALERT_IDS, TASK_IDS, VALUE_TASK_IDS } from './mission';
import { initialState, isSharedState } from './state';

describe('initialState', () => {
  it('survit à un aller-retour JSON sans rien perdre', () => {
    expect(JSON.parse(JSON.stringify(initialState()))).toEqual(initialState());
  });

  it('a une entrée par tâche, par tâche à valeur et par alerte', () => {
    const state = initialState();

    expect(Object.keys(state.tasksDone)).toEqual(TASK_IDS);
    expect(Object.keys(state.taskValues)).toEqual(VALUE_TASK_IDS);
    expect(Object.keys(state.alertsAcknowledged)).toEqual(ALERT_IDS);
  });

  it('renvoie un nouvel objet à chaque appel', () => {
    const first = initialState();
    first.tasksDone.panneaux = true;

    expect(initialState().tasksDone.panneaux).toBe(false);
  });
});

describe('isSharedState', () => {
  it('reconnaît l’état initial', () => {
    expect(isSharedState(initialState())).toBe(true);
  });

  it('reconnaît un état rempli', () => {
    const state = initialState();
    state.taskValues.citerne = 120;
    state.outing = { active: true, duration: '4j', mode: 'qrx16', startedAt: 1_000 };
    state.sos = { active: true, at: 2_000 };
    state.vigilance.cards = 80;
    state.lastSignOfLife = 2_000;

    expect(isSharedState(state)).toBe(true);
  });

  const variants: [string, (state: Record<string, unknown>) => unknown][] = [
    ['null', () => null],
    ['un tableau', () => []],
    ['une chaîne', () => 'état'],
    ['une clé en plus', (state) => ({ ...state, admin: true })],
    ['une clé en moins', (state) => Object.fromEntries(Object.entries(state).filter(([key]) => key !== 'hqMessage'))],
    ['une tâche inconnue', (state) => ({ ...state, tasksDone: { ...(state.tasksDone as object), pirate: true } })],
    ['une tâche faite qui n’est pas un booléen', (state) => ({ ...state, tasksDone: { ...(state.tasksDone as object), panneaux: 'oui' } })],
    ['une valeur non finie', (state) => ({ ...state, taskValues: { ...(state.taskValues as object), citerne: Number.NaN } })],
    ['une durée de sortie hors liste', (state) => ({ ...state, outing: { ...(state.outing as object), duration: '3j' } })],
    ['un message du QG qui n’est pas un texte', (state) => ({ ...state, hqMessage: 42 })],
    ['un SOS sans heure', (state) => ({ ...state, sos: { active: true } })],
    ['un score textuel', (state) => ({ ...state, vigilance: { reflexes: '90', cards: null } })],
    ['un signe de vie textuel', (state) => ({ ...state, lastSignOfLife: 'hier' })],
  ];

  it.each(variants)('refuse %s', (_label, mutate) => {
    const state = initialState() as unknown as Record<string, unknown>;

    expect(isSharedState(mutate(state))).toBe(false);
  });
});
