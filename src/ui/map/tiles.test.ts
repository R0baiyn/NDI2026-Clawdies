// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  browserTile,
  decodeTerrarium,
  loadRelief,
  rasterElevation,
  RELIEF_ZOOM,
  TILE_SIZE,
  tilesFor,
  tileUrl,
  worldPixel,
  type Raster,
} from './tiles';

const MONTPELLIER = { lat: 43.61, lon: 3.87 };
const SMALL = { minX: -0.01, maxX: 0.01, minZ: -0.01, maxZ: 0.01 };

/** Tuile dont chaque pixel vaut `altitude(colonne, ligne)` mètres. */
function raster(altitude: (column: number, row: number) => number): Raster {
  const data: number[] = [];
  for (let row = 0; row < TILE_SIZE; row++) {
    for (let column = 0; column < TILE_SIZE; column++) {
      const value = altitude(column, row) + 32768;
      data.push(Math.floor(value / 256), Math.floor(value % 256), Math.round((value % 1) * 256), 255);
    }
  }
  return { width: TILE_SIZE, data };
}

const homeTile = (): string => {
  const { x, y } = worldPixel(MONTPELLIER);
  return `${Math.floor(x / TILE_SIZE)}/${Math.floor(y / TILE_SIZE)}`;
};

describe('tuiles d’altitude', () => {
  it.each([
    [128, 0, 0, 0],
    [0, 0, 0, -32768],
    [128, 100, 128, 100.5],
  ])('décode le pixel (%s, %s, %s) en %s m', (red, green, blue, metres) => {
    expect(decodeTerrarium(red, green, blue)).toBe(metres);
  });

  it('projette en Web Mercator : l’équateur au milieu, l’antiméridien au bord', () => {
    expect(worldPixel({ lat: 0, lon: 0 }, 0)).toEqual({ x: 128, y: 128 });
    expect(worldPixel({ lat: 0, lon: 180 }, 0).x).toBe(256);
    expect(worldPixel({ lat: 60, lon: 0 }, 0).y).toBeLessThan(128);
  });

  it('demande la seule tuile d’un petit cadre, et toutes celles d’un grand', () => {
    expect(tilesFor(MONTPELLIER, SMALL).map((tile) => `${tile.x}/${tile.y}`)).toEqual([homeTile()]);
    const big = tilesFor(MONTPELLIER, { minX: -6, maxX: 6, minZ: -6, maxZ: 6 });
    const xs = new Set(big.map((tile) => tile.x));
    const ys = new Set(big.map((tile) => tile.y));
    expect(big).toHaveLength(xs.size * ys.size);
    expect(xs.size).toBeGreaterThan(1);
    expect(ys.size).toBeGreaterThan(1);
  });

  it('donne l’adresse publique d’une tuile', () => {
    expect(tileUrl({ x: 4177, y: 2984 })).toBe(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${RELIEF_ZOOM}/4177/2984.png`);
  });

  it('lit l’altitude sous l’explorateur, interpolée entre les pixels', () => {
    const flat = rasterElevation(MONTPELLIER, new Map([[homeTile(), raster(() => 250)]]));
    expect(flat({ x: 0, z: 0 })).toBeCloseTo(250, 6);

    const slope = rasterElevation(MONTPELLIER, new Map([[homeTile(), raster((column) => column)]]));
    const pixel = worldPixel(MONTPELLIER).x % TILE_SIZE;
    expect(slope({ x: 0, z: 0 })).toBeCloseTo(pixel - 0.5, 2);
  });

  it('vaut zéro hors des tuiles chargées', () => {
    expect(rasterElevation(MONTPELLIER, new Map())({ x: 0, z: 0 })).toBe(0);
  });

  it('charge les tuiles du cadre puis rend le relief', async () => {
    const loadTile = vi.fn<(url: string) => Promise<Raster>>(async () => raster(() => 42));

    const elevation = await loadRelief(MONTPELLIER, SMALL, loadTile);

    expect(loadTile).toHaveBeenCalledTimes(1);
    expect(loadTile.mock.calls[0]?.[0]).toContain('/terrarium/');
    expect(elevation({ x: 0, z: 0 })).toBeCloseTo(42, 6);
  });

  it('échoue si une tuile manque (pas de réseau)', async () => {
    await expect(loadRelief(MONTPELLIER, SMALL, () => Promise.reject(new Error('hors ligne')))).rejects.toThrow('hors ligne');
  });
});

describe('browserTile', () => {
  afterEach(() => vi.restoreAllMocks());
  afterEach(() => vi.unstubAllGlobals());

  /** Image factice : se charge, ou échoue si l'adresse contient « absente ». */
  class FakeImage {
    crossOrigin = '';
    naturalWidth = 2;
    naturalHeight = 1;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(url: string) {
      queueMicrotask(() => (url.includes('absente') ? this.onerror?.() : this.onload?.()));
    }
  }

  it('relit les pixels de la tuile dans un canvas', async () => {
    vi.stubGlobal('Image', FakeImage);
    const pixels = { width: 2, height: 1, data: new Uint8ClampedArray(8) };
    const context = { drawImage: vi.fn(), getImageData: vi.fn(() => pixels) };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);

    await expect(browserTile('https://tuile.png')).resolves.toBe(pixels);
    expect(context.getImageData).toHaveBeenCalledWith(0, 0, 2, 1);
  });

  it('échoue sans canvas ou sans tuile', async () => {
    vi.stubGlobal('Image', FakeImage);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    await expect(browserTile('https://tuile.png')).rejects.toThrow('Canvas indisponible');
    await expect(browserTile('https://absente.png')).rejects.toThrow('introuvable');
  });
});
