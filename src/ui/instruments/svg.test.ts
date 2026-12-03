// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { arcPath, polar, svg } from './svg';

describe('svg', () => {
  it('crée un élément SVG avec ses attributs et son texte', () => {
    const element = svg('text', { x: 3, class: 'a' }, '<b>');

    expect(element.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(element.getAttribute('x')).toBe('3');
    expect(element.textContent).toBe('<b>');
    expect(element.children).toHaveLength(0);
  });
});

describe('polar', () => {
  it.each([
    [0, 100, 80],
    [90, 120, 100],
    [180, 100, 120],
    [270, 80, 100],
  ])('place l’angle %i° du haut, horaire', (angle, x, y) => {
    const point = polar(100, 100, 20, angle);

    expect(point.x).toBeCloseTo(x);
    expect(point.y).toBeCloseTo(y);
  });
});

describe('arcPath', () => {
  it('trace un arc horaire', () => {
    expect(arcPath(100, 100, 20, 0, 90)).toBe('M100 80 A20 20 0 0 1 120 100');
  });

  it('prend le grand arc au-delà de 180°', () => {
    expect(arcPath(100, 100, 20, -110, 110)).toContain(' 0 1 1 ');
  });
});
