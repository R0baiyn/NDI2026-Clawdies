import { describe, expect, it } from 'vitest';
import { MISSION, TASK_IDS } from './mission';
import { initialState } from './state';
import {
  NAMIB_UTC_OFFSET_HOURS,
  TASK_DUE_HOUR,
  formatJournalEntry,
  journalEntry,
  localHour,
  localTime,
  nextTask,
  overdueTasks,
  taskResult,
} from './tasks';

const HOUR_MS = 3_600_000;
/** 4 décembre 2026, 00:00 UTC. */
const DAY = Date.UTC(2026, 11, 4);
/** Instant où il est `hour` h `minute` au Namib. */
const namibAt = (hour: number, minute = 0): number =>
  DAY + (hour - NAMIB_UTC_OFFSET_HOURS) * HOUR_MS + minute * 60_000;

const HIGH = { energy: 90, water: 90, shelter: 90 };

function doneUpTo(count: number) {
  const state = initialState();
  for (const id of TASK_IDS.slice(0, count)) state.tasksDone[id] = true;
  return state;
}

describe('localHour', () => {
  it.each([
    [0, 0],
    [7, 7],
    [23, 23],
  ])('%i h au Namib → %i', (hour, expected) => {
    expect(localHour(namibAt(hour, 59))).toBe(expected);
  });

  it('passe minuit en UTC+2', () => {
    expect(localHour(Date.UTC(2026, 11, 4, 23, 30))).toBe(1);
  });
});

describe('localTime', () => {
  it.each([
    [Date.UTC(2026, 11, 4, 12, 30), 14.5],
    [Date.UTC(2026, 11, 4, 22, 0), 0],
    [Date.UTC(1969, 11, 31, 23, 0), 1],
  ])('heure décimale du Namib à %i → %d', (now, expected) => {
    expect(localTime(now)).toBe(expected);
  });
});

describe('nextTask', () => {
  it('suit l’ordre de la journée quand aucune jauge n’est basse', () => {
    expect(nextTask(doneUpTo(2), HIGH)).toEqual({ task: MISSION.tasks[2], reason: 'order' });
  });

  it('fait passer devant la tâche d’une jauge basse', () => {
    const next = nextTask(initialState(), { ...HIGH, shelter: 10 });
    expect(next?.task.id).toBe('toile');
    expect(next?.reason).toBe('gauge');
  });

  it('revient à l’ordre une fois la tâche de la jauge faite', () => {
    const state = initialState();
    state.tasksDone.toile = true;
    expect(nextTask(state, { ...HIGH, shelter: 10 })).toEqual({ task: MISSION.tasks[0], reason: 'order' });
  });

  it('renvoie null quand tout est fait', () => {
    expect(nextTask(doneUpTo(TASK_IDS.length), HIGH)).toBeNull();
  });
});

describe('overdueTasks', () => {
  it.each([
    [7, []],
    [8, ['citerne']],
    [12, ['citerne', 'panneaux', 'toile', 'sol']],
    [23, TASK_IDS],
  ])('à %i h, rien de fait → %o en retard', (hour, expected) => {
    expect(overdueTasks(initialState(), namibAt(hour)).map((task) => task.id)).toEqual(expected);
  });

  it('ne compte pas une tâche faite', () => {
    expect(overdueTasks(doneUpTo(1), namibAt(8))).toEqual([]);
  });

  it('a une échéance pour chaque tâche', () => {
    expect(Object.keys(TASK_DUE_HOUR)).toEqual(TASK_IDS);
  });
});

describe('journal', () => {
  const citerne = MISSION.tasks[0];
  const panneaux = MISSION.tasks[1];

  it.each([
    ['pas fait', false, null],
    ['fait', true, null],
    ['120 L', true, 120],
  ])('résultat de la citerne : %s', (expected, done, value) => {
    const state = initialState();
    state.tasksDone.citerne = done;
    state.taskValues.citerne = value;
    expect(taskResult(state, citerne)).toBe(expected);
  });

  it('écrit une tâche faite sans valeur', () => {
    const state = doneUpTo(2);
    expect(taskResult(state, panneaux)).toBe('fait');
  });

  it('date une entrée et la formate à l’heure du Namib', () => {
    const state = initialState();
    state.taskValues.citerne = 120;
    state.tasksDone.citerne = true;
    const entry = journalEntry(state, 'citerne', namibAt(9, 5));
    expect(entry).toEqual({ at: namibAt(9, 5), taskId: 'citerne', title: citerne.title, result: '120 L' });
    expect(entry && formatJournalEntry(entry)).toBe('09:05 Niveau de la citerne : 120 L');
  });

  it('refuse une tâche inconnue', () => {
    expect(journalEntry(initialState(), 'inconnue', DAY)).toBeNull();
  });
});
