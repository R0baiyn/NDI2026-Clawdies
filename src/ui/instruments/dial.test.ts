// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { dial, needleAngle, SWEEP, zoneAt, type DialZone } from './dial';

const ZONES: readonly DialZone[] = [
  { from: 0, to: 30, tone: 'ok', word: 'faible' },
  { from: 30, to: 50, tone: 'warn', word: 'moyen' },
  { from: 50, to: 100, tone: 'danger', word: 'élevé' },
];
const base = { label: 'Risque', min: 0, max: 100, zones: ZONES, format: (v: number) => `${v} %` };
const angleOf = (element: HTMLElement): string | null | undefined =>
  element.querySelector('.dial__needle')?.getAttribute('data-angle');

describe('needleAngle', () => {
  it.each([
    [0, -SWEEP],
    [50, 0],
    [100, SWEEP],
    [-20, -SWEEP],
    [250, SWEEP],
    [Number.NaN, -SWEEP],
  ])('place la valeur %s à %s°', (value, angle) => {
    expect(needleAngle(value, 0, 100)).toBe(angle);
  });

  it('reste au début si les bornes sont confondues', () => {
    expect(needleAngle(5, 10, 10)).toBe(-SWEEP);
  });
});

describe('zoneAt', () => {
  it.each([
    [0, 'faible'],
    [29, 'faible'],
    [30, 'moyen'],
    [100, 'élevé'],
  ])('donne la zone de %s', (value, word) => {
    expect(zoneAt(ZONES, value)?.word).toBe(word);
  });

  it('compte la borne haute dans la zone marquée inclusive', () => {
    const zones: readonly DialZone[] = [
      { from: 0, to: 30, tone: 'ok', word: 'faible', inclusive: true },
      { from: 30, to: 50, tone: 'warn', word: 'moyen' },
    ];

    expect(zoneAt(zones, 30)?.word).toBe('faible');
    expect(zoneAt(zones, 30.1)?.word).toBe('moyen');
  });

  it('ne trouve rien hors des zones', () => {
    expect(zoneAt(ZONES, 150)).toBeUndefined();
  });
});

describe('dial', () => {
  it('expose rôle, bornes, valeur et nom accessible', () => {
    const element = dial({ ...base, value: 23 });

    expect(element.getAttribute('role')).toBe('meter');
    expect(element.getAttribute('aria-label')).toBe('Risque');
    expect(element.getAttribute('aria-valuemin')).toBe('0');
    expect(element.getAttribute('aria-valuemax')).toBe('100');
    expect(element.getAttribute('aria-valuenow')).toBe('23');
    expect(element.getAttribute('aria-valuetext')).toBe('23 %, faible');
  });

  it('écrit la valeur et le mot de la zone', () => {
    const element = dial({ ...base, value: 42 });

    expect(element.querySelector('.dial__value')?.textContent).toBe('42 %');
    expect(element.querySelector('.dial__word')?.textContent).toBe('moyen');
    expect(element.dataset.tone).toBe('warn');
  });

  it.each([
    [0, String(-SWEEP)],
    [50, '0'],
    [100, String(SWEEP)],
  ])('l’aiguille suit la valeur %s', (value, angle) => {
    const element = dial({ ...base, value });

    expect(angleOf(element)).toBe(angle);
    expect(element.querySelector('.dial__needle')?.getAttribute('style')).toBe(`--angle:${Number(angle)}deg`);
  });

  it('borne la valeur aux extrémités du cadran', () => {
    const over = dial({ ...base, value: 400 });
    const under = dial({ ...base, value: -5 });

    expect(over.getAttribute('aria-valuenow')).toBe('100');
    expect(angleOf(over)).toBe(String(SWEEP));
    expect(under.getAttribute('aria-valuenow')).toBe('0');
    expect(angleOf(under)).toBe(String(-SWEEP));
  });

  it('dessine une zone par arc, colorée selon son ton', () => {
    const element = dial({ ...base, value: 10 });
    const tones = [...element.querySelectorAll('.dial__zone')].map((arc) => arc.getAttribute('class'));

    expect(tones).toEqual(['dial__zone dial__zone--ok', 'dial__zone dial__zone--warn', 'dial__zone dial__zone--danger']);
    expect(element.querySelectorAll('.dial__tick')).toHaveLength(11);
  });

  it('cache le dessin aux lecteurs d’écran', () => {
    expect(dial({ ...base, value: 10 }).querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('en version compacte, n’écrit pas le mot de zone mais le garde dans la valeur lue', () => {
    const element = dial({ ...base, value: 10, compact: true, className: 'gauge' });

    expect(element.querySelector('.dial__word')).toBeNull();
    expect(element.classList.contains('dial--compact')).toBe(true);
    expect(element.classList.contains('gauge')).toBe(true);
    expect(element.getAttribute('aria-valuetext')).toBe('10 %, faible');
  });

  it('sans mot de zone ni format, lit le nombre brut', () => {
    const element = dial({
      label: 'Niveau',
      value: 7,
      min: 0,
      max: 10,
      zones: [{ from: 0, to: 10, tone: 'ok', word: '' }],
    });

    expect(element.getAttribute('aria-valuetext')).toBe('7');
    expect(element.querySelector('.dial__word')).toBeNull();
  });
});
