// @vitest-environment happy-dom
import type { PerspectiveCamera, Scene } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapRenderer } from '../map/scene';
import { animationLoop, cameraSway, createSceneryView, mountScenery, starPositions, type FrameLoop } from './scenery';
import { skyAt } from './sky';

/** Moteur de rendu simulé : retient chaque image demandée. */
function fakeRenderer() {
  // La scène et la caméra sont modifiées en place : on retient aussi ce qu'elles montraient à cet instant.
  const frames: {
    scene: Scene;
    camera: PerspectiveCamera;
    x: number;
    y: number;
    fog: string;
  }[] = [];
  const renderer: MapRenderer & { frames: typeof frames } = {
    frames,
    setSize: vi.fn(),
    render: (scene, camera) =>
      frames.push({
        scene,
        camera,
        x: camera.position.x,
        y: camera.position.y,
        fog: (scene.fog as { color: { getHexString(): string } }).color.getHexString(),
      }),
    dispose: vi.fn(),
  };
  return renderer;
}

describe('roulis du poste', () => {
  it('est nul sans mouvement, borné et variable avec', () => {
    expect(Object.values(cameraSway(12.3, 0)).every((value) => value === 0)).toBe(true);
    const samples = Array.from({ length: 200 }, (_, second) => cameraSway(second, 1));
    expect(new Set(samples.map((sway) => sway.yaw)).size).toBeGreaterThan(100);
    for (const { x, y, yaw, pitch } of samples) {
      expect(Math.abs(x)).toBeLessThanOrEqual(0.015);
      expect(Math.abs(y)).toBeLessThanOrEqual(0.006);
      expect(Math.abs(yaw)).toBeLessThanOrEqual(0.02);
      expect(Math.abs(pitch)).toBeLessThanOrEqual(0.008);
    }
  });
});

describe('étoiles', () => {
  it('sont les mêmes pour la même graine, au-dessus de l’horizon, sur la sphère du ciel', () => {
    const stars = starPositions(7, 50, 35);

    expect(stars).toEqual(starPositions(7, 50, 35));
    expect(stars).not.toEqual(starPositions(8, 50, 35));
    expect(stars).toHaveLength(150);
    for (let index = 0; index < stars.length; index += 3) {
      expect(stars[index + 1]).toBeGreaterThan(0);
      expect(Math.hypot(stars[index] as number, stars[index + 1] as number, stars[index + 2] as number)).toBeCloseTo(
        35,
        5,
      );
    }
  });
});

