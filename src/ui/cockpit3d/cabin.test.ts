import { describe, expect, it } from 'vitest';
import { CABIN, DASH_MOUNT, DASH_TILT, EYE, HOME_TARGET, toDash } from './cabin';
import type { Vec3 } from './contract';

/** Pose un point du tableau de bord dans la cabine (ce que fera la scène avec `DASH_MOUNT`). */
function toCabin([x, y, z]: Vec3): Vec3 {
  const [mx, my, mz] = DASH_MOUNT.position;
  const cos = Math.cos(DASH_TILT);
  const sin = Math.sin(DASH_TILT);
  return [x + mx, my + y * cos - z * sin, mz + y * sin + z * cos];
}

describe('cabine', () => {
  it('passe de la cabine au tableau de bord et retour sans perte', () => {
    for (const point of [EYE, HOME_TARGET, [0.4, 1.7, -0.6] as Vec3]) {
      toCabin(toDash(point)).forEach((value, axis) => expect(value).toBeCloseTo(point[axis] as number, 10));
    }
    expect(toDash(DASH_MOUNT.position)).toEqual([0, 0, 0]);
  });

  it('nomme chaque pièce une seule fois par ensemble, sans commande', () => {
    for (const piece of CABIN) {
      const names = piece.parts.map((part) => part.name);
      expect(new Set(names).size).toBe(names.length);
      expect(piece.parts.every((part) => part.control === undefined)).toBe(true);
    }
    expect(new Set(CABIN.map((piece) => piece.id)).size).toBe(CABIN.length);
  });

  it('incline la planche vers le pilote : sa face regarde vers ses yeux, au-dessus du centre', () => {
    const normal = toCabin([0, 0, 1]).map((value, axis) => value - (DASH_MOUNT.position[axis] as number));
    expect(normal[1]).toBeGreaterThan(0);
    expect(normal[2]).toBeGreaterThan(0);
    expect(EYE[1]).toBeGreaterThan(DASH_MOUNT.position[1]);
  });

  it('pose les pièces droites de la cabine debout, avec la seule pente voulue', () => {
    const shell = CABIN.find((piece) => piece.id === 'cabin-shell');
    for (const part of shell?.parts ?? []) expect(part.rotation?.[0]).toBeCloseTo(-DASH_TILT, 10);
    const glass = CABIN.flatMap((piece) => piece.parts).find((part) => part.name === 'glass');
    expect(glass?.material.finish).toBe('glass');
    // Le pare-brise penche vers le pilote : son haut est plus près de lui que son bas.
    expect((glass?.rotation?.[0] ?? 0) + DASH_TILT).toBeGreaterThan(0);
  });

  it('laisse l’œil hors de toute pièce de la cabine', () => {
    const eye = toDash(EYE);
    for (const part of CABIN.flatMap((piece) => piece.parts)) {
      if (part.shape.kind !== 'box') continue;
      // L'œil dans le repère de la pièce (les pièces de la cabine ne tournent qu'autour de x).
      const [cx, cy, cz] = part.position ?? [0, 0, 0];
      const angle = -(part.rotation?.[0] ?? 0);
      const [dx, dy, dz] = [eye[0] - cx, eye[1] - cy, eye[2] - cz];
      const local = [dx, dy * Math.cos(angle) - dz * Math.sin(angle), dy * Math.sin(angle) + dz * Math.cos(angle)];
      const size = part.shape.size;
      expect(local.some((value, axis) => Math.abs(value) > (size[axis] as number) / 2)).toBe(true);
    }
  });
});
