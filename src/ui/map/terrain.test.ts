import { describe, expect, it } from 'vitest';
import {
  boundsOf,
  cameraPose,
  createDunes,
  gridTriangles,
  gridVertices,
  heightGrid,
  pathVertices,
  seededRng,
  TERRAIN_SEED,
  toScene,
  toView,
  VERTICAL_EXAGGERATION,
} from './terrain';

const SAMPLES = [
  { x: 0, z: 0 },
  { x: 1.3, z: -0.4 },
  { x: 4.2, z: 1.1 },
];

describe('seededRng', () => {
  it('rejoue la même suite pour la même graine, dans [0, 1)', () => {
    const a = seededRng(7);
    const b = seededRng(7);
    const values = Array.from({ length: 50 }, () => a());

    expect(values).toEqual(Array.from({ length: 50 }, () => b()));
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(new Set(values).size).toBe(50);
  });

  it('change de suite avec la graine', () => {
    expect(seededRng(1)()).not.toBe(seededRng(2)());
  });
});

describe('createDunes', () => {
  it('donne le même relief pour la même graine', () => {
    const first = createDunes(TERRAIN_SEED);
    const second = createDunes();

    expect(SAMPLES.map(first)).toEqual(SAMPLES.map(second));
  });

  it('donne un autre relief pour une autre graine', () => {
    expect(SAMPLES.map(createDunes(1))).not.toEqual(SAMPLES.map(createDunes(2)));
  });

  it('reste dans des altitudes de dunes (fond à 600 m, crêtes de quelques centaines de mètres)', () => {
    const grid = heightGrid(createDunes(), { minX: -5, maxX: 5, minZ: -5, maxZ: 5 }, 30, 30);

    expect(grid.minAltitude).toBeGreaterThanOrEqual(600);
    expect(grid.maxAltitude).toBeLessThanOrEqual(600 + 4 * 80);
    expect(grid.maxAltitude - grid.minAltitude).toBeGreaterThan(50);
  });
});

describe('boundsOf', () => {
  it('englobe les points et le camp, avec une marge', () => {
    expect(boundsOf([{ x: 2, z: -1 }, { x: 3, z: 1 }], 0.5)).toEqual({ minX: -0.5, maxX: 3.5, minZ: -1.5, maxZ: 1.5 });
  });
});

describe('heightGrid', () => {
  it('échantillonne ligne par ligne, des bords au bord opposé', () => {
    const grid = heightGrid(({ x, z }) => x + 10 * z, { minX: 0, maxX: 2, minZ: 0, maxZ: 1 }, 3, 2);

    expect(grid.points).toEqual([
      { x: 0, z: 0 },
      { x: 1, z: 0 },
      { x: 2, z: 0 },
      { x: 0, z: 1 },
      { x: 1, z: 1 },
      { x: 2, z: 1 },
    ]);
    expect(grid.altitudes).toEqual([0, 1, 2, 10, 11, 12]);
    expect([grid.minAltitude, grid.maxAltitude]).toEqual([0, 12]);
  });
});

describe('gridTriangles', () => {
  it('pose deux triangles par case', () => {
    expect(gridTriangles(2, 2)).toEqual([0, 2, 1, 1, 2, 3]);
    expect(gridTriangles(4, 3)).toHaveLength(3 * 2 * 6);
  });
});

describe('toScene', () => {
  it('place le plancher à zéro et exagère la hauteur', () => {
    expect(toScene({ x: 1, z: 2 }, 850, 600)).toEqual([1, 0.25 * VERTICAL_EXAGGERATION, 2]);
  });
});

describe('toView', () => {
  const bounds = { minX: 0, maxX: 4, minZ: 0, maxZ: 2 };

  it.each([
    [{ x: 0, z: 0 }, [0, 0]],
    [{ x: 4, z: 2 }, [400, 200]],
    [{ x: 2, z: 1 }, [200, 100]],
  ])('projette %o en %o dans une vue aux mêmes proportions', (point, expected) => {
    expect(toView(point, bounds, 400, 200)).toEqual(expected);
  });

  it('centre la carte dans une vue plus haute que large', () => {
    expect(toView({ x: 0, z: 0 }, bounds, 400, 400)).toEqual([0, 100]);
  });
});

describe('sommets 3D', () => {
  it('aplatit la grille en x, y, z', () => {
    const grid = heightGrid(({ x }) => 600 + x * 250, { minX: 0, maxX: 1, minZ: 0, maxZ: 1 }, 2, 2);

    expect(gridVertices(grid)).toEqual([0, 0, 0, 1, VERTICAL_EXAGGERATION / 4, 0, 0, 0, 1, 1, VERTICAL_EXAGGERATION / 4, 1]);
  });

  it('pose le chemin juste au-dessus du relief', () => {
    const [x, y, z] = pathVertices([{ x: 2, z: 3 }], () => 600, 600);

    expect([x, z]).toEqual([2, 3]);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(0.1);
  });
});

describe('cameraPose', () => {
  it('vise le centre du terrain depuis le sud, en surplomb', () => {
    const { position, target } = cameraPose({ minX: 0, maxX: 4, minZ: -1, maxZ: 1 });

    expect(target).toEqual([2, 0, 0]);
    expect(position[0]).toBe(2);
    expect(position[1]).toBeGreaterThan(0);
    expect(position[2]).toBeGreaterThan(1);
  });
});
