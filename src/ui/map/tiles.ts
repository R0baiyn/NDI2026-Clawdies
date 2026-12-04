/**
 * Vrai relief autour de l'explorateur : tuiles d'altitude publiques « Terrarium » (AWS Open
 * Data, sans clé). Chaque pixel code une altitude dans ses couleurs ; les calculs sont purs,
 * seul `browserTile` touche au navigateur (image et canvas).
 */
import type { GeoPoint } from '../../domain/mission';
import { fromLocal, type Elevation } from '../../domain/track';
import type { Bounds } from './terrain';

/** Zoom des tuiles : environ 15 m par pixel à nos latitudes. */
export const RELIEF_ZOOM = 13;
export const TILE_SIZE = 256;

export interface Tile {
  readonly x: number;
  readonly y: number;
}

/** Pixels RGBA d'une tuile, comme `ImageData`. */
export interface Raster {
  readonly width: number;
  readonly data: ArrayLike<number>;
}

export type TileLoader = (url: string) => Promise<Raster>;

export const tileUrl = ({ x, y }: Tile, zoom: number = RELIEF_ZOOM): string =>
  `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${zoom}/${x}/${y}.png`;

const tileKey = ({ x, y }: Tile): string => `${x}/${y}`;

/** Altitude en mètres codée par un pixel Terrarium. */
export function decodeTerrarium(red: number, green: number, blue: number): number {
  return red * 256 + green + blue / 256 - 32768;
}

/** Position en pixels du monde (projection Web Mercator) au zoom donné. */
export function worldPixel({ lat, lon }: GeoPoint, zoom: number = RELIEF_ZOOM): { x: number; y: number } {
  const scale = TILE_SIZE * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * scale, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale };
}

/** Tuiles qui couvrent le cadre (en km autour de `origin`). */
export function tilesFor(origin: GeoPoint, bounds: Bounds, zoom: number = RELIEF_ZOOM): Tile[] {
  const northWest = worldPixel(fromLocal(origin, { x: bounds.minX, z: bounds.minZ }), zoom);
  const southEast = worldPixel(fromLocal(origin, { x: bounds.maxX, z: bounds.maxZ }), zoom);
  const tiles: Tile[] = [];
  for (let y = Math.floor(northWest.y / TILE_SIZE); y <= Math.floor(southEast.y / TILE_SIZE); y++) {
    for (let x = Math.floor(northWest.x / TILE_SIZE); x <= Math.floor(southEast.x / TILE_SIZE); x++) tiles.push({ x, y });
  }
  return tiles;
}

/**
 * Relief lu dans les tuiles chargées, interpolé entre les quatre pixels voisins.
 * Un pixel hors des tuiles ne compte pas ; sans aucun voisin, l'altitude vaut 0.
 */
export function rasterElevation(origin: GeoPoint, rasters: ReadonlyMap<string, Raster>, zoom: number = RELIEF_ZOOM): Elevation {
  const sample = (x: number, y: number): number | undefined => {
    const raster = rasters.get(tileKey({ x: Math.floor(x / TILE_SIZE), y: Math.floor(y / TILE_SIZE) }));
    if (!raster) return undefined;
    const index = ((y % TILE_SIZE) * raster.width + (x % TILE_SIZE)) * 4;
    return decodeTerrarium(raster.data[index] ?? 0, raster.data[index + 1] ?? 0, raster.data[index + 2] ?? 0);
  };
  return (point) => {
    const pixel = worldPixel(fromLocal(origin, point), zoom);
    const [fx, fy] = [pixel.x - 0.5, pixel.y - 0.5];
    const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
    const [tx, ty] = [fx - x0, fy - y0];
    let total = 0;
    let weights = 0;
    for (const [dx, dy, weight] of [
      [0, 0, (1 - tx) * (1 - ty)],
      [1, 0, tx * (1 - ty)],
      [0, 1, (1 - tx) * ty],
      [1, 1, tx * ty],
    ] as const) {
      const altitude = sample(x0 + dx, y0 + dy);
      if (altitude === undefined) continue;
      total += altitude * weight;
      weights += weight;
    }
    return weights > 0 ? total / weights : 0;
  };
}

/** Charge les tuiles du cadre et rend le relief ; rejette si une tuile manque (pas de réseau). */
export async function loadRelief(origin: GeoPoint, bounds: Bounds, loadTile: TileLoader = browserTile): Promise<Elevation> {
  const tiles = tilesFor(origin, bounds);
  const rasters = await Promise.all(tiles.map((tile) => loadTile(tileUrl(tile))));
  return rasterElevation(origin, new Map(tiles.map((tile, index) => [tileKey(tile), rasters[index] as Raster])));
}

/** Adaptateur du navigateur : l'image de la tuile, relue pixel par pixel dans un canvas. */
export const browserTile: TileLoader = (url) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) {
        reject(new Error('Canvas indisponible'));
        return;
      }
      context.drawImage(image, 0, 0);
      resolve(context.getImageData(0, 0, canvas.width, canvas.height));
    };
    image.onerror = () => reject(new Error(`Tuile d’altitude introuvable : ${url}`));
    image.src = url;
  });
