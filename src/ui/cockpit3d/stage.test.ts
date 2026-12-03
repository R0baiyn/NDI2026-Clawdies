// @vitest-environment happy-dom
import { Texture, Vector3, type Mesh, type MeshStandardMaterial, type Object3D, type PerspectiveCamera, type Scene } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HIGHLIGHT_COLOR } from './build';
import type { DisplaySlot, InstrumentSpec, StageOptions } from './contract';
import {
  canvasFacePainter,
  createStage,
  cssMatrix,
  DISPLAY_PIXELS_PER_METER,
  homography,
  localHour,
  mountStage,
  type Quad,
  type StageDeps,
  type StageRenderer,
} from './stage';

const WIDTH = 800;
const HEIGHT = 450;

/** Un compteur posé au centre de la planche : boîtier, aiguille, bouton « reset ». */
const gauge: InstrumentSpec = {
  id: 'gauge',
  label: 'Compteur',
  position: [0, 0, 0],
  parts: [
    { name: 'case', shape: { kind: 'disc', radius: 0.08 }, material: { color: '#222222', finish: 'matte' } },
    {
      name: 'needle',
      shape: { kind: 'cone', radius: 0.004, height: 0.06 },
      position: [0, 0.03, 0.01],
      material: { color: '#ff6a00', finish: 'matte' },
    },
    {
      name: 'button',
      shape: { kind: 'cylinder', radius: 0.03, depth: 0.02 },
      position: [0.3, 0, 0.01],
      material: { color: '#333333', finish: 'matte' },
      control: 'reset',
    },
    { name: 'glass', shape: { kind: 'disc', radius: 0.035 }, position: [0.3, 0, 0.05], material: { color: '#ffffff', finish: 'glass' } },
  ],
};
const screens: DisplaySlot[] = [
  { id: 'log', position: [-0.4, 0, 0.005], size: [0.3, 0.16] },
  { id: 'side', position: [0.6, 0.1, 0.005], rotation: [0, -0.3, 0], size: [0.2, 0.12] },
];

/** Tous les descendants d'un objet. */
const descendants = (object: Object3D): Object3D[] => object.children.flatMap((child) => [child, ...descendants(child)]);

function fakeRenderer() {
  const frames: { scene: Scene; camera: PerspectiveCamera; eye: Vector3 }[] = [];
  const renderer: StageRenderer & { frames: typeof frames } = {
    frames,
    setSize: vi.fn(),
    render: (scene, camera) => frames.push({ scene, camera, eye: new Vector3(camera.position.x, camera.position.y, camera.position.z) }),
    dispose: vi.fn(),
  };
  return renderer;
}

/** Boucle simulée : `tick(ms)` joue une image ; `stops` compte les arrêts. */
function fakeLoop() {
  const state = { frame: null as ((timeMs: number) => void) | null, starts: 0, stops: 0 };
  const loop: StageDeps['loop'] = (frame) => {
    state.frame = frame;
    state.starts += 1;
    return () => {
      state.frame = null;
      state.stops += 1;
    };
  };
  return { state, loop, tick: (timeMs: number) => state.frame?.(timeMs) };
}

const observer = { callback: (): void => undefined, observe: vi.fn(), disconnect: vi.fn() };
let hidden = false;

beforeEach(() => {
  hidden = false;
  observer.disconnect = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      readonly observe = observer.observe;
      readonly disconnect = observer.disconnect;
      constructor(callback: () => void) {
        observer.callback = callback;
      }
    },
  );
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

function setup(overrides: Partial<StageOptions> = {}) {
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: WIDTH, configurable: true });
  Object.defineProperty(host, 'clientHeight', { value: HEIGHT, configurable: true });
  document.body.append(host);
  const renderer = fakeRenderer();
  const { state, loop, tick } = fakeLoop();
  const onPress = vi.fn();
  const onDisplayMove = vi.fn();
  const stage = mountStage(
    {
      host,
      instruments: [gauge],
      displays: screens,
      now: () => new Date(2026, 11, 4, 14, 30).getTime(),
      reducedMotion: false,
      onPress,
      onDisplayMove,
      ...overrides,
    },
    { createRenderer: () => renderer, loop, paintFace: () => new Texture() },
  );
  if (!stage) throw new Error('scène attendue');
  const canvas = host.querySelector('canvas') as HTMLCanvasElement;
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: WIDTH, height: HEIGHT } as DOMRect);
  tick(0);
  const last = () => renderer.frames.at(-1) as (typeof renderer.frames)[number];
  const part = (name: string) =>
    descendants(last().scene).find((object) => object.userData.instrument === 'gauge' && object.userData.part === name) as Mesh;
  /** Où une pièce apparaît à l'écran, en pixels. */
  const onScreen = (name: string) => {
    const point = part(name).getWorldPosition(new Vector3()).project(last().camera);
    return { clientX: ((point.x + 1) / 2) * WIDTH, clientY: ((1 - point.y) / 2) * HEIGHT };
  };
  return { host, canvas, stage, renderer, state, tick, onPress, onDisplayMove, last, part, onScreen };
}

