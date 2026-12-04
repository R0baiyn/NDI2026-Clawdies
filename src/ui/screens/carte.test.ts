// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MISSION, type Mission } from '../../domain/mission';
import type { TrackState } from '../../domain/track';
import { createMemoryStore } from '../../store/memory-store';
import type { MapView } from '../map/scene';
import { isUiScreen } from '../screen';
import type { Fix, GeoWatch } from '../geo';
import {
  canShow3D,
  carteScreen,
  clampTo,
  formatDuration,
  formatFix,
  NOT_SHARED_TEXT,
  screen,
  SHARE_EVERY_MS,
  SHARED_TEXT,
  trackFigures,
} from './carte';

const view: MapView = { setPosition: vi.fn(), setCamera: vi.fn(), resize: vi.fn(), dispose: vi.fn() };
const createMapView = vi.fn((): MapView => view);
vi.mock('../map/scene', () => ({ createMapView }));

const NBSP = String.fromCodePoint(0xa0);
/** Instants en heure du Namib (UTC+2), celle du verdict et du terminal. */
const AT_14H = Date.UTC(2026, 11, 3, 12, 5);

function mount(mission: Mission = MISSION, carte = screen): { root: HTMLElement; cleanup: () => void } {
  const root = document.createElement('div');
  const cleanup = carte.mount(root, {
    store: createMemoryStore({ now: () => AT_14H }),
    mission,
    rng: () => 0.5,
    now: () => AT_14H,
  });
  return { root, cleanup };
}

const figures = (root: HTMLElement): Record<string, string> =>
  Object.fromEntries(
    [...root.querySelectorAll('.carte__figure')].map((item) => [
      item.querySelector('dt')?.textContent,
      item.querySelector('dd')?.textContent,
    ]),
  );

function replayTo(root: HTMLElement, minute: number): void {
  const slider = root.querySelector<HTMLInputElement>('#carte-replay');
  if (!slider) throw new Error('curseur absent');
  slider.value = String(minute);
  slider.dispatchEvent(new Event('input'));
}

/** Simule un navigateur avec WebGL. */
function withWebGL(): void {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as RenderingContext);
}

function reducedMotion(matches: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: matches && query.includes('reduce') }));
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('écran carte', () => {
  it('respecte le contrat UiScreen', () => {
    expect(isUiScreen(screen)).toBe(true);
    expect(screen.id).toBe('carte');
  });

  it('affiche la météo de l’heure', () => {
    const text = mount().root.querySelector('[data-testid="carte-weather"]')?.textContent;

    expect(text).toContain(`14${NBSP}h`);
    expect(text).toContain(`air 47${NBSP}°C`);
    expect(text).toContain(`orage 5${NBSP}%`);
  });

  it('calcule la météo d’une heure absente des prévisions', () => {
    const text = mount({ ...MISSION, forecast: [] }).root.querySelector('[data-testid="carte-weather"]')?.textContent;

    expect(text).toContain(`air 47${NBSP}°C`);
  });

  it('montre le camp et ses coordonnées', () => {
    const caption = mount().root.querySelector('figcaption')?.textContent;

    expect(caption).toContain('Camp Sossus');
    expect(caption).toContain(`24,7°${NBSP}S 15,3°${NBSP}E`);
    const north = mount({ ...MISSION, camp: { name: 'Ailleurs', position: { lat: 10, lon: -3 } } });
    expect(north.root.querySelector('figcaption')?.textContent).toContain(`10°${NBSP}N 3°${NBSP}O`);
  });
});

describe('repli 2D', () => {
  it('s’affiche sans WebGL, avec le relief, la trace, le camp et la position', () => {
    const { root } = mount();
    const map = root.querySelector('[data-testid="carte-2d"]');

    expect(root.querySelector('[data-testid="carte-3d"]')).toBeNull();
    expect(map?.querySelectorAll('.carte__relief rect').length).toBeGreaterThan(100);
    expect(map?.querySelector('.carte__path')?.getAttribute('points')?.split(' ')).toHaveLength(MISSION.gpsTrace.length);
    expect(map?.querySelector('.carte__camp')).not.toBeNull();
    expect(map?.getAttribute('aria-label')).toContain('2D');
    expect(root.querySelector('figcaption')?.textContent).toContain('carré : camp');
    expect(createMapView).not.toHaveBeenCalled();
  });

  it('s’affiche aussi avec WebGL quand l’utilisateur réduit les animations', () => {
    withWebGL();
    reducedMotion(true);

    expect(mount().root.querySelector('[data-testid="carte-2d"]')).not.toBeNull();
  });

  it('déplace la position quand on rejoue la trace', () => {
    const { root } = mount();
    const marker = root.querySelector('.carte__marker');
    const atEnd = [marker?.getAttribute('cx'), marker?.getAttribute('cy')];
    replayTo(root, 90);

    expect([marker?.getAttribute('cx'), marker?.getAttribute('cy')]).not.toEqual(atEnd);
  });
});

