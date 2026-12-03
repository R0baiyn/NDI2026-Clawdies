import { describe, expect, it } from 'vitest';
import { cryptoRng, randomInt } from './rng';

describe('cryptoRng', () => {
  it('renvoie toujours un flottant dans [0, 1)', () => {
    const draws = Array.from({ length: 200 }, () => cryptoRng());

    expect(Math.min(...draws)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...draws)).toBeLessThan(1);
  });
});

describe('randomInt', () => {
  it.each([
    [0, 1],
    [0.5, 4],
    [0.999, 6],
  ])('avec un tirage de %f sur un dé, renvoie %i', (draw, expected) => {
    expect(randomInt(() => draw, 1, 6)).toBe(expected);
  });
});
