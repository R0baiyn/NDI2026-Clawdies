import { describe, expect, it } from 'vitest';
import type { InstrumentSpec, PartShape } from '../contract';
import { clampTo, flap, halfExtent, isInside, lever, onCircle, overlaps, slotBounds, specBounds, swing, toRadians } from './geometry';

describe('géométrie des instruments', () => {
  it('convertit les degrés et borne les valeurs', () => {
    expect(toRadians(180)).toBeCloseTo(Math.PI);
    expect(clampTo(5, 0, 3)).toBe(3);
    expect(clampTo(-1, 0, 3)).toBe(0);
    expect(clampTo(Number.NaN, 2, 3)).toBe(2);
  });

  it('place un point sur un cercle depuis le haut, sens horaire', () => {
    const [x, y] = onCircle(Math.PI / 2, 2);
    expect(x).toBeCloseTo(2);
    expect(y).toBeCloseTo(0);
  });

  it('fait tourner une pièce autour de son pivot : le centre suit, la rotation z est opposée', () => {
    const { position, rotation } = swing([1, 2, 0.5], Math.PI / 2, 0.1);
    expect(position[0]).toBeCloseTo(1.1);
    expect(position[1]).toBeCloseTo(2);
    expect(position[2]).toBe(0.5);
    expect(rotation[2]).toBeCloseTo(-Math.PI / 2);
  });

  it('referme ou relève un capot autour de sa charnière', () => {
    const closed = flap([0, 0.04, 0.03], 0.03, 0);
    expect(closed.position[1]).toBeCloseTo(0.01);
    expect(closed.position[2]).toBeCloseTo(0.03);
    const open = flap([0, 0.04, 0.03], 0.03, -Math.PI / 2);
    expect(open.position[1]).toBeCloseTo(0.04);
    expect(open.position[2]).toBeCloseTo(0.06);
    expect(open.rotation[0]).toBeCloseTo(-Math.PI / 2);
  });

  it('abaisse un levier vers le bas quand son angle est positif', () => {
    expect(lever([0, 0, 0], 0.04, 0).position).toEqual([0, 0, 0.02]);
    expect(lever([0, 0, 0], 0.04, 0.5).position[1]).toBeLessThan(0);
    expect(lever([0, 0, 0], 0.04, -0.5).position[1]).toBeGreaterThan(0);
  });

  it.each<[string, PartShape, readonly [number, number]]>([
    ['boîte', { kind: 'box', size: [0.2, 0.1, 0.01] }, [0.1, 0.05]],
    ['cylindre', { kind: 'cylinder', radius: 0.03, depth: 0.01 }, [0.03, 0.03]],
    ['anneau', { kind: 'ring', inner: 0.02, outer: 0.04, depth: 0.01 }, [0.04, 0.04]],
    ['disque', { kind: 'disc', radius: 0.05 }, [0.05, 0.05]],
    ['sphère', { kind: 'sphere', radius: 0.02 }, [0.02, 0.02]],
    ['cône', { kind: 'cone', radius: 0.01, height: 0.05 }, [0.01, 0.01]],
  ])('mesure la forme vue de face : %s', (_, shape, expected) => {
    expect(halfExtent(shape)).toEqual(expected);
  });

  it('tient compte de l’inclinaison et de la rotation d’une boîte', () => {
    const box: PartShape = { kind: 'box', size: [0.2, 0.1, 0.01] };
    const [, flat] = halfExtent(box, [Math.PI / 2, 0, 0]);
    expect(flat).toBeCloseTo(0.005);
    const [wide, high] = halfExtent(box, [0, 0, Math.PI / 2]);
    expect(wide).toBeCloseTo(0.05);
    expect(high).toBeCloseTo(0.1);
  });

  it('calcule l’emprise d’un instrument et d’un écran, et leurs recouvrements', () => {
    const spec: InstrumentSpec = {
      id: 'x',
      label: 'X',
      position: [0.1, 0.2, 0],
      parts: [
        { name: 'a', shape: { kind: 'disc', radius: 0.05 }, material: { color: '#000', finish: 'matte' } },
        { name: 'b', shape: { kind: 'box', size: [0.02, 0.02, 0.01] }, position: [0.1, 0, 0], material: { color: '#000', finish: 'matte' } },
      ],
    };
    const bounds = specBounds(spec);
    expect(bounds.minX).toBeCloseTo(0.05);
    expect(bounds.maxX).toBeCloseTo(0.21);
    expect(bounds.minY).toBeCloseTo(0.15);
    const slot = slotBounds([0.4, 0.2, 0], [0.2, 0.1]);
    expect(overlaps(bounds, slot)).toBe(false);
    expect(overlaps(bounds, slotBounds([0.2, 0.2, 0], [0.1, 0.1]))).toBe(true);
    expect(overlaps(bounds, slotBounds([0.21, 0.2, 0], [0.1, 0.1]))).toBe(true);
    expect(overlaps(bounds, slotBounds([0.26, 0.2, 0], [0.1, 0.1]))).toBe(false);
    expect(isInside(bounds, { minX: 0, maxX: 1, minY: 0, maxY: 1 })).toBe(true);
    expect(isInside(bounds, { minX: 0.1, maxX: 1, minY: 0, maxY: 1 })).toBe(false);
  });
});
