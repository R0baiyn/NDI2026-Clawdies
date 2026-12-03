import { describe, expect, it } from 'vitest';
import {
  CISTERN_CAPACITY_L,
  GAUGE_FULL,
  GAUGE_LOW_THRESHOLD,
  GAUGE_TASK,
  campGauges,
  lowGauges,
  priorityTaskIds,
} from './camp';
import { MISSION } from './mission';
import { initialState } from './state';

const BASE = { energy: 72, water: 58, shelter: 85 };

describe('campGauges', () => {
  it('reprend les jauges de la mission quand rien n’est fait', () => {
    expect(campGauges(initialState())).toEqual(MISSION.gauges);
  });

  it.each([
    ['energy', 'panneaux'],
    ['shelter', 'toile'],
    ['water', 'citerne'],
  ] as const)('remet %s à plein quand %s est faite', (gauge, taskId) => {
    const state = initialState();
    state.tasksDone[taskId] = true;
    expect(campGauges(state, BASE)[gauge]).toBe(GAUGE_FULL);
  });

  it.each([
    [0, 0],
    [100, 50],
    [CISTERN_CAPACITY_L, 100],
    [5000, 100],
  ])('suit le relevé de la citerne : %i L → %i %%', (litres, percent) => {
    const state = initialState();
    state.taskValues.citerne = litres;
    state.tasksDone.citerne = true;
    expect(campGauges(state, BASE).water).toBe(percent);
  });
});

describe('lowGauges', () => {
  it.each([
    [{ energy: GAUGE_LOW_THRESHOLD, water: 80, shelter: 80 }, []],
    [{ energy: GAUGE_LOW_THRESHOLD - 1, water: 80, shelter: 80 }, ['energy']],
    [{ energy: 30, water: 10, shelter: 50 }, ['water', 'energy', 'shelter']],
  ])('%o → %o', (gauges, expected) => {
    expect(lowGauges(gauges)).toEqual(expected);
  });
});

describe('priorityTaskIds', () => {
  it('donne la tâche de chaque jauge basse, la plus basse d’abord', () => {
    expect(priorityTaskIds(initialState(), { energy: 40, water: 80, shelter: 20 })).toEqual([
      GAUGE_TASK.shelter,
      GAUGE_TASK.energy,
    ]);
  });

  it('oublie une jauge basse dont la tâche est déjà faite', () => {
    const state = initialState();
    state.taskValues.citerne = 20;
    state.tasksDone.citerne = true;
    expect(priorityTaskIds(state, BASE)).toEqual([]);
  });

  it('rend la citerne prioritaire avec les jauges de la mission (eau à 58 %)', () => {
    expect(priorityTaskIds(initialState())).toEqual(['citerne']);
  });
});
