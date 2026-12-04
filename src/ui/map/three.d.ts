/**
 * Types du seul sous-ensemble de `three` utilisé par la carte (`map/scene.ts`) et le décor du poste
 * de pilotage, retiré par D-035 : le paquet ne fournit pas ses types et `@types/three`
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
    readonly scale: { set(x: number, y: number, z: number): void };
    readonly matrixWorld: Matrix4;
    parent: Object3D | null;
    userData: Record<string, unknown>;
    add(...objects: Object3D[]): this;
    remove(...objects: Object3D[]): this;
    lookAt(x: number, y: number, z: number): void;
    updateMatrixWorld(force?: boolean): void;
    getWorldPosition(target: Vector3): Vector3;
  }

  export class Group extends Object3D {}

  export class Matrix4 {
    readonly elements: number[];
    makeScale(x: number, y: number, z: number): this;
    setPosition(x: number, y: number, z: number): this;
  }

  export class Vector2 {
    constructor(x?: number, y?: number);
    x: number;
    y: number;
    set(x: number, y: number): this;
  }

  export class Vector3 {
    constructor(x?: number, y?: number, z?: number);
    x: number;
    y: number;
    z: number;
    set(x: number, y: number, z: number): this;
    applyMatrix4(matrix: Matrix4): this;
    project(camera: PerspectiveCamera): this;
    clone(): Vector3;
    distanceTo(other: Vector3): number;
  }

  export interface Intersection {
    readonly object: Object3D;
    readonly distance: number;
    /** Coordonnées de texture du point touché (0 à 1, `v` vers le haut). */
    readonly uv?: Vector2;
  }

  export class Raycaster {
    setFromCamera(coords: Vector2, camera: PerspectiveCamera): void;
    intersectObjects(objects: Object3D[], recursive?: boolean): Intersection[];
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
    fov: number;
    readonly matrixWorldInverse: Matrix4;
    readonly projectionMatrix: Matrix4;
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
    rotateX(angle: number): this;
    dispose(): void;
  }

  export class SphereGeometry extends BufferGeometry {
    constructor(radius: number, widthSegments: number, heightSegments: number);
  }

  export class BoxGeometry extends BufferGeometry {
    constructor(width: number, height: number, depth: number);
  }

  export class CylinderGeometry extends BufferGeometry {
    constructor(radiusTop: number, radiusBottom: number, height: number, radialSegments: number);
  }

  export class ConeGeometry extends BufferGeometry {
    constructor(radius: number, height: number, radialSegments: number);
  }

  export class CircleGeometry extends BufferGeometry {
    constructor(radius: number, segments: number);
  }

  export class LatheGeometry extends BufferGeometry {
    constructor(points: Vector2[], segments: number);
  }

  export class PlaneGeometry extends BufferGeometry {
    constructor(width: number, height: number);
  }

  export class Texture {
    colorSpace: string;
    needsUpdate: boolean;
    dispose(): void;
  }

  export class CanvasTexture extends Texture {
    constructor(canvas: HTMLCanvasElement);
  }

  export const SRGBColorSpace: string;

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
    map?: Texture;
  }

  export class Material {
    opacity: number;
    transparent: boolean;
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

  export class MeshStandardMaterial extends Material {
    constructor(parameters: MaterialParameters & { roughness?: number; metalness?: number });
    readonly color: Color;
    readonly emissive: Color;
    emissiveIntensity: number;
    map: Texture | null;
    emissiveMap: Texture | null;
  }

  export class ShaderMaterial extends Material {
    constructor(
      parameters: MaterialParameters & {
        uniforms: Record<string, { value: unknown }>;
        vertexShader: string;
        fragmentShader: string;
      },
    );
    readonly uniforms: Record<string, { value: unknown }>;
  }

  export class PointsMaterial extends Material {
    constructor(parameters: MaterialParameters);
  }

  export class InstancedMesh extends Object3D {
    constructor(geometry: BufferGeometry, material: Material, count: number);
    readonly geometry: BufferGeometry;
    readonly count: number;
    readonly instanceMatrix: BufferAttribute & { needsUpdate: boolean };
    setMatrixAt(index: number, matrix: Matrix4): void;
    getMatrixAt(index: number, matrix: Matrix4): void;
  }

  export class Mesh extends Object3D {
    constructor(geometry: BufferGeometry, material: Material | Material[]);
    readonly geometry: BufferGeometry;
    readonly material: Material | Material[];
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

  export class HemisphereLight extends Light {
    constructor(sky: Color, ground: Color, intensity: number);
    readonly groundColor: Color;
  }

  export class WebGLRenderer {
    constructor(parameters: { canvas: HTMLCanvasElement; antialias?: boolean });
    setPixelRatio(ratio: number): void;
    setSize(width: number, height: number, updateStyle?: boolean): void;
    render(scene: Scene, camera: PerspectiveCamera): void;
    dispose(): void;
  }
}
