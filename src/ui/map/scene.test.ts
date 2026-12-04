// @vitest-environment happy-dom
import { InstancedMesh, Line, Matrix4, Mesh, type PerspectiveCamera, type Scene } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createMapView, webglRenderer, type MapRenderer, type MapSceneData } from './scene';

// WebGL n'existe pas sous happy-dom : seul le moteur de rendu de `three` est remplacé.
vi.mock('three', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  WebGLRenderer: class {
    constructor(readonly parameters: { canvas: HTMLCanvasElement; antialias?: boolean }) {}
    readonly setPixelRatio = vi.fn();
  },
}));

const DATA: MapSceneData = {
  voxels: [0, 0.04, 0, 1, 0.08, 0, 0, 0.04, 1, 1, 0.12, 1],
  voxelSize: 1,
  path: [0, 0.02, 0, 1, 0.12, 1],
  camera: { position: [0.5, 2, 3], target: [0.5, 0, 0.5] },
  colors: { ground: '#dcb57c', path: '#8e3e14', marker: '#1f5578', sky: '#f1e3c8' },
};

/** Moteur de rendu simulé : retient chaque image demandée. */
function fakeRenderer() {
  const frames: { scene: Scene; camera: PerspectiveCamera }[] = [];
  const renderer: MapRenderer & { frames: typeof frames } = {
    frames,
    setSize: vi.fn(),
    render: (scene, camera) => frames.push({ scene, camera }),
    dispose: vi.fn(),
  };
  return renderer;
}

function setup() {
  const renderer = fakeRenderer();
  const view = createMapView(document.createElement('canvas'), DATA, () => renderer);
  return { renderer, view };
}

describe('vue 3D de la carte', () => {
  it('ne dessine rien avant de connaître sa taille ou la position', () => {
    expect(setup().renderer.frames).toHaveLength(0);
  });

  it('assemble le relief en voxels, la trace, la position et la lumière', () => {
    const { renderer, view } = setup();
    view.resize(400, 300);
    const [{ scene, camera }] = renderer.frames as [{ scene: Scene; camera: PerspectiveCamera }];
    const meshes = scene.children.filter((child) => child instanceof Mesh) as Mesh[];
    const lines = scene.children.filter((child) => child instanceof Line) as Line[];

    expect(meshes).toHaveLength(2);
    const relief = meshes[0] as unknown as InstancedMesh;
    expect(relief).toBeInstanceOf(InstancedMesh);
    expect(relief.count).toBe(4);
    const column = new Matrix4();
    relief.getMatrixAt(3, column);
    // Colonne posée sur le sol : hauteur 0,12, centre à mi-hauteur, côté du voxel.
    expect(column.elements[5]).toBeCloseTo(0.12);
    expect(column.elements[13]).toBeCloseTo(0.06);
    expect(column.elements[0]).toBe(1);
    expect(lines[0]?.geometry.getAttribute('position')?.count).toBe(2);
    expect(lines[0]?.renderOrder).toBe(1);
    expect(scene.children).toHaveLength(5);
    expect(camera.aspect).toBeCloseTo(4 / 3);
    expect(renderer.setSize).toHaveBeenCalledWith(400, 300, false);
  });

  it('déplace le marqueur et redessine à chaque position', () => {
    const { renderer, view } = setup();
    view.setPosition(0.5, 0.1, 0.5);
    view.setPosition(1, 0.2, 1);
    const marker = renderer.frames[1]?.scene.children[2] as Mesh;

    expect(renderer.frames).toHaveLength(2);
    expect(marker.position.x).toBe(1);
    expect(marker.position.y).toBeGreaterThan(0.2);
    expect(marker.position.z).toBe(1);
  });

  it('place la caméra demandée et redessine', () => {
    const { renderer, view } = setup();
    view.setCamera({ position: [1, 2, 3], target: [1, 0, 0] });

    const { x, y, z } = renderer.frames[0]?.camera.position ?? { x: 0, y: 0, z: 0 };
    expect([x, y, z]).toEqual([1, 2, 3]);
  });

  it('libère géométries, matières et moteur au démontage', () => {
    const { renderer, view } = setup();
    view.setPosition(0, 0, 0);
    const meshes = renderer.frames[0]?.scene.children.filter((child) => child instanceof Mesh) as Mesh[];
    const disposed = meshes.map((mesh) => vi.spyOn(mesh.geometry, 'dispose'));
    view.dispose();

    expect(renderer.dispose).toHaveBeenCalledOnce();
    for (const spy of disposed) expect(spy).toHaveBeenCalledOnce();
  });
});

describe('moteur WebGL', () => {
  it('dessine dans le canevas donné, lissé, à la densité de l’écran', () => {
    const canvas = document.createElement('canvas');
    const renderer = webglRenderer(canvas) as unknown as {
      parameters: { canvas: HTMLCanvasElement; antialias: boolean };
      setPixelRatio: ReturnType<typeof vi.fn>;
    };

    expect(renderer.parameters).toEqual({ canvas, antialias: true });
    expect(renderer.setPixelRatio).toHaveBeenCalledWith(globalThis.devicePixelRatio);
  });
});