describe('montage', () => {
  it('rend null sans WebGL et ne laisse rien dans la page', () => {
    const host = document.createElement('div');
    const stage = mountStage(
      { host, instruments: [gauge], displays: [], now: () => 0, reducedMotion: false, onPress: vi.fn(), onDisplayMove: vi.fn() },
      {
        createRenderer: () => {
          throw new Error('pas de WebGL');
        },
        loop: fakeLoop().loop,
        paintFace: () => new Texture(),
      },
    );
    expect(stage).toBeNull();
    expect(host.children).toHaveLength(0);
  });

  it('rend null avec la vraie fabrique quand le navigateur n’a pas WebGL', () => {
    const host = document.createElement('div');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const stage = createStage({ host, instruments: [], displays: [], now: () => 0, reducedMotion: false, onPress: vi.fn(), onDisplayMove: vi.fn() });
    expect(stage).toBeNull();
  });

  it('pose son canevas en premier dans l’hôte, caché aux lecteurs d’écran, et dessine', () => {
    const { host, canvas, renderer } = setup();
    expect(host.firstElementChild).toBe(canvas);
    expect(canvas.getAttribute('aria-hidden')).toBe('true');
    expect(renderer.setSize).toHaveBeenCalledWith(WIDTH, HEIGHT, false);
    expect(renderer.frames.length).toBeGreaterThan(0);
  });

  it('crée chaque pièce de l’instrument, avec la cabine et le monde extérieur', () => {
    const { last } = setup();
    const all = descendants(last().scene);
    const parts = all.filter((object) => object.userData.instrument === 'gauge').map((object) => object.userData.part);
    expect(parts).toEqual(gauge.parts.map((part) => part.name));
    expect(all.some((object) => object.userData.instrument === 'cabin-dash')).toBe(true);
    expect(last().scene.fog).not.toBeNull();
  });
});

describe('poses et mise en avant', () => {
  it('une pose déplace la bonne pièce et redessine', () => {
    const { stage, tick, part, renderer } = setup();
    const before = renderer.frames.length;
    stage.setPose('gauge', { needle: { rotation: [0, 0, -1] } });
    tick(16);
    expect(renderer.frames).toHaveLength(before + 1);
    expect(part('needle').rotation.z).toBe(-1);
    expect(part('button').rotation.z).toBe(0);
  });

  it('ignore un instrument inconnu', () => {
    const { stage } = setup();
    expect(() => stage.setPose('inconnu', {})).not.toThrow();
  });

  it('met en avant une commande, puis plus rien', () => {
    const { stage, tick, part } = setup();
    const emissive = (name: string) => `#${(part(name).material as MeshStandardMaterial).emissive.getHexString()}`;
    stage.highlight('gauge', 'reset');
    tick(16);
    expect(emissive('button')).toBe(HIGHLIGHT_COLOR);
    expect(emissive('case')).not.toBe(HIGHLIGHT_COLOR);
    stage.highlight('gauge');
    expect(emissive('case')).toBe(HIGHLIGHT_COLOR);
    stage.highlight(null);
    expect(emissive('button')).not.toBe(HIGHLIGHT_COLOR);
  });
});

