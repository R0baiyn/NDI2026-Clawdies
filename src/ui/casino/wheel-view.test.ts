// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { buildWheel, DEFAULT_RAID_COUNT } from '../../domain/casino/wheel';
import { MISSION } from '../../domain/mission';
import { assessRisks, RISK_OUTCOMES, type RiskAssessment } from '../../domain/risk';
import { createWheelView, nextRotation, sectorPath, SPIN_TURNS } from './wheel-view';

const ASSESSMENTS = assessRisks(MISSION, { duration: 'demi-journee', mode: 'pied' }, 14);
const click = (root: HTMLElement, id: string): void => root.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`)?.click();

describe('sectorPath', () => {
  it.each([
    [{ start: 0, end: 0.25 }, 'M 100 100 L 100.000 4.000 A 96 96 0 0 1 196.000 100.000 Z'],
    [{ start: 0, end: 0.75 }, 'M 100 100 L 100.000 4.000 A 96 96 0 1 1 4.000 100.000 Z'],
  ])('trace un arc à la taille de la probabilité (%o)', (sector, path) => {
    expect(sectorPath(sector)).toBe(path);
  });

  it('ne trace rien pour un secteur vide', () => {
    expect(sectorPath({ start: 0.3, end: 0.3 })).toBeNull();
  });

  it('trace un cercle entier pour une probabilité de 1', () => {
    expect(sectorPath({ start: 0, end: 1 })).toMatch(/^M 100 4 A .* Z$/);
  });
});

describe('nextRotation', () => {
  it.each([
    [0, { start: 0, end: 0.5 }],
    [1234, { start: 0.1, end: 0.2 }],
    [90, { start: 0.9, end: 1 }],
  ])('depuis %d°, amène le milieu du secteur sous le repère après %#', (current, sector) => {
    const next = nextRotation(current, sector);
    const middle = ((sector.start + sector.end) / 2) * 360;

    expect(next - current).toBeGreaterThanOrEqual(SPIN_TURNS * 360);
    expect(next - current).toBeLessThan((SPIN_TURNS + 1) * 360);
    expect((((next + middle) % 360) + 360) % 360).toBeCloseTo(0);
  });
});

describe('createWheelView', () => {
  it('dessine un secteur par issue, conforme aux probabilités', () => {
    const root = createWheelView({ assessments: ASSESSMENTS, rng: () => 0.5 });
    const paths = [...root.querySelectorAll('path')];

    expect(paths.map((path) => path.dataset.outcome)).toEqual(ASSESSMENTS.filter((a) => a.probability > 0).map((a) => a.outcome));
    for (const sector of buildWheel(ASSESSMENTS).filter((s) => s.probability > 0)) {
      expect(root.querySelector(`path[data-outcome="${sector.outcome}"]`)?.getAttribute('d')).toBe(sectorPath(sector));
    }
  });

  it('omet les issues de probabilité nulle', () => {
    const certain: RiskAssessment[] = RISK_OUTCOMES.map((outcome) => ({ outcome, probability: outcome === 'rien' ? 1 : 0, factors: [] }));
    const root = createWheelView({ assessments: certain, rng: () => 0.5 });

    expect(root.querySelectorAll('path')).toHaveLength(1);
  });

  it('lance la roue, la fait tourner et annonce le résultat en texte', () => {
    const onSpin = vi.fn();
    const root = createWheelView({ assessments: ASSESSMENTS, rng: () => 0.999, onSpin });

    click(root, 'wheel-spin');

    const last = buildWheel(ASSESSMENTS).at(-1);
    expect(onSpin).toHaveBeenCalledWith(last);
    expect(root.querySelector('[data-testid="wheel-result"]')?.textContent).toBe(`Ce raid : ${last?.label}`);
    expect(root.querySelector('svg')?.style.getPropertyValue('--turn')).toMatch(/deg$/);
  });

  it('rejoue cent raids et affiche les fréquences', () => {
    const root = createWheelView({ assessments: ASSESSMENTS, rng: () => 0.999 });

    click(root, 'wheel-replay');

    const lines = [...root.querySelectorAll('[data-testid="wheel-frequencies"] li')].map((li) => li.textContent);
    expect(lines).toHaveLength(RISK_OUTCOMES.length);
    expect(lines.at(-1)).toBe(`Rien à signaler : ${DEFAULT_RAID_COUNT} sur ${DEFAULT_RAID_COUNT} raids comme celui-ci`);
  });

  it('écrit en clair chaque risque, sa probabilité et ses facteurs', () => {
    const root = createWheelView({ assessments: ASSESSMENTS, rng: () => 0.5 });
    const items = [...root.querySelectorAll('.risks__item')];

    expect(items).toHaveLength(ASSESSMENTS.length);
    ASSESSMENTS.forEach((assessment, index) => {
      expect(items[index].querySelector('.risks__probability')?.textContent).toMatch(/^\d+\s?%$/);
      expect(items[index].querySelectorAll('.risks__factor')).toHaveLength(assessment.factors.length);
    });
  });
});
