/**
 * Adaptateur `three` de la carte : il assemble seulement (relief en voxels, trace, position).
 * Tous les calculs viennent de `terrain.ts`. Chargé à la demande par l'écran Carte,
 * pour que `three` ne pèse pas sur le premier affichage. Rendu sur demande, sans boucle.
 */
import {
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Matrix4,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  WebGLRenderer,
  type Material,
} from 'three';
import type { CameraPose } from './terrain';

/** Ce que la carte attend d'un moteur de rendu : remplaçable par un double dans les tests. */
export interface MapRenderer {
  setSize(width: number, height: number, updateStyle?: boolean): void;
  render(scene: Scene, camera: PerspectiveCamera): void;
  dispose(): void;
}

export type RendererFactory = (canvas: HTMLCanvasElement) => MapRenderer;

export interface MapSceneData {
  /** Colonnes de voxels du relief (x, hauteur, z à plat) et côté d'un voxel. */
  readonly voxels: readonly number[];
  readonly voxelSize: number;
  /** Sommets de la trace, à plat. */
  readonly path: readonly number[];
  readonly camera: CameraPose;
  /** Couleurs CSS : sable, trace, position, ciel. */
  readonly colors: { readonly ground: string; readonly path: string; readonly marker: string; readonly sky: string };
}

export interface MapView {
  setPosition(x: number, y: number, z: number): void;
  /** Place la caméra : la carte suit la position en mode simulation. */
  setCamera(pose: CameraPose): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

const MARKER_RADIUS = 0.07;

export const webglRenderer: RendererFactory = (canvas) => {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(globalThis.devicePixelRatio);
  return renderer;
};

function geometry(vertices: readonly number[]): BufferGeometry {
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(vertices, 3));
}

export function createMapView(
  canvas: HTMLCanvasElement,
  data: MapSceneData,
  createRenderer: RendererFactory = webglRenderer,
): MapView {
  const renderer = createRenderer(canvas);
  const scene = new Scene();
  scene.background = new Color(data.colors.sky);

  const ground = new BoxGeometry(1, 1, 1);
  const path = geometry(data.path);
  const markerShape = new SphereGeometry(MARKER_RADIUS, 16, 12);
  const materials: Material[] = [
    new MeshLambertMaterial({ color: new Color(data.colors.ground), flatShading: true }),
    new LineBasicMaterial({ color: new Color(data.colors.path), depthTest: false }),
    new MeshBasicMaterial({ color: new Color(data.colors.marker) }),
  ];
  const [groundMaterial, pathMaterial, markerMaterial] = materials as [Material, Material, Material];
  const marker = new Mesh(markerShape, markerMaterial);
  const columns = data.voxels.length / 3;
  const relief = new InstancedMesh(ground, groundMaterial, columns);
  const matrix = new Matrix4();
  for (let index = 0; index < columns; index++) {
    const [x, height, z] = data.voxels.slice(index * 3, index * 3 + 3) as [number, number, number];
    relief.setMatrixAt(index, matrix.makeScale(data.voxelSize, height, data.voxelSize).setPosition(x, height / 2, z));
  }
  relief.instanceMatrix.needsUpdate = true;

  // Soleil rasant de l'ouest : les faces des dunes se lisent par leurs ombres.
  const sun = new DirectionalLight(new Color('#ffffff'), 2.2);
  sun.position.set(-6, 3, 1);
  // La trace reste visible même derrière une crête : on lit le parcours avant le décor.
  const line = new Line(path, pathMaterial);
  line.renderOrder = 1;
  scene.add(relief, line, marker, sun);
  scene.add(new AmbientLight(new Color('#ffffff'), 0.6));

  const camera = new PerspectiveCamera(45, 1, 0.1, 100);
  const aim = (pose: CameraPose): void => {
    camera.position.set(...pose.position);
    camera.lookAt(...pose.target);
  };
  aim(data.camera);

  const draw = (): void => renderer.render(scene, camera);
  return {
    setCamera(pose) {
      aim(pose);
      draw();
    },
    setPosition(x, y, z) {
      marker.position.set(x, y + MARKER_RADIUS, z);
      draw();
    },
    resize(width, height) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      draw();
    },
    dispose() {
      for (const shape of [ground, path, markerShape]) shape.dispose();
      for (const material of materials) material.dispose();
      renderer.dispose();
    },
  };
}
