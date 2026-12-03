import { describe, expect, it } from 'vitest';
import { initialState } from '../domain/state';
import { localHour } from '../domain/tasks';
import { byLocalHour, hourText, instantAtLocalHour } from './clock';
import { renderScreen } from './segments';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

describe('clock', () => {
  it.each(HOURS)('instantAtLocalHour(%i) tombe à cette heure-là au Namib', (hour) => {
    expect(localHour(instantAtLocalHour(hour))).toBe(hour);
  });

  it.each([
    [0, '00 h'],
    [14, '14 h'],
  ])('hourText(%i) = %s', (hour, text) => {
    expect(hourText(hour)).toBe(text);
  });

  it.each(HOURS)('byLocalHour rend la variante de %i h à cet instant', (hour) => {
    const screen = { path: '/essai', title: 'Essai', segments: [byLocalHour(hourText)] };
    expect(renderScreen(screen, initialState(), { now: instantAtLocalHour(hour), base: '' })).toBe(hourText(hour));
  });
});
