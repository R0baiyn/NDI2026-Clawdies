/**
 * Relief de dunes et géométrie de la carte : calculs purs, partagés par la vue 3D et le repli 2D.
 * Même graine, même relief : le relief est une somme de crêtes de dunes dont l'orientation,
 * la longueur d'onde et la hauteur sont tirées par un générateur à graine.
 */
import type { Rng } from '../../domain/rng';
import type { Elevation, LocalPoint } from '../../domain/track';

/** Graine du relief affiché : le même désert à chaque visite. */
export const TERRAIN_SEED = 121;

/** Altitude du fond de vallée autour du camp, en mètres. */
const BASE_ALTITUDE = 600;
const RIDGES = 4;
const UINT32_RANGE = 2 ** 32;

/** Générateur reproductible (mulberry32) : un flottant dans [0, 1) par appel. */
export function seededRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / UINT32_RANGE;
  };
}

interface Ridge {
  readonly dirX: number;
  readonly dirZ: number;
  /** Nombre d'onde, en radians par km. */
  readonly wave: number;
  readonly phase: number;
  /** Hauteur de crête, en mètres. */
  readonly height: number;
}

function ridge(rng: Rng): Ridge {
  // Les dunes linéaires du Namib courent à peu près nord-sud : orientation proche de l'axe x.
  const angle = (rng() - 0.5) * 0.8;
  const wavelengthKm = 1.2 + rng() * 2.5;
  return {
    dirX: Math.cos(angle),
    dirZ: Math.sin(angle),
    wave: (2 * Math.PI) / wavelengthKm,
    phase: rng() * 2 * Math.PI,
    height: 20 + rng() * 60,
  };
}

/** Relief de dunes : crêtes vives et creux arrondis, en mètres au-dessus de la mer. */
export function createDunes(seed: number = TERRAIN_SEED): Elevation {
  const rng = seededRng(seed);
  const ridges = Array.from({ length: RIDGES }, () => ridge(rng));
  return ({ x, z }) =>
    ridges.reduce((altitude, { dirX, dirZ, wave, phase, height }) => {
      const crest = 1 - Math.abs(Math.sin((x * dirX + z * dirZ) * wave + phase));
      return altitude + height * crest * crest;
    }, BASE_ALTITUDE);
}

export interface Bounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** Cadre englobant les points, élargi de `marginKm` de chaque côté. */
export function boundsOf(points: readonly LocalPoint[], marginKm: number): Bounds {
  const xs = points.map((point) => point.x);
  const zs = points.map((point) => point.z);
  return {
    minX: Math.min(0, ...xs) - marginKm,
    maxX: Math.max(0, ...xs) + marginKm,
    minZ: Math.min(0, ...zs) - marginKm,
    maxZ: Math.max(0, ...zs) + marginKm,
  };
}

export interface HeightGrid {
  /** Points par côté : `columns` en x, `rows` en z. */
  readonly columns: number;
  readonly rows: number;
  /** Positions (x, z) et altitudes, ligne par ligne, du nord-ouest au sud-est. */
  readonly points: readonly LocalPoint[];
  readonly altitudes: readonly number[];
  readonly minAltitude: number;
  readonly maxAltitude: number;
}

/** Échantillonne le relief sur une grille régulière de `columns` × `rows` points. */
export function heightGrid(elevation: Elevation, bounds: Bounds, columns: number, rows: number): HeightGrid {
  const points: LocalPoint[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      points.push({
        x: bounds.minX + ((bounds.maxX - bounds.minX) * column) / (columns - 1),
        z: bounds.minZ + ((bounds.maxZ - bounds.minZ) * row) / (rows - 1),
      });
    }
  }
  const altitudes = points.map(elevation);
  return {
    columns,
    rows,
    points,
    altitudes,
    minAltitude: Math.min(...altitudes),
    maxAltitude: Math.max(...altitudes),
  };
}

