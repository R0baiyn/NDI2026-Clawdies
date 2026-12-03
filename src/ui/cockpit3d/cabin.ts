/**
 * La cabine du cockpit 3D en données pures (D-031) : planche de bord, casquette, pare-brise,
 * parois et console, décrits avec les pièces du contrat pour être fabriqués comme un instrument.
 *
 * Repère de la cabine, en mètres : sol de la cabine à `y` = 0, pilote à `z` = 0 regardant vers -z.
 * Le tableau de bord (repère du contrat) y est posé par `DASH_MOUNT` ; toutes les pièces ci-dessous
 * sont données dans le repère du tableau de bord, comme le demande le contrat.
 */
import type { InstrumentSpec, PartMaterial, PartSpec, Vec3 } from './contract';

/** Inclinaison de la planche : le haut s'éloigne du pilote, la face regarde ses yeux. */
export const DASH_TILT = -0.45;

/** Où la scène pose le tableau de bord dans la cabine. */
export const DASH_MOUNT: { readonly position: Vec3; readonly rotation: Vec3 } = {
  position: [0, 0.95, -0.75],
  rotation: [DASH_TILT, 0, 0],
};

/**
 * Œil du pilote dans la cabine, assis en retrait, et le point qu'il regarde au repos (23,5° sous l'horizon) :
 * la planche, la console et l'horizon tiennent ensemble dans la vue (règle vérifiée par `rig.test.ts`).
 */
export const EYE: Vec3 = [0, 1.4, 0.45];
export const HOME_TARGET: Vec3 = [0, 1.4 - Math.tan((23.5 * Math.PI) / 180), -0.55];

/** Passe un point du tableau de bord dans la cabine (ce que fait la scène avec `DASH_MOUNT`). */
export function fromDash([x, y, z]: Vec3): Vec3 {
  const [mx, my, mz] = DASH_MOUNT.position;
  const cos = Math.cos(DASH_TILT);
  const sin = Math.sin(DASH_TILT);
  return [x + mx, my + y * cos - z * sin, mz + y * sin + z * cos];
}

/** Rotation qui annule l'inclinaison de la planche : une pièce ainsi tournée est droite dans la cabine. */
const UPRIGHT: Vec3 = [-DASH_TILT, 0, 0];

/**
 * Passe un point de la cabine dans le repère du tableau de bord (inverse de `DASH_MOUNT`),
 * pour décrire en coordonnées de cabine les pièces qui n'appartiennent pas à la planche.
 */
export function toDash([x, y, z]: Vec3): Vec3 {
  const [mx, my, mz] = DASH_MOUNT.position;
  const dy = y - my;
  const dz = z - mz;
  const cos = Math.cos(DASH_TILT);
  const sin = Math.sin(DASH_TILT);
  return [x - mx, dy * cos + dz * sin, -dy * sin + dz * cos];
}

const PANEL: PartMaterial = { color: '#3a352e', finish: 'matte' };
const TRIM: PartMaterial = { color: '#24211d', finish: 'matte' };
const FRAME: PartMaterial = { color: '#3a3631', finish: 'metal' };
const WALL: PartMaterial = { color: '#4a4136', finish: 'matte' };
const GLASS: PartMaterial = { color: '#c8dce8', finish: 'glass' };

/** Une pièce droite dans la cabine, placée en coordonnées de cabine. */
function upright(name: string, size: Vec3, cabinPosition: Vec3, material: PartMaterial, tilt = 0): PartSpec {
  return {
    name,
    shape: { kind: 'box', size },
    position: toDash(cabinPosition),
    rotation: [UPRIGHT[0] + tilt, 0, 0],
    material,
  };
}

/** Pare-brise : vitre inclinée vers l'avant, montants, traverse haute ; son bas repose sur la casquette. */
const WINDSHIELD_RAKE = 0.5;
const WINDSHIELD_HEIGHT = 0.62;
const WINDSHIELD_WIDTH = 1.9;
const WINDSHIELD_BASE: Vec3 = [0, 1.2, -0.95];
/** Un point du pare-brise à `along` mètres de sa base, le long de sa pente (vers le haut et vers le pilote). */
const windshieldAt = (along: number, x = 0): Vec3 => [
  x,
  WINDSHIELD_BASE[1] + along * Math.cos(WINDSHIELD_RAKE),
  WINDSHIELD_BASE[2] + along * Math.sin(WINDSHIELD_RAKE),
];

/** Une zone où poser instruments et écrans, dans le repère du tableau de bord (face à z = 0). */
export interface Surface {
  readonly x: readonly [min: number, max: number];
  readonly y: readonly [min: number, max: number];
}

/**
 * Profondeur de la face avant de la planche et de la console : 2 mm sous z = 0, pour qu'une face posée
 * à z = 0 (boîtier d'écran, plaque d'instrument) ne soit jamais coplanaire avec elle (scintillement).
 */
