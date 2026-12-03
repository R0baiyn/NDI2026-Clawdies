// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { campGaugesPanel, gauge } from './gauge';

describe('gauge', () => {
  it('expose rôle, bornes, valeur et libellé', () => {
    const element = gauge('Eau', 42, true);

    expect(element.getAttribute('role')).toBe('meter');
    expect(element.getAttribute('aria-label')).toBe('Eau');
    expect(element.getAttribute('aria-valuemin')).toBe('0');
    expect(element.getAttribute('aria-valuemax')).toBe('100');
    expect(element.getAttribute('aria-valuenow')).toBe('42');
    expect(element.getAttribute('aria-valuetext')).toBe('42 %, bas');
    expect(element.dataset.low).toBe('true');
    expect(element.textContent).toBe('Eau42 %');
  });

  it.each([
    [0, -110],
    [50, 0],
    [100, 110],
  ])('l’aiguille suit la valeur %s', (value, angle) => {
    const element = gauge('Eau', value, false);

    expect(element.querySelector('.dial__needle')?.getAttribute('data-angle')).toBe(String(angle));
  });

  it('borne la valeur de la jauge à 0–100', () => {
    expect(gauge('Eau', 130, false).getAttribute('aria-valuenow')).toBe('100');
  });

  it('ne dit pas « bas » pour une jauge normale', () => {
    expect(gauge('Abri', 90, false).getAttribute('aria-valuetext')).toBe('90 %');
  });
});

describe('campGaugesPanel', () => {
  const status = (panel: HTMLElement): string | null | undefined =>
    panel.querySelector('[data-testid="gauges-status"]')?.textContent;

  it('montre énergie, eau et abri dans cet ordre', () => {
    const panel = campGaugesPanel({ energy: 70, water: 80, shelter: 90 });
    const labels = [...panel.querySelectorAll('[role="meter"]')].map((meter) => meter.getAttribute('aria-label'));

    expect(labels).toEqual(['Énergie', 'Eau', 'Abri']);
    expect(status(panel)).toBe('');
  });

  it('annonce les jauges basses, la plus basse d’abord', () => {
    const panel = campGaugesPanel({ energy: 50, water: 20, shelter: 90 });

    expect(status(panel)).toBe('Jauge basse : Eau, Énergie.');
    expect(panel.querySelector('[role="status"]')).not.toBeNull();
    expect(panel.querySelectorAll('[data-low="true"]')).toHaveLength(2);
  });
});
