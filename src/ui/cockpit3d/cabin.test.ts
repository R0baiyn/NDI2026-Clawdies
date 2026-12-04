import { describe, expect, it } from 'vitest';
import { CABIN, DASH_MOUNT, DASH_TILT, EYE, fromDash as toCabin, HOME_TARGET, SURFACE_Z, SURFACES, toDash } from './cabin';
import type { PartShape } from './contract';
import { DISPLAYS, INSTRUMENTS } from './panel';
import type { Vec3 } from './contract';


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

  it.each([
    ['dash', 'panel'],
    ['console', 'console-face'],
  ] as const)('offre la surface %s : la face de « %s » la couvre, 2 mm sous z = 0', (surface, name) => {
    const part = CABIN.flatMap((piece) => piece.parts).find((candidate) => candidate.name === name);
    if (part?.shape.kind !== 'box') throw new Error('boîte attendue');
    const [cx, cy, cz] = part.position ?? [0, 0, 0];
    const [width, height, depth] = part.shape.size;
    const { x, y } = SURFACES[surface];
    expect(cx - width / 2).toBeLessThanOrEqual(x[0]);
    expect(cx + width / 2).toBeGreaterThanOrEqual(x[1]);
    expect(cy - height / 2).toBeLessThanOrEqual(y[0]);
    expect(cy + height / 2).toBeGreaterThanOrEqual(y[1]);
    // Pas à z = 0 : ce qui s'y pose serait coplanaire et scintillerait (constat de relecture S026).
    expect(cz + depth / 2).toBeCloseTo(SURFACE_Z, 10);
    expect(SURFACE_Z).toBeCloseTo(-0.002, 10);
    expect(part.rotation ?? [0, 0, 0]).toEqual([0, 0, 0]);
  });

  it('ne pose rien devant les surfaces : seule la casquette dépasse, au-dessus de la planche', () => {
    const dash = CABIN.find((piece) => piece.id === 'cabin-dash');
    for (const part of dash?.parts ?? []) {
      if (part.shape.kind !== 'box' || (part.position?.[2] ?? 0) <= 0) continue;
      const [cx, cy] = part.position ?? [0, 0, 0];
      const [width, height] = part.shape.size;
      const overSurface = (surface: (typeof SURFACES)[keyof typeof SURFACES]) =>
        cx - width / 2 < surface.x[1] &&
        cx + width / 2 > surface.x[0] &&
        cy - height / 2 < surface.y[1] &&
        cy + height / 2 > surface.y[0];
      expect(overSurface(SURFACES.dash) || overSurface(SURFACES.console)).toBe(false);
    }
  });

  /** Demi-épaisseur d'une forme le long de `z` (son axe pour un cylindre, un anneau ou un disque). */
  const halfDepth = (shape: PartShape): number => {
    if (shape.kind === 'box') return shape.size[2] / 2;
    if (shape.kind === 'cylinder' || shape.kind === 'ring') return shape.depth / 2;
    if (shape.kind === 'disc') return 0;
    return shape.radius;
  };
  const flat = (rotation: readonly number[] | undefined) => (rotation?.[0] ?? 0) === 0 && (rotation?.[1] ?? 0) === 0;

  it('ne laisse aucune face avant d’écran ou d’instrument coplanaire avec la planche ou la console', () => {
    const fronts = [
      // Le boîtier d'un écran a sa face avant à la profondeur de son emplacement (`stage.ts`).
      ...DISPLAYS.filter((slot) => flat(slot.rotation)).map((slot) => ({ name: slot.id, z: slot.position[2] })),
      ...INSTRUMENTS.flatMap(({ spec }) =>
        flat(spec.rotation)
          ? spec.parts
              .filter((part) => flat(part.rotation))
              .map((part) => ({
                name: `${spec.id}.${part.name}`,
                z: spec.position[2] + (part.position?.[2] ?? 0) + halfDepth(part.shape),
              }))
          : [],
      ),
    ];
    expect(fronts.length).toBeGreaterThan(DISPLAYS.length);
    const coplanar = fronts.filter(({ z }) => Math.abs(z - SURFACE_Z) < 0.001).map(({ name }) => name);
    expect(coplanar).toEqual([]);
  });
});
