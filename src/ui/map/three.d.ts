/**
 * Types du seul sous-ensemble de `three` utilisé par la carte (`scene.ts`) :
 * le paquet ne fournit pas ses types et `@types/three` serait une dépendance de plus.
 */
declare module 'three' {
  export class Color {
    constructor(color: string);
    getHexString(): string;
  }

  export class Object3D {
    readonly children: Object3D[];
    renderOrder: number;
    readonly position: { set(x: number, y: number, z: number): void; x: number; y: number; z: number };
    add(...objects: Object3D[]): this;
    lookAt(x: number, y: number, z: number): void;
  }

  export class Scene extends Object3D {
    background: Color | null;
  }

  export class PerspectiveCamera extends Object3D {
    constructor(fov: number, aspect: number, near: number, far: number);
    aspect: number;
    updateProjectionMatrix(): void;
  }

  export class BufferAttribute {
    readonly count: number;
  }

  export class Float32BufferAttribute extends BufferAttribute {
    constructor(array: readonly number[], itemSize: number);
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

  export class Material {
    dispose(): void;
  }

  export class MeshLambertMaterial extends Material {
    constructor(parameters: { color: Color; flatShading?: boolean });
  }

  export class MeshBasicMaterial extends Material {
    constructor(parameters: { color: Color });
  }

  export class LineBasicMaterial extends Material {
    constructor(parameters: { color: Color; depthTest?: boolean });
  }

  export class Mesh extends Object3D {
    constructor(geometry: BufferGeometry, material: Material);
    readonly geometry: BufferGeometry;
    readonly material: Material;
  }

  export class Line extends Object3D {
    constructor(geometry: BufferGeometry, material: Material);
    readonly geometry: BufferGeometry;
    readonly material: Material;
  }

  export class AmbientLight extends Object3D {
    constructor(color: Color, intensity: number);
  }

  export class DirectionalLight extends Object3D {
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
