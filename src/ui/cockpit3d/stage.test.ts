// @vitest-environment happy-dom
import { Texture, Vector3, type Mesh, type MeshStandardMaterial, type Object3D, type PerspectiveCamera, type Scene } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HIGHLIGHT_COLOR } from './build';
import { COCKPIT } from './panel';
import type { DisplayContent, DisplaySlot, InstrumentSpec, StageOptions } from './contract';
import { drawScreen, screenSize, type ScreenContext } from './screen';
import {
  canvasFacePainter,
  canvasScreen,
  createStage,
  localHour,
  mountStage,
  type ScreenFactory,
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
  { id: 'log', label: 'Journal', position: [-0.4, 0, 0.005], size: [0.3, 0.16] },
  { id: 'side', label: 'Côté', position: [0.6, 0.1, 0.005], rotation: [0, -0.3, 0], size: [0.2, 0.12] },
];

/** Contexte 2D d'écran simulé : retient les textes écrits ; chaque caractère mesure 0,6 fois la police. */
function screenContext() {
  const texts: string[] = [];
  const noop = () => undefined;
  const context = {
    font: '10px x',
    measureText: (text: string) => ({ width: text.length * 0.6 * Number.parseInt(context.font.split('px')[0]?.split(' ').at(-1) ?? '10', 10) }),
    fillText: (text: string) => texts.push(text),
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    fill: noop,
    stroke: noop,
  };
  return { context: context as unknown as ScreenContext, texts };
}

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
  const surfaces: ReturnType<typeof screenContext>[] = [];
  const createScreen: ScreenFactory = () => {
    const surface = screenContext();
    surfaces.push(surface);
    return { context: surface.context, texture: new Texture() };
  };
  const stage = mountStage(
    {
      host,
      instruments: [gauge],
      displays: screens,
      now: () => new Date(2026, 11, 4, 14, 30).getTime(),
      reducedMotion: false,
      onPress,
      ...overrides,
    },
    { createRenderer: () => renderer, loop, paintFace: () => new Texture(), createScreen },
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
  const glass = (id: string) => descendants(last().scene).find((object) => object.userData.display === id) as Mesh;
  /** Où apparaît un point d'un écran donné en pixels de son canevas. */
  const onDisplay = (id: string, x: number, y: number) => {
    const slot = screens.find((candidate) => candidate.id === id) as DisplaySlot;
    const size = screenSize(...slot.size);
    const local = new Vector3((x / size.width - 0.5) * slot.size[0], (0.5 - y / size.height) * slot.size[1], 0);
    const point = local.applyMatrix4(glass(id).matrixWorld).project(last().camera);
    return { clientX: ((point.x + 1) / 2) * WIDTH, clientY: ((1 - point.y) / 2) * HEIGHT };
  };
  return { host, canvas, stage, renderer, state, tick, onPress, surfaces, last, part, onScreen, glass, onDisplay };
}

