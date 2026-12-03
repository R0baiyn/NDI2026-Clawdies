import { describe, expect, it } from 'vitest';
import { TASK_IDS } from './mission';
import { initialState, type SharedState } from './state';
import { NAMIB_UTC_OFFSET_HOURS } from './tasks';
import {
  OVERDUE_SLOW_COUNT,
  SCORE_SLOW_THRESHOLD,
  SILENCE_AFTER_MS,
  SLOW_AFTER_MS,
  SOS_NO_REACTION_MS,
  hqReport,
  needsReturnProposal,
} from './vigilance';

const MINUTE_MS = 60_000;
/** 4 décembre 2026, 7 h au Namib : aucune tâche n'est encore en retard. */
const MORNING = Date.UTC(2026, 11, 4, 7 - NAMIB_UTC_OFFSET_HOURS);

function alive(at = MORNING): SharedState {
  const state = initialState();
  state.lastSignOfLife = at;
  return state;
}

describe('hqReport', () => {
  it('passe de OK à RALENTI puis à SILENCE avec le temps sans signe de vie', () => {
    const state = alive();
    // Tâches faites : seul le délai compte, pas le retard qui s'accumule dans la journée.
    for (const id of TASK_IDS) state.tasksDone[id] = true;
    const statusAfter = (ms: number) => hqReport(state, MORNING + ms).status;
    expect(statusAfter(0)).toBe('OK');
    expect(statusAfter(SLOW_AFTER_MS - 1)).toBe('OK');
    expect(statusAfter(SLOW_AFTER_MS)).toBe('RALENTI');
    expect(statusAfter(SILENCE_AFTER_MS - 1)).toBe('RALENTI');
    expect(statusAfter(SILENCE_AFTER_MS)).toBe('SILENCE');
  });

  it('donne la durée du silence et sa raison', () => {
    expect(hqReport(alive(), MORNING + SILENCE_AFTER_MS)).toEqual({
      status: 'SILENCE',
      reasons: ['Aucun signe de vie depuis 120 min.'],
      silentForMs: SILENCE_AFTER_MS,
    });
  });

  it('est RALENTI tant qu’aucun signe de vie n’a été reçu', () => {
    expect(hqReport(initialState(), MORNING)).toEqual({
      status: 'RALENTI',
      reasons: ['Aucun signe de vie reçu.'],
      silentForMs: null,
    });
  });

  it.each([
    ['réflexes au seuil', { reflexes: SCORE_SLOW_THRESHOLD, cards: null }, 'OK'],
    ['réflexes sous le seuil', { reflexes: SCORE_SLOW_THRESHOLD - 1, cards: null }, 'RALENTI'],
    ['cartes sous le seuil', { reflexes: 90, cards: SCORE_SLOW_THRESHOLD - 1 }, 'RALENTI'],
    ['bons scores', { reflexes: 90, cards: 80 }, 'OK'],
  ])('%s → %s', (_, vigilance, expected) => {
    const state = alive();
    state.vigilance = vigilance;
    expect(hqReport(state, MORNING).status).toBe(expected);
  });

  it.each([
    [8, 1, 'OK'],
    [9, OVERDUE_SLOW_COUNT, 'RALENTI'],
  ])('à %i h, %i tâche(s) en retard → %s', (hour, count, expected) => {
    const now = MORNING + (hour - 7) * 60 * MINUTE_MS;
    const report = hqReport(alive(now), now);
    expect(report.status).toBe(expected);
    if (expected === 'RALENTI') expect(report.reasons).toEqual([`${count} tâches en retard.`]);
  });
});

describe('needsReturnProposal', () => {
  it('propose le retour en SILENCE', () => {
    expect(needsReturnProposal(alive(), MORNING + SILENCE_AFTER_MS)).toBe(true);
  });

  it('ne propose rien sans SOS ni silence', () => {
    expect(needsReturnProposal(alive(), MORNING + MINUTE_MS)).toBe(false);
  });

  it.each([
    ['juste après le SOS', SOS_NO_REACTION_MS - 1, false, false],
    ['SOS sans réaction', SOS_NO_REACTION_MS, false, true],
    ['réaction après le SOS', SOS_NO_REACTION_MS, true, false],
  ])('%s → %s', (_, elapsed, reacted, expected) => {
    const state = alive();
    state.sos = { active: true, at: MORNING };
    if (reacted) state.lastSignOfLife = MORNING + MINUTE_MS;
    expect(needsReturnProposal(state, MORNING + elapsed)).toBe(expected);
  });

  it('ignore un SOS annulé', () => {
    const state = alive();
    state.sos = { active: false, at: MORNING };
    expect(needsReturnProposal(state, MORNING + SOS_NO_REACTION_MS)).toBe(false);
  });
});
