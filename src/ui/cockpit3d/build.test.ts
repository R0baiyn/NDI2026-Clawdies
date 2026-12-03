import { Texture, type Mesh, type MeshStandardMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { buildInstrument, HIGHLIGHT_COLOR, shapeGeometry, type FacePainter } from './build';
import type { FaceMark, InstrumentSpec, PartShape } from './contract';

const dial: readonly FaceMark[] = [{ kind: 'text', text: '0', x: 0, y: 0, size: 0.2, color: '#fff' }];

/** Un compteur d'essai : boîtier, cadran imprimé, aiguille, voyant et bouton. */
const gauge: InstrumentSpec = {
  id: 'gauge',
  label: 'Compteur',
  position: [0.2, 0.1, 0],
  rotation: [0, 0.1, 0],
  parts: [
    { name: 'case', shape: { kind: 'ring', inner: 0.05, outer: 0.06, depth: 0.02 }, material: { color: '#333333', finish: 'metal' } },
    { name: 'dial', shape: { kind: 'disc', radius: 0.05 }, material: { color: '#111111', finish: 'matte', face: dial } },
    {
      name: 'needle',
      shape: { kind: 'cone', radius: 0.003, height: 0.04 },
      position: [0, 0, 0.01],
      material: { color: '#ff6a00', finish: 'matte' },
    },
    { name: 'lamp', shape: { kind: 'sphere', radius: 0.005 }, material: { color: '#ff2200', finish: 'lit' } },
    {
      name: 'button',
      shape: { kind: 'cylinder', radius: 0.01, depth: 0.01 },
      position: [0.05, -0.05, 0],
      material: { color: '#222222', finish: 'matte' },
      control: 'reset',
    },
    {
      name: 'label',
      shape: { kind: 'box', size: [0.08, 0.02, 0.004] },
      material: { color: '#000000', finish: 'matte', face: dial },
    },
    { name: 'glass', shape: { kind: 'disc', radius: 0.05 }, material: { color: '#ffffff', finish: 'glass' } },
  ],
};

function setup() {
  const textures: Texture[] = [];
  const paintFace = vi.fn<FacePainter>(() => {
    const texture = new Texture();
    textures.push(texture);
    return texture;
  });
  const built = buildInstrument(gauge, paintFace);
  const part = (name: string) => built.parts.get(name) as NonNullable<ReturnType<typeof built.parts.get>>;
  const material = (name: string) => part(name).materials[0] as MeshStandardMaterial;
  return { built, paintFace, textures, part, material };
}

describe('formes', () => {
  /** Étendue d'une géométrie sur un axe (0 = x, 1 = y, 2 = z). */
  function extent(shape: PartShape, axis: number): number {
    const values = shapeGeometry(shape).getAttribute('position')?.array ?? new Float32Array();
    const along = Array.from(values).filter((_, index) => index % 3 === axis);
    return Math.max(...along) - Math.min(...along);
  }

  it.each<[PartShape, number, number]>([
    [{ kind: 'cylinder', radius: 0.1, depth: 0.02 }, 2, 0.02],
    [{ kind: 'ring', inner: 0.08, outer: 0.1, depth: 0.03 }, 2, 0.03],
    [{ kind: 'disc', radius: 0.1 }, 2, 0],
    [{ kind: 'cone', radius: 0.01, height: 0.2 }, 1, 0.2],
    [{ kind: 'box', size: [0.3, 0.2, 0.1] }, 0, 0.3],
    [{ kind: 'sphere', radius: 0.1 }, 1, 0.2],
  ])('%o mesure %s sur son axe %i', (shape, axis, size) => {
    expect(extent(shape, axis)).toBeCloseTo(size, 5);
  });
});

describe('fabrication d’un instrument', () => {
  it('crée chaque pièce, nommée et rattachée à l’instrument, placée sur la planche', () => {
    const { built } = setup();
    expect([...built.parts.keys()]).toEqual(gauge.parts.map((part) => part.name));
    expect(built.root.children).toHaveLength(gauge.parts.length);
    expect(built.root.position).toMatchObject({ x: 0.2, y: 0.1, z: 0 });
    expect(built.root.rotation).toMatchObject({ y: 0.1 });
  });

  it('marque les pièces à commande pour la visée du clic', () => {
    const { part } = setup();
    expect(part('button').mesh.userData).toEqual({ instrument: 'gauge', part: 'button', control: 'reset' });
    expect(part('case').mesh.userData).toEqual({ instrument: 'gauge', part: 'case' });
  });

  it('imprime les faces : disque entier, boîte sur sa seule face avant', () => {
    const { paintFace, part, textures } = setup();
    expect(paintFace).toHaveBeenCalledWith(dial, '#111111', 1);
    expect(paintFace).toHaveBeenCalledWith(dial, '#000000', 4);
    expect((part('dial').materials[0] as MeshStandardMaterial).map).toBe(textures[0]);
    const label = part('label').mesh.material as MeshStandardMaterial[];
    expect(label).toHaveLength(6);
    expect(label[4]?.map).toBe(textures[1]);
    expect(label[0]?.map ?? null).toBeNull();
  });

  it('donne à chaque finition son aspect : verre transparent, voyant lumineux', () => {
    const { material } = setup();
    expect(material('glass').transparent).toBe(true);
    expect(material('glass').opacity).toBeLessThan(0.5);
    expect(material('lamp').emissiveIntensity).toBe(1);
    expect(material('needle').emissiveIntensity).toBe(0);
    expect(material('case').transparent).toBe(false);
  });
});

describe('pose', () => {
  it('déplace la bonne pièce et laisse les autres au repos', () => {
    const { built, part } = setup();
    built.pose({ needle: { rotation: [0, 0, -1.2] } });
    expect(part('needle').mesh.rotation).toMatchObject({ x: 0, y: 0, z: -1.2 });
    expect(part('needle').mesh.position).toMatchObject({ z: 0.01 });
    expect(part('button').mesh.position).toMatchObject({ x: 0.05, y: -0.05, z: 0 });
    built.pose({ button: { position: [0.05, -0.05, -0.004] } });
    expect(part('button').mesh.position).toMatchObject({ z: -0.004 });
    expect(part('needle').mesh.rotation).toMatchObject({ z: 0 });
  });

  it('allume, teinte et cache selon la pose', () => {
    const { built, part, material } = setup();
    built.pose({ lamp: { glow: 0 }, needle: { color: '#00ff00', glow: 0.5 }, glass: { hidden: true } });
    expect(material('lamp').emissiveIntensity).toBe(0);
    expect(material('needle').color.getHexString()).toBe('00ff00');
    expect(material('needle').emissiveIntensity).toBe(0.5);
    expect(part('glass').mesh.visible).toBe(false);
    built.pose({});
    expect(part('glass').mesh.visible).toBe(true);
    expect(material('lamp').emissiveIntensity).toBe(1);
  });

  it('laisse une face imprimée de sa propre couleur', () => {
    const { material } = setup();
    expect(material('dial').color.getHexString()).toBe('ffffff');
    expect(material('case').color.getHexString()).toBe('333333');
  });
});

describe('mise en avant', () => {
  const glowing = (material: MeshStandardMaterial) =>
    material.emissiveIntensity > 0 && `#${material.emissive.getHexString()}` === HIGHLIGHT_COLOR;

  it('éclaire tout l’instrument, une seule commande, puis plus rien', () => {
    const { built, material } = setup();
    built.highlight({});
    expect(glowing(material('case'))).toBe(true);
    expect(glowing(material('button'))).toBe(true);
    built.highlight({ control: 'reset' });
    expect(glowing(material('case'))).toBe(false);
    expect(glowing(material('button'))).toBe(true);
    built.highlight(null);
    expect(glowing(material('button'))).toBe(false);
  });

  it('survit à une nouvelle pose', () => {
    const { built, material } = setup();
    built.highlight({ control: 'reset' });
    built.pose({ button: { position: [0, 0, 0] } });
    expect(glowing(material('button'))).toBe(true);
  });
});

describe('libération', () => {
  it('libère géométries, matières et textures', () => {
    const { built, part, textures } = setup();
    const mesh = part('label').mesh as Mesh;
    const geometry = vi.spyOn(mesh.geometry, 'dispose');
    const materials = part('label').materials.map((material) => vi.spyOn(material, 'dispose'));
    const texture = vi.spyOn(textures[0] as Texture, 'dispose');
    built.dispose();
    expect(geometry).toHaveBeenCalled();
    for (const spy of materials) expect(spy).toHaveBeenCalled();
    expect(texture).toHaveBeenCalled();
  });
});
