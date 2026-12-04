/**
 * Fabrique les objets `three` d'un instrument (ou d'une pièce de cabine) décrit par le contrat,
 * puis applique ses poses et sa mise en avant. Les objets `three` se construisent sans WebGL :
 * seul le dessin des faces imprimées a besoin d'un canevas, il est donc injecté (`FacePainter`).
 */
import {
  BoxGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector2,
  type BufferGeometry,
  type Texture,
} from 'three';
import type { FaceMark, InstrumentPose, InstrumentSpec, PartMaterial, PartPose, PartShape, PartSpec, Vec3 } from './contract';

/** Dessine une face imprimée et la rend en texture ; `aspect` = largeur / hauteur de la face. */
export type FacePainter = (marks: readonly FaceMark[], background: string, aspect: number) => Texture;

/** Ce qu'une pièce cliquée dit à la scène (porté par `userData` du maillage). */
export interface PartTag {
  readonly instrument: string;
  readonly part: string;
  readonly control?: string;
}

export interface BuiltPart {
  readonly spec: PartSpec;
  readonly mesh: Mesh;
  /** Ses matières : une seule, ou la face imprimée d'une boîte suivie de ses côtés nus. */
  readonly materials: readonly MeshStandardMaterial[];
}

export interface BuiltInstrument {
  readonly spec: InstrumentSpec;
  readonly root: Group;
  readonly parts: ReadonlyMap<string, BuiltPart>;
  /** Pose les pièces : une pièce absente de la pose revient au repos. */
  pose(pose: InstrumentPose): void;
  /** Met en avant tout l'instrument, une seule commande (`control`), ou rien (`null`). */
  highlight(target: { readonly control?: string } | null): void;
  dispose(): void;
}

/** Teinte de la mise en avant (survol, focus clavier) : un ambre chaud, lisible de jour comme de nuit. */
export const HIGHLIGHT_COLOR = '#ffb03a';
const HIGHLIGHT_GLOW = 0.45;
const ROUND_SEGMENTS = 48;
/** Rotation qui couche sur `z` l'axe `y` des formes de révolution de `three`. */
const AXIS_TO_Z = Math.PI / 2;

const FINISHES: Readonly<Record<PartMaterial['finish'], { roughness: number; metalness: number; opacity: number }>> = {
  matte: { roughness: 0.85, metalness: 0, opacity: 1 },
  metal: { roughness: 0.38, metalness: 0.55, opacity: 1 },
  glass: { roughness: 0.05, metalness: 0, opacity: 0.16 },
  lit: { roughness: 0.5, metalness: 0, opacity: 1 },
};

/** La géométrie d'une forme du contrat ; cylindre et anneau ont leur axe sur `z`, le cône sur `y`. */
export function shapeGeometry(shape: PartShape): BufferGeometry {
  switch (shape.kind) {
    case 'box':
      return new BoxGeometry(...shape.size);
    case 'cylinder':
      return new CylinderGeometry(shape.radius, shape.radius, shape.depth, ROUND_SEGMENTS).rotateX(AXIS_TO_Z);
    case 'ring': {
      const half = shape.depth / 2;
      const profile = [
        new Vector2(shape.inner, -half),
        new Vector2(shape.outer, -half),
        new Vector2(shape.outer, half),
        new Vector2(shape.inner, half),
        new Vector2(shape.inner, -half),
      ];
      return new LatheGeometry(profile, ROUND_SEGMENTS).rotateX(AXIS_TO_Z);
    }
    case 'disc':
      return new CircleGeometry(shape.radius, ROUND_SEGMENTS);
    case 'sphere':
      return new SphereGeometry(shape.radius, 24, 16);
    case 'cone':
      return new ConeGeometry(shape.radius, shape.height, 24);
  }
}

/** Rapport largeur / hauteur de la face avant d'une forme (1 pour un disque). */
function faceAspect(shape: PartShape): number {
  return shape.kind === 'box' ? shape.size[0] / shape.size[1] : 1;
}

