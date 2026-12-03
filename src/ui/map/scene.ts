/**
 * Adaptateur `three` de la carte : il assemble seulement (relief, trace, position).
 * Tous les calculs viennent de `terrain.ts`. Chargé à la demande par l'écran Carte,
 * pour que `three` ne pèse pas sur le premier affichage. Rendu sur demande, sans boucle.
 */
import {
  AmbientLight,
  BufferGeometry,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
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
  /** Sommets du relief (x, y, z à plat) et triangles. */
  readonly terrain: readonly number[];
  readonly triangles: readonly number[];
  /** Sommets de la trace, à plat. */
  readonly path: readonly number[];
  readonly camera: CameraPose;
  /** Couleurs CSS : sable, trace, position, ciel. */
  readonly colors: { readonly ground: string; readonly path: string; readonly marker: string; readonly sky: string };
}

export interface MapView {
  setPosition(x: number, y: number, z: number): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

const MARKER_RADIUS = 0.12;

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

  const ground = geometry(data.terrain).setIndex(data.triangles);
  ground.computeVertexNormals();
  const path = geometry(data.path);
  const markerShape = new SphereGeometry(MARKER_RADIUS, 16, 12);
  const materials: Material[] = [
    new MeshLambertMaterial({ color: new Color(data.colors.ground), flatShading: true }),
    new LineBasicMaterial({ color: new Color(data.colors.path), depthTest: false }),
    new MeshBasicMaterial({ color: new Color(data.colors.marker) }),
  ];
  const [groundMaterial, pathMaterial, markerMaterial] = materials as [Material, Material, Material];
  const marker = new Mesh(markerShape, markerMaterial);

  // Soleil rasant de l'ouest : les faces des dunes se lisent par leurs ombres.
  const sun = new DirectionalLight(new Color('#ffffff'), 2.2);
  sun.position.set(-6, 3, 1);
  // La trace reste visible même derrière une crête : on lit le parcours avant le décor.
  const line = new Line(path, pathMaterial);
  line.renderOrder = 1;
  scene.add(new Mesh(ground, groundMaterial), line, marker, sun);
  scene.add(new AmbientLight(new Color('#ffffff'), 0.6));

  const camera = new PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(...data.camera.position);
  camera.lookAt(...data.camera.target);

  const draw = (): void => renderer.render(scene, camera);
  return {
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