describe('vue du décor', () => {
  function setup() {
    const renderer = fakeRenderer();
    const view = createSceneryView(renderer);
    const draw = (seconds = 0, motion = 0) => {
      view.draw(seconds, motion);
      return renderer.frames.at(-1) as (typeof renderer.frames)[number];
    };
    return { renderer, view, draw };
  }

  it('assemble dôme, dunes, étoiles, soleil, lumières et caméra', () => {
    const { draw } = setup();
    const { scene } = draw();

    // dôme, dunes, étoiles, disque du soleil, lumière du soleil, lumière ambiante, caméra
    expect(scene.children).toHaveLength(7);
    expect(scene.fog).not.toBeNull();
  });

  it('suit le ciel : brouillard, étoiles et soleil changent entre midi et minuit', () => {
    const { view, draw } = setup();
    const [dome, ground, stars, sunDisc] = draw().scene.children as unknown as {
      visible: boolean;
      material: { opacity: number; color: { getHexString(): string } };
    }[];
    const fogAt = (hour: number) => {
      view.applySky(skyAt(hour));
      return (draw().scene.fog as { color: { getHexString(): string } }).color.getHexString();
    };

    const noonFog = fogAt(12.5);
    const noon = {
      stars: stars?.visible,
      sun: sunDisc?.visible,
      sand: ground?.material.color.getHexString(),
    };
    const midnightFog = fogAt(0);

    expect(noonFog).toBe('ead9bd');
    expect(midnightFog).toBe('0f1830');
    expect(noon).toMatchObject({ stars: false, sun: true });
    expect(stars?.visible).toBe(true);
    expect(sunDisc?.visible).toBe(false);
    expect(ground?.material.color.getHexString()).not.toBe(noon.sand);
    expect(dome).toBeDefined();
  });

  it('peint le dôme en dégradé : l’horizon prend la couleur de l’horizon, le zénith celle du zénith', () => {
    const { view, draw } = setup();
    view.applySky(skyAt(12.5));
    const dome = draw().scene.children[0] as unknown as {
      geometry: {
        getAttribute(name: string): { array: Float32Array } | undefined;
      };
    };
    const colors = dome.geometry.getAttribute('color')?.array as Float32Array;
    const positions = dome.geometry.getAttribute('position')?.array as Float32Array;
    const top = positions.findIndex(
      (value, index) => index % 3 === 1 && value === Math.max(...positions.filter((_, i) => i % 3 === 1)),
    );
    const bottom = positions.findIndex(
      (value, index) => index % 3 === 1 && value === Math.min(...positions.filter((_, i) => i % 3 === 1)),
    );

    // Zénith : bleu plus saturé qu'à l'horizon, où la brume est presque grise.
    expect(colors[top - 1 + 2]).toBeGreaterThan(colors[top - 1] as number);
    expect(colors[bottom - 1]).toBeGreaterThan(0.5);
    expect(colors[top - 1]).toBeLessThan(colors[bottom - 1] as number);
  });

  it('ne bouge pas sans mouvement, roule avec', () => {
    const { draw } = setup();
    const still = draw(5, 0);
    const moving = draw(5, 1);

    expect(draw(9, 0).x).toBe(still.x);
    expect(moving.x).not.toBe(still.x);
    expect(moving.y).not.toBe(still.y);
  });

  it('suit le redimensionnement : taille du moteur, proportions et montants du pare-brise', () => {
    const { renderer, view, draw } = setup();
    view.resize(1600, 900);
    const { camera } = draw();
    const pillars = camera.children as unknown as { position: { x: number } }[];
    const wideEdge = pillars[1]?.position.x as number;
    view.resize(800, 800);

    expect(renderer.setSize).toHaveBeenCalledWith(1600, 900, false);
    expect(camera.aspect).toBe(1);
    expect(pillars).toHaveLength(3);
    expect(wideEdge).toBeGreaterThan(pillars[1]?.position.x as number);
    expect(pillars[0]?.position.x).toBeCloseTo(-(pillars[1]?.position.x as number));
  });

  it('libère tout au démontage', () => {
    const { renderer, view, draw } = setup();
    const { scene } = draw();
    const shapes = (scene.children as unknown as { geometry?: { dispose(): void } }[]).flatMap((child) =>
      child.geometry ? [vi.spyOn(child.geometry, 'dispose')] : [],
    );
    view.dispose();

    expect(shapes.length).toBeGreaterThanOrEqual(4);
    for (const spy of shapes) expect(spy).toHaveBeenCalled();
    expect(renderer.dispose).toHaveBeenCalledOnce();
  });
});

