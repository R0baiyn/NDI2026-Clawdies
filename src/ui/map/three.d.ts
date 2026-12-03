/**
 * Types du seul sous-ensemble de `three` utilisé par la carte (`map/scene.ts`) et le décor du poste
 * de pilotage (`cockpit/scenery.ts`) : le paquet ne fournit pas ses types et `@types/three`
 * serait une dépendance de plus (D-025).
 */
declare module 'three' {
  export class Color {
    constructor(color?: string);
    /** Composantes dans l'espace de travail de `three` (linéaire), de 0 à 1. */
    r: number;
    g: number;
    b: number;
    set(color: string): this;
    getHexString(): string;
  }

  export class Object3D {
    readonly children: Object3D[];
    renderOrder: number;
    visible: boolean;
    readonly position: {
      set(x: number, y: number, z: number): void;
      x: number;
      y: number;
      z: number;
    };
    readonly rotation: {
      set(x: number, y: number, z: number): void;
      x: number;
      y: number;
      z: number;
    };
    add(...objects: Object3D[]): this;
    lookAt(x: number, y: number, z: number): void;
  }

  export class Fog {
    constructor(color: string, near: number, far: number);
    readonly color: Color;
  }

  export class Scene extends Object3D {
    background: Color | null;
    fog: Fog | null;
  }

  export class PerspectiveCamera extends Object3D {
    constructor(fov: number, aspect: number, near: number, far: number);
    aspect: number;
    updateProjectionMatrix(): void;
  }

  export class BufferAttribute {
    readonly count: number;
    readonly array: Float32Array;
    needsUpdate: boolean;
  }

  export class Float32BufferAttribute extends BufferAttribute {
    constructor(array: readonly number[] | Float32Array, itemSize: number);
  }

  export class BufferGeometry {
    setAttribute(name: string, attribute: BufferAttribute): this;
    getAttribute(name: string): BufferAttribute | undefined;
    setIndex(indices: readonly number[]): this;
    computeVertexNormals(): void;
    dispose(): void;
  }

  export class SphereGeometry extends BufferGeometry {
    constructor(radius: number, widthSegments: number, heightSegments: number);
  }

  export class BoxGeometry extends BufferGeometry {
    constructor(width: number, height: number, depth: number);
  }

  export const BackSide: number;

  export interface MaterialParameters {
    color?: Color;
    flatShading?: boolean;
    depthTest?: boolean;
    depthWrite?: boolean;
    fog?: boolean;
    side?: number;
    transparent?: boolean;
    opacity?: number;
    vertexColors?: boolean;
    size?: number;
    sizeAttenuation?: boolean;
  }

  export class Material {
    opacity: number;
    dispose(): void;
  }

  export class MeshLambertMaterial extends Material {
    constructor(parameters: MaterialParameters);
    readonly color: Color;
  }

  export class MeshBasicMaterial extends Material {
    constructor(parameters: MaterialParameters);
    readonly color: Color;
  }

  export class LineBasicMaterial extends Material {
    constructor(parameters: MaterialParameters);
  }

  export class PointsMaterial extends Material {
    constructor(parameters: MaterialParameters);
  }

  export class Mesh extends Object3D {
    constructor(geometry: BufferGeometry, material: Material);
    readonly geometry: BufferGeometry;
    readonly material: Material;
  }

  export class Points extends Object3D {
    constructor(geometry: BufferGeometry, material: Material);
    readonly geometry: BufferGeometry;
    readonly material: Material;
  }

  export class Line extends Object3D {
    constructor(geometry: BufferGeometry, material: Material);
    readonly geometry: BufferGeometry;
    readonly material: Material;
  }

  export class Light extends Object3D {
    readonly color: Color;
    intensity: number;
  }

  export class AmbientLight extends Light {
    constructor(color: Color, intensity: number);
  }

  export class DirectionalLight extends Light {
    constructor(color: Color, intensity: number);
  }

  export class WebGLRenderer {
    constructor(parameters: { canvas: HTMLCanvasElement; antialias?: boolean });
    setPixelRatio(ratio: number): void;
    setSize(width: number, height: number, updateStyle?: boolean): void;
    render(scene: Scene, camera: PerspectiveCamera): void;
    dispose(): void;
  }
}