describe('montage', () => {
  it('rend null sans WebGL et ne laisse rien dans la page', () => {
    const host = document.createElement('div');
    const stage = mountStage(
      { host, instruments: [gauge], displays: [], now: () => 0, reducedMotion: false, onPress: vi.fn() },
      {
        createRenderer: () => {
          throw new Error('pas de WebGL');
        },
        loop: fakeLoop().loop,
        paintFace: () => new Texture(),
        createScreen: () => ({ context: null, texture: new Texture() }),
      },
    );
    expect(stage).toBeNull();
    expect(host.children).toHaveLength(0);
  });

  it('rend null avec la vraie fabrique quand le navigateur n’a pas WebGL', () => {
    const host = document.createElement('div');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const stage = createStage({ host, instruments: [], displays: [], now: () => 0, reducedMotion: false, onPress: vi.fn() });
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

  it.each([
    ['ready', 'cover'],
    ['armed', 'press'],
  ] as const)('SOS (%s) : un clic au centre du bouton presse %s, à sa vraie place sur la planche', (state, control) => {
    const { canvas, onPress, stage, tick, last } = setup({ instruments: [COCKPIT.sos.spec] });
    stage.setPose('sos', COCKPIT.sos.pose(state));
    tick(1);
    const button = descendants(last().scene).find(
      (object) => object.userData.instrument === 'sos' && object.userData.part === 'button',
    ) as Mesh;
    const point = button.getWorldPosition(new Vector3()).project(last().camera);
    canvas.dispatchEvent(new MouseEvent('click', { clientX: ((point.x + 1) / 2) * WIDTH, clientY: ((1 - point.y) / 2) * HEIGHT }));
    expect(onPress).toHaveBeenCalledExactlyOnceWith('sos', control);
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

  /** Où un point du monde tombe dans la vue (coordonnées normalisées, 0 au centre). */
  const inView = (point: Vector3, camera: PerspectiveCamera) => point.clone().project(camera);

  it('tourne la tête vers un instrument, puis rend le regard', () => {
    const { stage, tick, last, part } = setup();
    const home = last().eye.clone();
    const target = part('case').getWorldPosition(new Vector3());
    stage.lookAt('gauge');
    for (let time = 16; time < 3000; time += 16) tick(time);
    const centered = inView(target, last().camera);
    expect(Math.hypot(centered.x, centered.y)).toBeLessThan(0.01);
    expect(distanceTo(last().eye, target)).toBeLessThan(distanceTo(home, target));
    stage.lookAt(null);
    for (let time = 3000; time < 6000; time += 16) tick(time);
    expect(last().eye.distanceTo(home)).toBeLessThan(1e-3);
  });

  it('tourne la tête vers un écran d’appareil, et ignore une cible inconnue', () => {
    const { stage, tick, last, glass } = setup();
    const home = last().eye.clone();
    stage.lookAt('log');
    for (let time = 16; time < 2000; time += 16) tick(time);
    const centered = inView(glass('log').getWorldPosition(new Vector3()), last().camera);
    expect(Math.hypot(centered.x, centered.y)).toBeLessThan(0.01);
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

describe('écrans d’appareil', () => {
  const content: DisplayContent = {
    title: 'Journal',
    lines: [
      { kind: 'text', text: 'Citerne à vérifier', tone: 'warn' },
      { kind: 'meter', label: 'Eau', ratio: 0.6, text: '60 %' },
      { kind: 'button', control: 'done', label: 'Fait' },
    ],
  };
  /** Le rectangle du bouton « done » sur le canevas de l'écran `log`. */
  const doneButton = () => {
    const size = screenSize(0.3, 0.16);
    const [button] = drawScreen(screenContext().context, size, content);
    if (!button) throw new Error('bouton attendu');
    return button;
  };

  it('dessine chaque écran à vide, titré du nom de l’appareil, sans élément HTML sur le canevas', () => {
    const { host, surfaces } = setup();
    expect(surfaces.map((surface) => surface.texts)).toEqual([['JOURNAL'], ['CÔTÉ']]);
    expect(host.children).toHaveLength(1);
  });

  it('dessine chaque ligne du contenu, et ne redessine pas un contenu identique', () => {
    const { stage, surfaces, tick, renderer } = setup();
    const log = surfaces[0] as ReturnType<typeof screenContext>;
    stage.setDisplay('log', content);
    expect(log.texts.slice(1)).toEqual(['JOURNAL', 'Citerne à vérifier', 'Eau', '60 %', 'Fait']);
    tick(16);
    const frames = renderer.frames.length;
    stage.setDisplay('log', { ...content, lines: [...content.lines] });
    expect(log.texts).toHaveLength(6);
    tick(32);
    expect(renderer.frames).toHaveLength(frames);
    expect(() => stage.setDisplay('inconnu', content)).not.toThrow();
  });

  it('un clic sur un bouton d’écran appelle onPress(écran, commande), un clic à côté rien', () => {
    const { stage, canvas, onPress, onDisplay } = setup();
    stage.setDisplay('log', content);
    const button = doneButton();
    canvas.dispatchEvent(new MouseEvent('click', onDisplay('log', button.x + 4, button.y + button.height / 2)));
    expect(onPress).toHaveBeenCalledExactlyOnceWith('log', 'done');
    canvas.dispatchEvent(new MouseEvent('click', onDisplay('log', button.x + 4, button.y - 4)));
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('montre la main au survol d’un bouton d’écran seulement', () => {
    const { stage, canvas, onDisplay } = setup();
    stage.setDisplay('log', content);
    const button = doneButton();
    canvas.dispatchEvent(new MouseEvent('pointermove', onDisplay('log', button.x + 4, button.y + 4)));
    expect(canvas.style.cursor).toBe('pointer');
    canvas.dispatchEvent(new MouseEvent('pointermove', onDisplay('log', 4, 4)));
    expect(canvas.style.cursor).toBe('');
  });

  it('redessine l’écran mis en avant, et lui seul', () => {
    const { stage, surfaces } = setup();
    const [log, side] = surfaces as [ReturnType<typeof screenContext>, ReturnType<typeof screenContext>];
    stage.setDisplay('log', content);
    const drawn = log.texts.length;
    stage.highlight('log', 'done');
    expect(log.texts.length).toBeGreaterThan(drawn);
    expect(side.texts).toHaveLength(1);
    stage.setDisplay('log', content);
    stage.highlight(null);
    expect(log.texts.length).toBeGreaterThan(drawn + 5);
  });

  it('ne dessine rien sans contexte 2D', () => {
    const host = document.createElement('div');
    const stage = mountStage(
      { host, instruments: [], displays: screens, now: () => 0, reducedMotion: true, onPress: vi.fn() },
      {
        createRenderer: () => fakeRenderer(),
        loop: fakeLoop().loop,
        paintFace: () => new Texture(),
        createScreen: () => ({ context: null, texture: new Texture() }),
      },
    );
    expect(() => stage?.setDisplay('log', content)).not.toThrow();
    stage?.destroy();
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

  it('dessine les faces au canevas du document, en couleurs sRGB', () => {
    const texture = canvasFacePainter(document)([], '#000000', 2);
    expect(texture.colorSpace).toBe('srgb');
    texture.dispose();
  });

  it('donne à chaque écran un canevas du document à sa taille, en couleurs sRGB', () => {
    const surface = canvasScreen(document)({ width: 320, height: 200 });
    expect(surface.texture.colorSpace).toBe('srgb');
    surface.texture.dispose();
  });
});
