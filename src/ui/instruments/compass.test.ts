// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { GeoPoint } from '../../domain/mission';
import { bearingTo, cardinal, compass, farthestPoint } from './compass';

const ORIGIN: GeoPoint = { lat: -24.7275, lon: 15.3418 };
const at = (dLat: number, dLon: number): GeoPoint => ({ lat: ORIGIN.lat + dLat, lon: ORIGIN.lon + dLon });

describe('bearingTo', () => {
  it.each([
    ['nord', at(0.01, 0), 0],
    ['est', at(0, 0.01), 90],
    ['sud', at(-0.01, 0), 180],
    ['ouest', at(0, -0.01), 270],
  ])('vise le %s', (_name, target, heading) => {
    expect(bearingTo(ORIGIN, target).heading).toBeCloseTo(heading, 5);
  });

  it('mesure la distance en km (0,01° de latitude ≈ 1,1 km)', () => {
    expect(bearingTo(ORIGIN, at(0.01, 0)).distanceKm).toBeCloseTo(1.1057, 3);
  });

  it('donne un cap nul et une distance nulle sur place', () => {
    expect(bearingTo(ORIGIN, ORIGIN)).toEqual({ heading: 0, distanceKm: 0 });
  });
});

describe('farthestPoint', () => {
  it('garde le point le plus lointain', () => {
    const far = at(0.05, 0);

    expect(farthestPoint(ORIGIN, [at(0.01, 0), far, at(0, 0.02)])).toBe(far);
  });

  it('ne trouve rien dans une trace vide', () => {
    expect(farthestPoint(ORIGIN, [])).toBeUndefined();
  });
});

describe('cardinal', () => {
  it.each([
    [0, 'nord'],
    [44, 'nord-est'],
    [90, 'est'],
    [225, 'sud-ouest'],
    [200, 'sud'],
    [359, 'nord'],
    [-90, 'ouest'],
  ])('nomme le cap %i°', (heading, name) => {
    expect(cardinal(heading)).toBe(name);
  });
});

describe('compass', () => {
  it('écrit le cap et la distance, et se nomme', () => {
    const element = compass('Dernier raid', { heading: 90, distanceKm: 4.52 });

    expect(element.getAttribute('aria-label')).toBe('Dernier raid');
    expect(element.querySelector('.compass__readout')?.textContent).toBe('Cap 90° est · 4,5 km');
  });

  it.each([0, 135, 270])('l’aiguille suit le cap %i°', (heading) => {
    const element = compass('x', { heading, distanceKm: 1 });
    const needle = element.querySelector('.compass__needle');

    expect(needle?.getAttribute('data-angle')).toBe(String(heading));
    expect(needle?.getAttribute('style')).toBe(`--angle:${heading}deg`);
  });

  it('cache le dessin aux lecteurs d’écran', () => {
    expect(compass('x', { heading: 0, distanceKm: 0 }).querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});