describe('rejeu de la trace', () => {
  let root: HTMLElement;

  beforeEach(() => {
    root = mount().root;
  });

  it('ouvre sur le raid entier', () => {
    const values = figures(root);

    expect(values.Temps).toMatch(/^\d\sh\s\d\d$/u);
    expect(Number.parseFloat(values.Distance?.replace(',', '.') ?? '')).toBeGreaterThan(8);
    expect(values.Allure).toBe('En marche');
  });

  it('remet les chiffres à zéro au départ', () => {
    replayTo(root, 0);

    expect(figures(root)).toMatchObject({ Temps: `0${NBSP}h${NBSP}00`, Distance: `0${NBSP}km`, Pauses: '0' });
    expect(root.querySelector('#carte-replay')?.getAttribute('aria-valuetext')).toBe(`0${NBSP}h${NBSP}00, 0 km`);
  });

  it('dit quand l’explorateur est en pause', () => {
    const slider = root.querySelector<HTMLInputElement>('#carte-replay');
    const minutes = Array.from({ length: Number(slider?.max) }, (_, minute) => minute);
    const resting = minutes.find((minute) => {
      replayTo(root, minute);
      return figures(root).Allure === 'À l’ombre';
    });

    expect(resting).toBeGreaterThan(0);
  });

  it('marque montée et descente comme détails, masqués en mode fatigue', () => {
    const details = [...root.querySelectorAll('.carte__figures [data-detail] dt')].map((term) => term.textContent);

    expect(details).toEqual(['Montée', 'Descente']);
  });

  it('reste sans chiffres pour une mission sans trace', () => {
    const empty = mount({ ...MISSION, gpsTrace: [] }).root;

    expect(empty.querySelectorAll('.carte__figure')).toHaveLength(0);
  });
});

describe('vue 3D', () => {
  beforeEach(() => {
    withWebGL();
    reducedMotion(false);
  });

  it('charge la scène à la demande et place la position', async () => {
    const { root, cleanup } = mount();

    expect(root.querySelector('.carte__map')?.textContent).toContain('Chargement');
    await vi.waitFor(() => expect(root.querySelector('[data-testid="carte-3d"]')).not.toBeNull());
    const [, data] = createMapView.mock.calls[0] as unknown as [HTMLCanvasElement, { voxels: number[]; voxelSize: number; path: number[] }];
    expect(data.voxels).toHaveLength(60 * 40 * 3);
    expect(data.voxelSize).toBeGreaterThan(0);
    expect(data.path).toHaveLength(MISSION.gpsTrace.length * 3);
    expect(view.resize).toHaveBeenCalledWith(360, 240);
    expect(view.setPosition).toHaveBeenCalled();
    expect(root.querySelector('figcaption')?.textContent).toContain('relief en voxels exagéré ×4');

    globalThis.dispatchEvent(new Event('resize'));
    expect(view.resize).toHaveBeenCalledTimes(2);
    cleanup();
    expect(view.dispose).toHaveBeenCalledOnce();
  });

  it('libère la scène si l’écran est quitté pendant le chargement', async () => {
    mount().cleanup();

    await vi.waitFor(() => expect(view.dispose).toHaveBeenCalledOnce());
  });

  it('se replie en 2D si la scène échoue', async () => {
    createMapView.mockImplementationOnce(() => {
      throw new Error('WebGL perdu');
    });
    const { root } = mount();

    await vi.waitFor(() => expect(root.querySelector('[data-testid="carte-2d"]')).not.toBeNull());
  });

  it('ne se replie pas si l’écran est déjà quitté', async () => {
    createMapView.mockImplementationOnce(() => {
      throw new Error('WebGL perdu');
    });
    const { root, cleanup } = mount();
    cleanup();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(root.querySelector('[data-testid="carte-2d"]')).toBeNull();
  });
});