describe('décor monté dans la page', () => {
  const observed = { callback: (): void => undefined, observe: vi.fn(), disconnect: vi.fn() };
  let hidden: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    observed.disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        readonly observe = observed.observe;
        readonly disconnect = observed.disconnect;
        constructor(callback: () => void) {
          observed.callback = callback;
        }
      },
    );
    hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    hidden.mockRestore();
  });

  function sizedHost(width = 800, height = 450) {
    const host = document.createElement('div');
    Object.defineProperty(host, 'clientWidth', {
      value: width,
      configurable: true,
    });
    Object.defineProperty(host, 'clientHeight', {
      value: height,
      configurable: true,
    });
    document.body.append(host);
    return host;
  }

  /** Boucle simulée : `tick(ms)` joue une image ; `stops` compte les arrêts. */
  function fakeLoop() {
    let frame: ((timeMs: number) => void) | null = null;
    const state = {
      starts: 0,
      stops: 0,
      tick: (timeMs: number) => frame?.(timeMs),
    };
    const loop: FrameLoop = (next) => {
      state.starts++;
      frame = next;
      return () => {
        state.stops++;
        frame = null;
      };
    };
    return { loop, state };
  }

  function mount(
    options: {
      reducedMotion?: boolean;
      host?: HTMLElement;
      hour?: () => number;
    } = {},
  ) {
    const renderer = fakeRenderer();
    const { loop, state } = fakeLoop();
    const host = options.host ?? sizedHost();
    const cleanup = mountScenery(host, {
      hour: options.hour ?? (() => 12.5),
      createRenderer: () => renderer,
      loop,
      reducedMotion: () => options.reducedMotion ?? false,
    });
    return { renderer, loop: state, host, cleanup };
  }

  it('dessine une seule image fixe, sans boucle, avec prefers-reduced-motion', () => {
    const { renderer, loop, host } = mount({ reducedMotion: true });

    expect(renderer.frames).toHaveLength(1);
    expect(loop.starts).toBe(0);
    expect(renderer.setSize).toHaveBeenCalledWith(800, 450, false);
    expect(host.querySelector('canvas.scenery')?.getAttribute('aria-hidden')).toBe('true');
    // Image fixe : même position à chaque dessin, aucun roulis.
    observed.callback();
    expect(renderer.frames).toHaveLength(2);
    expect(renderer.frames[1]?.x).toBe(renderer.frames[0]?.x);
  });

  it('anime en boucle sans mouvement réduit, au plus une image toutes les 33 ms', () => {
    const { renderer, loop } = mount();
    loop.tick(1000);
    loop.tick(1010);
    loop.tick(1040);

    expect(loop.starts).toBe(1);
    expect(renderer.frames).toHaveLength(2);
    expect(renderer.frames[1]?.x).not.toBe(renderer.frames[0]?.x);
  });

  it('arrête la boucle quand l’onglet est caché et la relance au retour', () => {
    const { renderer, loop } = mount();
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));

    expect(loop.stops).toBe(1);
    expect(renderer.frames).toHaveLength(0);

    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(loop.starts).toBe(2);
  });

  it('suit l’heure : le brouillard change quand le soleil se couche', () => {
    let hour = 12.5;
    const { renderer, loop } = mount({ hour: () => hour });
    loop.tick(100);
    hour = 0;
    loop.tick(200);

    expect(renderer.frames.map((frame) => frame.fog)).toEqual(['ead9bd', '0f1830']);
  });

  it('ne dessine rien tant que l’emplacement n’a pas de taille, puis suit son redimensionnement', () => {
    const { renderer, loop, host } = mount({ host: sizedHost(0, 0) });
    loop.tick(100);
    expect(renderer.frames).toHaveLength(0);

    Object.defineProperty(host, 'clientWidth', { value: 640 });
    Object.defineProperty(host, 'clientHeight', { value: 360 });
    observed.callback();
    loop.tick(200);
    expect(renderer.setSize).toHaveBeenCalledWith(640, 360, false);
    expect(renderer.frames).toHaveLength(1);
  });

  it('libère tout au nettoyage : boucle, observateur, écoute, canevas, moteur et contexte WebGL', () => {
    const loseContext = vi.fn();
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({ getExtension: () => ({ loseContext }) } as unknown as WebGL2RenderingContext);
    const { renderer, loop, host, cleanup } = mount();
    cleanup();
    getContext.mockRestore();

    expect(loseContext).toHaveBeenCalledOnce();
    expect(loop.stops).toBe(1);
    expect(observed.disconnect).toHaveBeenCalledOnce();
    expect(renderer.dispose).toHaveBeenCalledOnce();
    expect(host.querySelector('canvas')).toBeNull();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(loop.starts).toBe(1);
  });

  it('ne monte rien et ne lève aucune erreur sans WebGL', () => {
    const host = sizedHost();
    const { loop } = fakeLoop();
    const cleanup = mountScenery(host, {
      hour: () => 12.5,
      loop,
      createRenderer: () => {
        throw new Error('Error creating WebGL context.');
      },
    });

    expect(host.children).toHaveLength(0);
    expect(() => cleanup()).not.toThrow();
  });

  it('n’a pas de WebGL sous happy-dom : le moteur par défaut échoue sans bruit', () => {
    const host = sizedHost();
    const cleanup = mountScenery(host, {
      hour: () => 12.5,
      reducedMotion: () => true,
    });

    expect(host.children).toHaveLength(0);
    cleanup();
  });
});

describe('boucle et mouvement réduit par défaut', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('relaie requestAnimationFrame et l’annule à l’arrêt', () => {
    const callbacks: ((time: number) => void)[] = [];
    const cancel = vi.fn();
    vi.stubGlobal('requestAnimationFrame', (callback: (time: number) => void) => callbacks.push(callback));
    vi.stubGlobal('cancelAnimationFrame', cancel);
    const frame = vi.fn();
    const stop = animationLoop(frame);

    callbacks[0]?.(16);
    callbacks[1]?.(32);
    stop();

    expect(frame.mock.calls).toEqual([[16], [32]]);
    expect(callbacks).toHaveLength(3);
    expect(cancel).toHaveBeenCalledWith(3);
  });

  it('lit prefers-reduced-motion par défaut', () => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const host = document.createElement('div');
    Object.defineProperty(host, 'clientWidth', { value: 100 });
    Object.defineProperty(host, 'clientHeight', { value: 100 });
    const renderer = fakeRenderer();
    const loop = vi.fn();
    mountScenery(host, {
      hour: () => 12,
      createRenderer: () => renderer,
      loop,
    });

    expect(loop).not.toHaveBeenCalled();
    expect(renderer.frames).toHaveLength(1);
  });
});
