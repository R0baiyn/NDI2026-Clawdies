import { describe, expect, it } from 'vitest';
import { chooseMode, FATIGUE_THRESHOLD, MODE_LABELS, NIGHT_END_HOUR, NIGHT_START_HOUR } from './mode';

const rested = { reflexes: null, cards: null };

describe('chooseMode', () => {
  it.each([
    [NIGHT_END_HOUR - 1, 'night'],
    [NIGHT_END_HOUR, 'day'],
    [14, 'day'],
    [NIGHT_START_HOUR - 1, 'day'],
    [NIGHT_START_HOUR, 'night'],
    [0, 'night'],
    [23, 'night'],
  ])('à %i h sans score de vigilance : %s', (hour, mode) => {
    expect(chooseMode(hour, rested)).toBe(mode);
  });

  it.each([
    ['réflexes faibles', { reflexes: FATIGUE_THRESHOLD - 1, cards: null }],
    ['cartes faibles', { reflexes: null, cards: 0 }],
    ['un seul score faible suffit', { reflexes: 95, cards: 12 }],
  ])('passe en fatigue de jour comme de nuit : %s', (_, vigilance) => {
    expect(chooseMode(14, vigilance)).toBe('fatigue');
    expect(chooseMode(2, vigilance)).toBe('fatigue');
  });

  it('reste en jour quand les scores atteignent le seuil', () => {
    expect(chooseMode(14, { reflexes: FATIGUE_THRESHOLD, cards: 100 })).toBe('day');
  });

  it('donne un libellé français à chaque mode', () => {
    expect(Object.values(MODE_LABELS)).toEqual(['Jour', 'Nuit', 'Fatigue']);
  });
});