describe('canShow3D', () => {
  it('refuse sans contexte WebGL', () => {
    expect(canShow3D(document.createElement('canvas'))).toBe(false);
  });

  it('accepte WebGL 1 quand WebGL 2 manque', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (kind: string) => (kind === 'webgl' ? {} : null) as never,
    );

    expect(canShow3D(document.createElement('canvas'))).toBe(true);
  });
});

describe('formats', () => {
  it.each([
    [0, `0${NBSP}h${NBSP}00`],
    [65.4, `1${NBSP}h${NBSP}05`],
    [130, `2${NBSP}h${NBSP}10`],
  ])('écrit %d minutes « %s »', (minutes, text) => {
    expect(formatDuration(minutes)).toBe(text);
  });

  it('donne les chiffres utiles à l’explorateur, en français', () => {
    const state: TrackState = {
      minute: 75,
      position: { x: 0, z: 0 },
      altitude: 640,
      distanceKm: 4.26,
      climbM: 121.4,
      descentM: 80,
      pauses: 1,
      waterL: 1.05,
      resting: true,
    };

    expect(trackFigures(state).map(([label, value]) => `${label} ${value}`)).toEqual([
      `Temps 1${NBSP}h${NBSP}15`,
      `Distance 4,3${NBSP}km`,
      `Eau bue 1,1${NBSP}L`,
      'Pauses 1',
      `Montée 121${NBSP}m`,
      `Descente 80${NBSP}m`,
    ]);
  });
});

/** GPS simulé : le test envoie les relevés ou l'erreur quand il veut. */
function fakeGps() {
  let send: ((fix: Fix) => void) | undefined;
  let fail: ((message: string) => void) | undefined;
  const stop = vi.fn();
  const watch: GeoWatch = (onFix, onError) => {
    send = onFix;
    fail = onError;
    return stop;
  };
  return { watch, stop, send: (fix: Fix) => send?.(fix), fail: (message: string) => fail?.(message) };
}

const MONTPELLIER: Fix = { lat: 43.61, lon: 3.87, accuracy: 12, heading: null };
/** 500 m plus au nord : la position doit monter sur la carte. */
const NORTH: Fix = { ...MONTPELLIER, lat: 43.6145, heading: 0 };
const query = (root: HTMLElement, id: string): HTMLElement | null => root.querySelector(`[data-testid="${id}"]`);

describe('position réelle', () => {
  it('affiche les coordonnées et la précision, puis permet la simulation', () => {
    const gps = fakeGps();
    const { root, cleanup } = mount(MISSION, carteScreen(gps.watch));
    const toggle = query(root, 'carte-simulation');

    expect(query(root, 'carte-position')?.textContent).toBe('Recherche du GPS…');
    expect(toggle?.hasAttribute('disabled')).toBe(true);
    gps.send(NORTH);

    expect(query(root, 'carte-position')?.textContent).toBe(formatFix(NORTH));
    expect(query(root, 'carte-position')?.dataset.state).toBe('fix');
    expect(query(root, 'carte-accuracy')?.textContent).toBe(`Précision ±${NBSP}12${NBSP}m · cap 0°`);
    expect(toggle?.hasAttribute('disabled')).toBe(false);
    cleanup();
    expect(gps.stop).toHaveBeenCalledOnce();
  });

  it('dit pourquoi la position manque', () => {
    const gps = fakeGps();
    const { root } = mount(MISSION, carteScreen(gps.watch));

    gps.fail('Position refusée.');

    expect(query(root, 'carte-position')?.textContent).toBe('Position refusée.');
    expect(query(root, 'carte-position')?.dataset.state).toBe('message');
    expect(query(root, 'carte-simulation')?.hasAttribute('disabled')).toBe(true);
  });

  it('en simulation, part du camp et suit chaque mètre marché ; sans simulation, le rejeu reprend', () => {
    const gps = fakeGps();
    const { root } = mount(MISSION, carteScreen(gps.watch));
    const marker = root.querySelector('.carte__marker');
    const at = (): (string | null | undefined)[] => [marker?.getAttribute('cx'), marker?.getAttribute('cy')];
    const replay = at();
    const camp = [root.querySelector('.carte__camp')].map((rect) => [
      String(Number(rect?.getAttribute('x')) + 5),
      String(Number(rect?.getAttribute('y')) + 5),
    ])[0];
    gps.send(MONTPELLIER);
    const toggle = query(root, 'carte-simulation');

    toggle?.click();
    expect(toggle?.getAttribute('aria-pressed')).toBe('true');
    expect(at().map(Number)).toEqual(camp?.map(Number));

    gps.send(NORTH);
    expect(Number(at()[1])).toBeLessThan(Number(camp?.[1]));

    toggle?.click();
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');
    expect(at()).toEqual(replay);
  });

  it('en 3D, la caméra suit la position puis revient à la vue d’ensemble', async () => {
    withWebGL();
    reducedMotion(false);
    const gps = fakeGps();
    const { root } = mount(MISSION, carteScreen(gps.watch));
    await vi.waitFor(() => expect(root.querySelector('[data-testid="carte-3d"]')).not.toBeNull());
    gps.send(MONTPELLIER);

    query(root, 'carte-simulation')?.click();
    expect(view.setCamera).toHaveBeenCalledTimes(1);
    query(root, 'carte-simulation')?.click();

    expect(view.setCamera).toHaveBeenCalledTimes(2);
  });
});