export const SURFACE_Z = -0.002;

/** La planche, et la console centrale sous elle (contrat de S027). */
export const SURFACES: Readonly<Record<'dash' | 'console', Surface>> = {
  dash: { x: [-0.8, 0.8], y: [-0.25, 0.25] },
  console: { x: [-0.35, 0.35], y: [-0.7, -0.25] },
};

export const CABIN: readonly InstrumentSpec[] = [
  {
    id: 'cabin-dash',
    label: 'Planche de bord',
    position: [0, 0, 0],
    parts: [
      // La face de la planche est juste sous z = 0 : ce qui s'y pose passe devant, sans scintiller.
      { name: 'panel', shape: { kind: 'box', size: [2.02, 0.62, 0.06] }, position: [0, 0, SURFACE_Z - 0.03], material: PANEL },
      // Rebord bas de la planche, interrompu par la console centrale.
      { name: 'lip-left', shape: { kind: 'box', size: [0.64, 0.03, 0.04] }, position: [-0.69, -0.31, 0.01], material: TRIM },
      { name: 'lip-right', shape: { kind: 'box', size: [0.64, 0.03, 0.04] }, position: [0.69, -0.31, 0.01], material: TRIM },
      // Casquette : l'auvent qui protège les cadrans du soleil, en surplomb vers le pilote.
      {
        name: 'glareshield',
        shape: { kind: 'box', size: [2.04, 0.03, 0.15] },
        position: [0, 0.29, 0.05],
        rotation: [0.12, 0, 0],
        material: TRIM,
      },
      { name: 'glareshield-edge', shape: { kind: 'box', size: [2.04, 0.04, 0.025] }, position: [0, 0.285, 0.12], material: TRIM },
    ],
  },
  {
    id: 'cabin-console',
    label: 'Console centrale',
    position: [0, 0, 0],
    // Prolonge la planche vers le bas, dans son plan : sa face est à `SURFACE_Z` comme celle de la planche.
    parts: [
      {
        name: 'console-face',
        shape: { kind: 'box', size: [0.76, 0.5, 0.06] },
        position: [0, -0.475, SURFACE_Z - 0.03],
        material: PANEL,
      },
      { name: 'console-body', shape: { kind: 'box', size: [0.8, 0.5, 0.36] }, position: [0, -0.475, -0.24], material: TRIM },
    ],
  },
  {
    id: 'cabin-frame',
    label: 'Pare-brise',
    position: [0, 0, 0],
    parts: [
      upright('glass', [WINDSHIELD_WIDTH, WINDSHIELD_HEIGHT, 0.008], windshieldAt(WINDSHIELD_HEIGHT / 2), GLASS, WINDSHIELD_RAKE),
      upright('sill', [WINDSHIELD_WIDTH + 0.1, 0.06, 0.08], windshieldAt(0), FRAME, WINDSHIELD_RAKE),
      upright('header', [WINDSHIELD_WIDTH + 0.1, 0.08, 0.1], windshieldAt(WINDSHIELD_HEIGHT), FRAME, WINDSHIELD_RAKE),
      upright('pillar-left', [0.05, WINDSHIELD_HEIGHT + 0.08, 0.07], windshieldAt(WINDSHIELD_HEIGHT / 2, -0.97), FRAME, WINDSHIELD_RAKE),
      upright('pillar-right', [0.05, WINDSHIELD_HEIGHT + 0.08, 0.07], windshieldAt(WINDSHIELD_HEIGHT / 2, 0.97), FRAME, WINDSHIELD_RAKE),
    ],
  },
  {
    id: 'cabin-shell',
    label: 'Habitacle',
    position: [0, 0, 0],
    parts: [
      upright('roof', [2.1, 0.05, 1.4], [0, 1.76, 0], WALL),
      // Portières : bas plein, vitre latérale au-dessus de la ceinture de caisse.
      upright('wall-left', [0.05, 1, 1.6], [-1.02, 0.7, -0.2], WALL),
      upright('wall-right', [0.05, 1, 1.6], [1.02, 0.7, -0.2], WALL),
      upright('window-left', [0.01, 0.56, 1.5], [-1.03, 1.48, -0.2], GLASS),
      upright('window-right', [0.01, 0.56, 1.5], [1.03, 1.48, -0.2], GLASS),
      upright('post-left', [0.05, 0.56, 0.08], [-1.02, 1.48, 0.45], FRAME),
      upright('post-right', [0.05, 0.56, 0.08], [1.02, 1.48, 0.45], FRAME),
      upright('floor', [2.1, 0.05, 1.6], [0, 0.3, -0.3], TRIM),
      // Tablier sous la planche : ferme le plancher, on ne voit pas le sable sous le véhicule.
      upright('footwell', [2.04, 0.5, 0.05], [0, 0.55, -0.92], TRIM),
    ],
  },
];