function createMaterial({ finish }: PartMaterial): MeshStandardMaterial {
  const { roughness, metalness, opacity } = FINISHES[finish];
  const glass = finish === 'glass';
  return new MeshStandardMaterial({ roughness, metalness, opacity, transparent: glass, depthWrite: !glass });
}

/** Couleur, lueur et mise en avant d'une pièce, d'après sa pose courante. */
function paint(part: BuiltPart, pose: PartPose | undefined, highlighted: boolean): void {
  const { material: spec } = part.spec;
  const color = pose?.color ?? spec.color;
  const lit = spec.finish === 'lit';
  const glow = pose?.glow ?? (lit ? 1 : 0);
  for (const material of part.materials) {
    // Une face imprimée porte sa propre couleur de fond : la matière ne la teinte pas.
    material.color.set(material.map && pose?.color === undefined ? '#ffffff' : color);
    material.emissive.set(highlighted ? HIGHLIGHT_COLOR : color);
    material.emissiveIntensity = Math.max(glow, highlighted ? HIGHLIGHT_GLOW : 0);
  }
}

function place(mesh: Mesh, position: Vec3 | undefined, rotation: Vec3 | undefined): void {
  mesh.position.set(...(position ?? [0, 0, 0]));
  mesh.rotation.set(...(rotation ?? [0, 0, 0]));
}

function buildPart(instrument: string, spec: PartSpec, paintFace: FacePainter, textures: Texture[]): BuiltPart {
  const geometry = shapeGeometry(spec.shape);
  const material = createMaterial(spec.material);
  if (spec.material.face) {
    const texture = paintFace(spec.material.face, spec.material.color, faceAspect(spec.shape));
    textures.push(texture);
    material.map = texture;
    material.emissiveMap = texture;
  }
  // Une boîte imprimée ne l'est que sur sa face avant (+z, la 5e) : les autres gardent la matière nue.
  const faced = spec.material.face !== undefined && spec.shape.kind === 'box';
  const sides = faced ? createMaterial(spec.material) : null;
  const mesh = new Mesh(geometry, sides ? [sides, sides, sides, sides, material, sides] : material);
  const tag: PartTag = { instrument, part: spec.name, ...(spec.control ? { control: spec.control } : {}) };
  mesh.userData = { ...tag };
  return { spec, mesh, materials: sides ? [material, sides] : [material] };
}

export function buildInstrument(spec: InstrumentSpec, paintFace: FacePainter): BuiltInstrument {
  const root = new Group();
  root.position.set(...spec.position);
  root.rotation.set(...(spec.rotation ?? [0, 0, 0]));
  const textures: Texture[] = [];
  const parts = new Map(spec.parts.map((part) => [part.name, buildPart(spec.id, part, paintFace, textures)]));
  for (const part of parts.values()) root.add(part.mesh);

  let current: InstrumentPose = {};
  let highlighted: { readonly control?: string } | null = null;
  const isHighlighted = (part: BuiltPart): boolean =>
    highlighted !== null && (highlighted.control === undefined || highlighted.control === part.spec.control);
  const refresh = (): void => {
    for (const part of parts.values()) {
      const pose = current[part.spec.name];
      place(part.mesh, pose?.position ?? part.spec.position, pose?.rotation ?? part.spec.rotation);
      part.mesh.visible = pose?.hidden !== true;
      paint(part, pose, isHighlighted(part));
    }
  };
  refresh();

  return {
    spec,
    root,
    parts,
    pose(pose) {
      current = pose;
      refresh();
    },
    highlight(target) {
      highlighted = target;
      refresh();
    },
    dispose() {
      for (const { mesh, materials } of parts.values()) {
        mesh.geometry.dispose();
        for (const material of materials) material.dispose();
      }
      for (const texture of textures) texture.dispose();
    },
  };
}