describe('outils de position', () => {
  it.each([
    [{ lat: 43.61, lon: 3.87 }, `43,61000°${NBSP}N · 3,87000°${NBSP}E`],
    [{ lat: -24.73, lon: -15.29 }, `24,73000°${NBSP}S · 15,29000°${NBSP}O`],
  ])('écrit %o au mètre près', (point, text) => {
    expect(formatFix({ ...point, accuracy: 5, heading: null })).toBe(text);
  });

  it('garde un point dans le cadre de la carte', () => {
    const bounds = { minX: -1, maxX: 1, minZ: -2, maxZ: 2 };

    expect(clampTo(bounds, { x: 5, z: -9 })).toEqual({ x: 1, z: -2 });
    expect(clampTo(bounds, { x: 0.5, z: 0.5 })).toEqual({ x: 0.5, z: 0.5 });
  });
});

describe('partage de la position avec le QG', () => {
  function setup() {
    let clock = AT_14H;
    const store = createMemoryStore({ now: () => clock });
    const gps = fakeGps();
    const root = document.createElement('div');
    carteScreen(gps.watch).mount(root, { store, mission: MISSION, rng: () => 0.5, now: () => clock });
    return { root, store, gps, wait: (ms: number) => (clock += ms) };
  }

  it('rappelle en accent que le QG ne reçoit rien tant qu’on n’a pas accepté', () => {
    const { root, store, gps } = setup();
    gps.send(MONTPELLIER);

    const status = query(root, 'carte-share-status');
    expect(status?.textContent).toBe(NOT_SHARED_TEXT);
    expect(status?.dataset.shared).toBe('false');
    expect(store.getState().position.lat100).toBeNull();
  });

  it('envoie la position arrondie au km sur accord, puis au plus une fois par minute', () => {
    const { root, store, gps, wait } = setup();
    gps.send(MONTPELLIER);

    query(root, 'carte-share')?.click();
    expect(store.getState().position).toMatchObject({ lat100: 4361, lon100: 387 });
    expect(query(root, 'carte-share-status')?.textContent).toBe(SHARED_TEXT);

    const farther: Fix = { ...MONTPELLIER, lat: 43.7 };
    gps.send(farther);
    expect(store.getState().position.lat100).toBe(4361);
    wait(SHARE_EVERY_MS);
    gps.send(farther);
    expect(store.getState().position.lat100).toBe(4370);
  });

  it('efface la position chez le QG quand on arrête le partage', () => {
    const { root, store, gps } = setup();
    gps.send(MONTPELLIER);
    const share = query(root, 'carte-share');

    share?.click();
    share?.click();

    expect(share?.getAttribute('aria-pressed')).toBe('false');
    expect(store.getState().position.lat100).toBeNull();
    expect(query(root, 'carte-share-status')?.dataset.shared).toBe('false');
  });
});