describe('visée', () => {
  it('un clic sur une pièce à commande appelle onPress avec l’instrument et la commande', () => {
    const { canvas, onPress, onScreen } = setup();
    canvas.dispatchEvent(new MouseEvent('click', onScreen('button')));
    expect(onPress).toHaveBeenCalledExactlyOnceWith('gauge', 'reset');
  });

  it('un clic ailleurs, ou sur une pièce sans commande, n’appelle rien', () => {
    const { canvas, onPress, onScreen } = setup();
    canvas.dispatchEvent(new MouseEvent('click', { clientX: 5, clientY: 5 }));
    canvas.dispatchEvent(new MouseEvent('click', onScreen('case')));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('montre la main au survol d’une commande seulement', () => {
    const { canvas, onScreen } = setup();
    canvas.dispatchEvent(new MouseEvent('pointermove', onScreen('button')));
    expect(canvas.style.cursor).toBe('pointer');
    canvas.dispatchEvent(new MouseEvent('pointermove', onScreen('case')));
    expect(canvas.style.cursor).toBe('');
    canvas.dispatchEvent(new MouseEvent('pointermove', onScreen('button')));
    canvas.dispatchEvent(new MouseEvent('pointerleave'));
    expect(canvas.style.cursor).toBe('');
  });
});

describe('caméra', () => {
  const distanceTo = (eye: Vector3, target: Vector3) => eye.distanceTo(target);

  it('se penche vers un instrument, puis revient', () => {
    const { stage, tick, last, part } = setup();
    const home = last().eye.clone();
    const target = part('case').getWorldPosition(new Vector3());
    stage.lookAt('gauge');
    for (let time = 16; time < 3000; time += 16) tick(time);
    expect(distanceTo(last().eye, target)).toBeLessThan(distanceTo(home, target) * 0.6);
    stage.lookAt(null);
    for (let time = 3000; time < 6000; time += 16) tick(time);
    expect(last().eye.distanceTo(home)).toBeLessThan(1e-3);
  });

  it('se penche vers un écran encastré, et ignore une cible inconnue', () => {
    const { stage, tick, last } = setup();
    const home = last().eye.clone();
    stage.lookAt('log');
    for (let time = 16; time < 2000; time += 16) tick(time);
    expect(last().eye.distanceTo(home)).toBeGreaterThan(0.1);
    stage.lookAt('inconnu');
    for (let time = 2000; time < 5000; time += 16) tick(time);
    expect(last().eye.distanceTo(home)).toBeLessThan(1e-3);
  });

  it('suit la souris, mais pas en mouvement réduit', () => {
    const moving = setup();
    const before = moving.renderer.frames.length;
    moving.canvas.dispatchEvent(new MouseEvent('pointermove', { clientX: WIDTH, clientY: 0 }));
    moving.tick(16);
    expect(moving.renderer.frames).toHaveLength(before + 1);

    const still = setup({ reducedMotion: true });
    const frames = still.renderer.frames.length;
    const eye = still.last().eye.clone();
    still.canvas.dispatchEvent(new MouseEvent('pointermove', { clientX: WIDTH, clientY: 0 }));
    for (let time = 16; time < 500; time += 16) still.tick(time);
    expect(still.renderer.frames).toHaveLength(frames);
    expect(still.last().eye).toEqual(eye);
  });
});

describe('écrans encastrés', () => {
  const MATRIX = /^matrix3d\(([^)]+)\)$/;

  it('donne à chaque écran déclaré une transformation matrix3d finie', () => {
    const { onDisplayMove } = setup();
    const ids = new Set(onDisplayMove.mock.calls.map(([id]) => id));
    expect(ids).toEqual(new Set(['log', 'side']));
    for (const [, transform] of onDisplayMove.mock.calls) {
      const values = (MATRIX.exec(transform as string)?.[1] ?? '').split(',').map(Number);
      expect(values).toHaveLength(16);
      expect(values.every(Number.isFinite)).toBe(true);
    }
  });

  it('plaque l’écran sous les coins projetés de son cadre', () => {
    const { onDisplayMove, last } = setup();
    const transform = onDisplayMove.mock.calls.filter(([id]) => id === 'log').at(-1)?.[1] as string;
    const m = (MATRIX.exec(transform)?.[1] ?? '').split(',').map(Number);
    const at = (x: number, y: number) => {
      const w = (m[3] as number) * x + (m[7] as number) * y + (m[15] as number);
      return [((m[0] as number) * x + (m[4] as number) * y + (m[12] as number)) / w, ((m[1] as number) * x + (m[5] as number) * y + (m[13] as number)) / w];
    };
    // Le coin bas droit de l'élément (300 × 160 px) tombe à droite et sous son coin haut gauche, dans la vue.
    const [left, top] = at(0, 0) as [number, number];
    const [right, bottom] = at(0.3 * DISPLAY_PIXELS_PER_METER, 0.16 * DISPLAY_PIXELS_PER_METER) as [number, number];
    expect(right).toBeGreaterThan(left);
    expect(bottom).toBeGreaterThan(top);
    for (const value of [left, right]) expect(value).toBeGreaterThan(0);
    for (const value of [left, right]) expect(value).toBeLessThan(WIDTH);
    expect(last()).toBeDefined();
  });

  it('se recalcule quand la vue bouge', () => {
    const { stage, tick, onDisplayMove } = setup();
    const before = onDisplayMove.mock.calls.length;
    stage.lookAt('log');
    tick(16);
    tick(32);
    expect(onDisplayMove.mock.calls.length).toBeGreaterThan(before);
  });
});

describe('boucle et libération', () => {
  it('s’arrête onglet caché et reprend au retour', () => {
    const { state } = setup();
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(state.stops).toBe(1);
    expect(state.frame).toBeNull();
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(state.starts).toBe(2);
  });

  it('suit la taille de l’hôte', () => {
    const { host, renderer, last } = setup();
    Object.defineProperty(host, 'clientWidth', { value: 400, configurable: true });
    Object.defineProperty(host, 'clientHeight', { value: 400, configurable: true });
    observer.callback();
    expect(renderer.setSize).toHaveBeenLastCalledWith(400, 400, false);
    expect(last().camera.aspect).toBe(1);
  });

  it('ne dessine rien tant que l’hôte n’a pas de taille', () => {
    const { host, renderer, tick, stage } = setup();
    Object.defineProperty(host, 'clientWidth', { value: 0, configurable: true });
    observer.callback();
    const frames = renderer.frames.length;
    stage.setPose('gauge', {});
    tick(50);
    expect(renderer.frames).toHaveLength(frames);
  });

  it('destroy arrête la boucle, retire les écouteurs, libère le rendu et le canevas', () => {
    const { host, canvas, stage, state, renderer, onPress, onScreen, part } = setup();
    const target = onScreen('button');
    const geometry = vi.spyOn(part('button').geometry, 'dispose');
    stage.destroy();
    expect(state.stops).toBe(1);
    expect(observer.disconnect).toHaveBeenCalled();
    expect(renderer.dispose).toHaveBeenCalledOnce();
    expect(geometry).toHaveBeenCalled();
    expect(host.contains(canvas)).toBe(false);
    canvas.dispatchEvent(new MouseEvent('click', target));
    expect(onPress).not.toHaveBeenCalled();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(state.starts).toBe(1);
  });
});

describe('calculs de la scène', () => {
  it('lit l’heure locale décimale d’un instant', () => {
    expect(localHour(new Date(2026, 11, 4, 14, 30).getTime())).toBe(14.5);
  });

  it.each<[string, Quad]>([
    [
      'un rectangle déplacé',
      [
        [10, 20],
        [110, 20],
        [110, 70],
        [10, 70],
      ],
    ],
    [
      'un trapèze en perspective',
      [
        [0, 0],
        [200, 30],
        [180, 120],
        [20, 100],
      ],
    ],
  ])('envoie les coins du rectangle sur ceux de %s', (_, quad) => {
    const m = homography(100, 50, quad);
    const at = (x: number, y: number) => {
      const w = (m[3] as number) * x + (m[7] as number) * y + (m[15] as number);
      return [((m[0] as number) * x + (m[4] as number) * y + (m[12] as number)) / w, ((m[1] as number) * x + (m[5] as number) * y + (m[13] as number)) / w];
    };
    [at(0, 0), at(100, 0), at(100, 50), at(0, 50)].forEach((point, index) => {
      expect(point[0]).toBeCloseTo(quad[index]?.[0] as number, 6);
      expect(point[1]).toBeCloseTo(quad[index]?.[1] as number, 6);
    });
  });

  it('écrit la matrice CSS, ou cache l’écran si un coin est perdu', () => {
    expect(cssMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 0, 1])).toBe('matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,5,6,0,1)');
    expect(cssMatrix([Number.NaN, ...Array.from({ length: 15 }, () => 0)])).toBe('matrix3d(0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,1)');
  });

  it('dessine les faces au canevas du document, en couleurs sRGB', () => {
    const texture = canvasFacePainter(document)([], '#000000', 2);
    expect(texture.colorSpace).toBe('srgb');
    texture.dispose();
  });
});