/** Exagération verticale de la 3D : les dunes restent lisibles à l'échelle du raid. */
export const VERTICAL_EXAGGERATION = 4;

/** Position 3D (km) d'un point de la carte : y monte avec l'altitude, mise à l'échelle. */
export function toScene(point: LocalPoint, altitude: number, floor: number): [number, number, number] {
  return [point.x, ((altitude - floor) / 1000) * VERTICAL_EXAGGERATION, point.z];
}

/** Coordonnées d'un point dans une vue 2D de `width` × `height`, nord en haut, proportions gardées. */
export function toView(point: LocalPoint, bounds: Bounds, width: number, height: number): [number, number] {
  const scale = Math.min(width / (bounds.maxX - bounds.minX), height / (bounds.maxZ - bounds.minZ));
  const offsetX = (width - (bounds.maxX - bounds.minX) * scale) / 2;
  const offsetY = (height - (bounds.maxZ - bounds.minZ) * scale) / 2;
  return [offsetX + (point.x - bounds.minX) * scale, offsetY + (point.z - bounds.minZ) * scale];
}

/** Hauteur d'une marche de voxel, en unités de scène : le relief se lit en paliers. */
export const VOXEL_STEP = 0.04;

/**
 * Colonnes de voxels (D-035) : une par point de la grille, sa hauteur arrondie au palier
 * (au moins une marche, pour que le sol reste plein). À plat : x, hauteur, z.
 */
export function voxelColumns(grid: HeightGrid): number[] {
  return grid.points.flatMap((point, index) => {
    const [x, y, z] = toScene(point, grid.altitudes[index] as number, grid.minAltitude);
    return [x, Math.max(1, Math.round(y / VOXEL_STEP) + 1) * VOXEL_STEP, z];
  });
}

/** Côté d'un voxel : l'écart entre deux points de la grille (le plus petit des deux axes). */
export function voxelSize(bounds: Bounds, columns: number, rows: number): number {
  return Math.min((bounds.maxX - bounds.minX) / (columns - 1), (bounds.maxZ - bounds.minZ) / (rows - 1));
}

/** Hauteur de la trace au-dessus du sable, en unités de scène : visible sans flotter. */
const PATH_LIFT = 0.02;

/** Sommets 3D (à plat) d'un chemin posé sur le relief. */
export function pathVertices(points: readonly LocalPoint[], elevation: Elevation, floor: number): number[] {
  return points.flatMap((point) => {
    const [x, y, z] = toScene(point, elevation(point), floor);
    return [x, y + PATH_LIFT, z];
  });
}

export interface CameraPose {
  readonly position: [number, number, number];
  readonly target: [number, number, number];
}

/**
 * Caméra derrière un point, à `span` km de recul et en surplomb. `heading` (degrés depuis le
 * nord, sens horaire) est la direction regardée : 0 met le nord au fond, comme une carte.
 */
export function cameraAround([x, y, z]: [number, number, number], span: number, heading = 0): CameraPose {
  const angle = (heading * Math.PI) / 180;
  const back = span * 0.75;
  return { position: [x - Math.sin(angle) * back, y + span * 0.6, z + Math.cos(angle) * back], target: [x, y, z] };
}

/** Caméra au sud du terrain, en surplomb : soleil et ombres lisibles, nord au fond. */
export function cameraPose(bounds: Bounds): CameraPose {
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;
  return cameraAround([centerX, 0, centerZ], Math.max(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ));
}

/** Grille aux proportions du cadre : `cells` points sur le plus long côté, cases carrées. */
export function gridFor(bounds: Bounds, cells: number): [number, number] {
  const width = bounds.maxX - bounds.minX;
  const depth = bounds.maxZ - bounds.minZ;
  const scaled = (side: number): number => Math.max(2, Math.round((cells * side) / Math.max(width, depth)));
  return [scaled(width), scaled(depth)];
}
