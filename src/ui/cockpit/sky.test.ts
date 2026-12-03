import { describe, expect, it } from 'vitest';
import { NIGHT_END_HOUR, NIGHT_START_HOUR } from '../mode';
import { mixHex, skyAt, sunAltitudeAt } from './sky';

describe('ciel du Namib', () => {
  it('est différent à midi, au crépuscule et à minuit', () => {
    const [noon, dusk, midnight] = [skyAt(12.5), skyAt(19.2), skyAt(0)];

    expect([noon.period, dusk.period, midnight.period]).toEqual(['day', 'twilight', 'night']);
    expect(new Set([noon.zenith, dusk.zenith, midnight.zenith]).size).toBe(3);
    expect(new Set([noon.horizon, dusk.horizon, midnight.horizon]).size).toBe(3);
    expect(new Set([noon.sand, dusk.sand, midnight.sand]).size).toBe(3);
    expect(noon.sunIntensity).toBeGreaterThan(dusk.sunIntensity);
    expect(dusk.sunIntensity).toBeGreaterThan(midnight.sunIntensity);
  });

  it('est le même pour la même heure, avec ou sans tour de cadran', () => {
    expect(skyAt(15.25)).toEqual(skyAt(15.25));
    expect(skyAt(15.25)).toEqual(skyAt(15.25 + 24));
    expect(skyAt(-1)).toEqual(skyAt(23));
  });

  it('montre les étoiles la nuit seulement', () => {
    expect(skyAt(0).stars).toBe(1);
    expect(skyAt(12).stars).toBe(0);
    expect(skyAt(19.5).stars).toBeGreaterThan(0);
    expect(skyAt(19.5).stars).toBeLessThan(1);
  });

  it.each([
    [6, 0],
    [12.5, 1],
    [19, 0],
    [24.5, -1],
  ])('place le soleil à %s h : hauteur %s', (hour, altitude) => {
    expect(sunAltitudeAt(hour)).toBeCloseTo(altitude, 5);
  });

  it('raccorde la nuit au jour sans saut à l’aube et au coucher', () => {
    for (const edge of [NIGHT_END_HOUR, NIGHT_START_HOUR]) {
      expect(Math.abs(sunAltitudeAt(edge - 0.01) - sunAltitudeAt(edge + 0.01))).toBeLessThan(0.02);
    }
  });

  it('fait lever le soleil d’un côté et coucher de l’autre', () => {
    expect(skyAt(6.5).sunDirection[0]).toBeGreaterThan(0.3);
    expect(skyAt(18.5).sunDirection[0]).toBeLessThan(-0.3);
    expect(Math.abs(skyAt(12.5).sunDirection[0])).toBeLessThan(0.1);
  });

  it('donne des vecteurs unitaires, la lumière toujours venue d’en haut', () => {
    for (let hour = 0; hour < 24; hour += 0.5) {
      const { sunDirection, lightDirection } = skyAt(hour);
      expect(Math.hypot(...sunDirection)).toBeCloseTo(1, 5);
      expect(Math.hypot(...lightDirection)).toBeCloseTo(1, 5);
      expect(lightDirection[1]).toBeGreaterThanOrEqual(0.3);
    }
  });

  it('ne sort jamais des bornes de couleur ni d’intensité', () => {
    for (let hour = 0; hour < 24; hour += 0.25) {
      const sky = skyAt(hour);
      for (const color of [sky.zenith, sky.horizon, sky.haze, sky.sand, sky.sunColor, sky.ambientColor]) {
        expect(color).toMatch(/^#[0-9a-f]{6}$/);
      }
      expect(sky.stars).toBeGreaterThanOrEqual(0);
      expect(sky.stars).toBeLessThanOrEqual(1);
    }
  });
});

describe('mélange de couleurs', () => {
  it.each([
    [0, '#000000'],
    [0.5, '#808080'],
    [1, '#ffffff'],
  ] as const)('à %s entre noir et blanc : %s', (t, expected) => {
    expect(mixHex('#000000', '#ffffff', t)).toBe(expected);
  });
});
