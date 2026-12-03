/**
 * Briques communes des instruments 3D : couleurs, repère des pièces, pivots et emprise.
 * Données et calculs purs, sans three ni DOM (contrat : `../contract.d.ts`).
 *
 * Conventions : `z` vers le pilote, face avant d'un instrument à `z = 0`, angles en radians.
 * Un angle de cadran se compte depuis le haut, dans le sens horaire ; une rotation `z` de
 * three est antihoraire, d'où le signe moins dans `swing`.
 */
import type { InstrumentSpec, PartShape, Vec3 } from '../contract';

export const COLORS = {
  case: '#1a1816',
  metal: '#a39a8c',
  steel: '#6d675f',
  face: '#161310',
  print: '#ece3cf',
  needle: '#ff8a3d',
  glass: '#cfe6f0',
  ok: '#5fae4f',
  warn: '#e0a030',
  danger: '#d4503f',
  dark: '#2a2520',
} as const;

/** Couleur de chaque zone d'un cadran (même vocabulaire que `Tone` de S025). */
export const TONE_COLORS: Readonly<Record<'ok' | 'warn' | 'danger', string>> = {
  ok: COLORS.ok,
  warn: COLORS.warn,
  danger: COLORS.danger,
};

export const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/** `value` ramené dans `[min, max]` ; une valeur non finie tombe sur `min`. */
export const clampTo = (value: number, min: number, max: number): number =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

/** Point sur un cercle de `radius`, à `angle` depuis le haut, sens horaire. */
export const onCircle = (angle: number, radius: number): readonly [x: number, y: number] => [
  Math.sin(angle) * radius,
  Math.cos(angle) * radius,
];

/**
 * Pièce longue qui tourne autour d'un pivot (aiguille, repère de bouton) : le contrat ne connaît
 * que la position et la rotation du centre de la pièce, on déplace donc le centre avec l'angle.
 * `offset` va du pivot au centre de la pièce, le long de sa direction.
 */
export function swing(pivot: Vec3, angle: number, offset: number): { position: Vec3; rotation: Vec3 } {
  const [x, y] = onCircle(angle, offset);
  return { position: [pivot[0] + x, pivot[1] + y, pivot[2]], rotation: [0, 0, -angle] };
}

/**
 * Pièce plate articulée par son bord haut (capot, volet) : `drop` va de la charnière au centre
 * de la pièce fermée ; un `angle` négatif la relève vers le pilote.
 */
export function flap(hinge: Vec3, drop: number, angle: number): { position: Vec3; rotation: Vec3 } {
  return {
    position: [hinge[0], hinge[1] - drop * Math.cos(angle), hinge[2] - drop * Math.sin(angle)],
    rotation: [angle, 0, 0],
  };
}

/** Pièce longue sur l'axe `z`, articulée en bas (levier d'interrupteur) : `angle` positif l'abaisse. */
export function lever(pivot: Vec3, length: number, angle: number): { position: Vec3; rotation: Vec3 } {
  return {
    position: [pivot[0], pivot[1] - (length / 2) * Math.sin(angle), pivot[2] + (length / 2) * Math.cos(angle)],
    rotation: [angle, 0, 0],
  };
}

export interface Bounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/**
 * Demi-largeur et demi-hauteur d'une forme vue de face (l'axe `z` vers le pilote). Une boîte
 * inclinée autour de `x` (capot, levier) montre une hauteur réduite, puis la rotation `z` s'applique.
 */
export function halfExtent(shape: PartShape, rotation: Vec3 = [0, 0, 0]): readonly [number, number] {
  switch (shape.kind) {
    case 'box': {
      const [width, boxHeight, depth] = shape.size;
      const tilt = Math.abs(rotation[0]);
      const height = boxHeight * Math.abs(Math.cos(tilt)) + depth * Math.abs(Math.sin(tilt));
      const cos = Math.abs(Math.cos(rotation[2]));
      const sin = Math.abs(Math.sin(rotation[2]));
      return [(width * cos + height * sin) / 2, (width * sin + height * cos) / 2];
    }
    case 'ring':
      return [shape.outer, shape.outer];
    case 'cylinder':
    case 'disc':
    case 'sphere':
    case 'cone':
      return [shape.radius, shape.radius];
  }
}

/** Emprise d'un instrument sur la planche, au repos et sans rotation de l'instrument. */
export function specBounds(spec: InstrumentSpec): Bounds {
  const [ox, oy] = spec.position;
  const boxes = spec.parts.map((part) => {
    const [px, py] = part.position ?? [0, 0, 0];
    const [hx, hy] = halfExtent(part.shape, part.rotation);
    return { minX: ox + px - hx, maxX: ox + px + hx, minY: oy + py - hy, maxY: oy + py + hy };
  });
  return {
    minX: Math.min(...boxes.map((box) => box.minX)),
    minY: Math.min(...boxes.map((box) => box.minY)),
    maxX: Math.max(...boxes.map((box) => box.maxX)),
    maxY: Math.max(...boxes.map((box) => box.maxY)),
  };
}

/** Emprise d'un écran de texte sur la planche. */
export function slotBounds(position: Vec3, size: readonly [number, number]): Bounds {
  return {
    minX: position[0] - size[0] / 2,
    maxX: position[0] + size[0] / 2,
    minY: position[1] - size[1] / 2,
    maxY: position[1] + size[1] / 2,
  };
}

/** Vrai si les deux emprises se recouvrent (des bords qui se touchent ne comptent pas). */
export const overlaps = (a: Bounds, b: Bounds): boolean =>
  a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;

/** Vrai si `inner` tient dans `outer`. */
export const isInside = (inner: Bounds, outer: Bounds): boolean =>
  inner.minX >= outer.minX && inner.maxX <= outer.maxX && inner.minY >= outer.minY && inner.maxY <= outer.maxY;
