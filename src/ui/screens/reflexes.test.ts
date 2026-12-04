// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PADDLE_WIDTH, PADDLE_Y } from '../../domain/breakout';
import { MISSION } from '../../domain/mission';
import { createMemoryStore } from '../../store/memory-store';
import type { StateStore } from '../../store/store';
import type { Canvas2D } from '../breakout-view';
import { isUiScreen } from '../screen';
import { CANVAS_SIZE, createReflexesScreen, screen } from './reflexes';

const AT_14H = new Date(2026, 11, 3, 14, 5).getTime();
const SCALE = CANVAS_SIZE / 100;

/** Faux contexte 2D : retient les rectangles remplis, le reste ne fait rien. */
function fakeContext(): { context: Canvas2D; rects: number[][] } {
  const rects: number[][] = [];
  const target: Record<string, unknown> = { canvas: { width: CANVAS_SIZE, height: CANVAS_SIZE } };
  const context = new Proxy(target, {
    get: (object, key: string) =>
      key in object ? object[key] : (...args: number[]) => (key === 'fillRect' ? rects.push(args) : undefined),
    set: (object, key: string, value) => Reflect.set(object, key, value),
  }) as unknown as Canvas2D;
  return { context, rects };
}

interface Harness {
  root: HTMLElement;
  store: StateStore;
  tick: (dtMs: number) => void;
  stopLoop: ReturnType<typeof vi.fn>;
  paddleX: () => number;
  cleanup: () => void;
  get: (testId: string) => HTMLElement;
}

function mount(store: StateStore = createMemoryStore({ now: () => AT_14H })): Harness {
  let frame: ((dtMs: number) => void) | null = null;
  const stopLoop = vi.fn();
  const { context, rects } = fakeContext();
  const root = document.createElement('div');
  document.body.append(root);
  const cleanup = createReflexesScreen({
    loop: (next) => {
      frame = next;
      return stopLoop;
    },
    reducedMotion: () => true,
    canvasContext: () => context,
  }).mount(root, { store, mission: MISSION, rng: () => 0.5, now: () => AT_14H });
  const get = (testId: string): HTMLElement => {
    const element = root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    if (!element) throw new Error(testId);
    return element;
  };
  const paddleX = (): number => {
    const paddle = rects.filter((rect) => rect[1] === PADDLE_Y * SCALE).at(-1);
    return (paddle?.[0] ?? Number.NaN) / SCALE + PADDLE_WIDTH / 2;
  };
  return { root, store, tick: (dt) => frame?.(dt), stopLoop, paddleX, cleanup, get };
}

const key = (type: 'keydown' | 'keyup', name: string): boolean =>
  window.dispatchEvent(new KeyboardEvent(type, { key: name, cancelable: true }));

describe('écran réflexes', () => {
  let game: Harness;

  beforeEach(() => {
    game = mount();
  });

  afterEach(() => {
    game.cleanup();
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it('respecte le contrat UiScreen et dit à quoi sert le test', () => {
    expect(isUiScreen(screen)).toBe(true);
    expect(screen.id).toBe('reflexes');
    expect(game.root.textContent).toContain('À quoi sert ce test');
    expect(game.get('reflexes-field').closest('section')?.hidden).toBe(true);
  });

  it('ne démarre qu’au bouton Casser, y compris depuis l’extérieur', () => {
    expect(game.get('reflexes-field').closest('section')?.hidden).toBe(true);

    window.dispatchEvent(new Event('namib-casser'));

    expect(game.get('reflexes-hud').textContent).toMatch(/^30 s · 0\/\d+ briques/);
  });

  it('quitte à tout moment et rend les composants', () => {
    const piece = document.createElement('button');
    piece.classList.add('is-broken');
    document.body.append(piece);
    window.dispatchEvent(new Event('namib-casser'));

    window.dispatchEvent(new Event('namib-quitter'));

    expect(game.get('reflexes-field').closest('section')?.hidden).toBe(true);
    expect(piece.classList.contains('is-broken')).toBe(false);
    expect(game.get('reflexes-status').textContent).toBe('Partie quittée. Le site est intact.');
  });

  it('prend les composants visibles du site comme briques', () => {
    const piece = document.createElement('button');
    piece.dataset.breakable = '';
    piece.dataset.breakId = 'bouton-depart';
    document.body.append(piece);
    piece.getBoundingClientRect = () =>
      ({ left: 20, top: 10, width: 40, height: 20, right: 60, bottom: 30, x: 20, y: 10, toJSON: () => ({}) }) as DOMRect;
    game.get('reflexes-field').getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

    game.get('reflexes-start').click();

    expect(game.get('reflexes-hud').textContent).toBe('30 s · 0/1 briques · 0 balles perdues');
  });

  it('déroule une partie de 30 secondes et envoie le score de réflexes au QG', async () => {
    game.get('reflexes-start').click();
    expect(game.get('reflexes-hud').textContent).toMatch(/^30 s · 0\/\d+ briques/);

    for (let second = 0; second < 30; second++) game.tick(1000);

    expect(game.stopLoop).toHaveBeenCalled();
    await vi.waitFor(() => expect(game.store.getState().vigilance.reflexes).not.toBeNull());
    const score = game.store.getState().vigilance.reflexes;
    expect(game.get('reflexes-status').textContent).toContain(`Score de réflexes : ${score} sur 100.`);
    expect(game.get('reflexes-status').textContent).toContain('Score envoyé à Star Command.');
    expect(game.get('reflexes-restart').closest('div')?.hidden).toBe(false);
  });

  it('dit quand le score n’a pas pu partir', async () => {
    game.cleanup();
    const offline = createMemoryStore({ now: () => AT_14H });
    game = mount({ ...offline, send: () => Promise.resolve({ ok: false, error: 'serveur muet' }) });
    game.get('reflexes-start').click();
    game.tick(30_000);

    await vi.waitFor(() => expect(game.get('reflexes-status').textContent).toContain('Envoi impossible : serveur muet'));
  });

  it.each([
    ['la flèche droite', 1, () => key('keydown', 'ArrowRight')],
    ['la touche A', -1, () => key('keydown', 'a')],
    ['la souris', 1, () => pointer('pointermove', 'mouse', 0.95)],
    ['le doigt', -1, () => pointer('pointerdown', 'touch', 0.05)],
  ])('déplace la raquette avec %s', (_, direction, act) => {
    game.get('reflexes-start').click();
    const start = game.paddleX();
    act();
    game.tick(200);

    expect(Math.sign(game.paddleX() - start)).toBe(direction);
  });

  function pointer(type: string, pointerType: string, share: number): void {
    const canvas = game.get('reflexes-field');
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 0, 200, 200));
    canvas.dispatchEvent(new PointerEvent(type, { pointerType, clientX: 10 + share * 200 }));
  }

  it('laisse la raquette immobile quand le clavier est relâché ou que les deux sens s’annulent', () => {
    game.get('reflexes-start').click();
    const start = game.paddleX();
    key('keydown', 'ArrowLeft');
    key('keydown', 'd');
    game.tick(200);
    key('keyup', 'ArrowLeft');
    key('keyup', 'd');
    game.tick(200);

    expect(game.paddleX()).toBe(start);
    expect(key('keydown', 'x')).toBe(true);
  });

  it('ignore un pointeur sur un terrain sans taille', () => {
    game.get('reflexes-start').click();
    const start = game.paddleX();
    game.get('reflexes-field').dispatchEvent(new PointerEvent('pointermove', { clientX: 500 }));
    game.tick(200);

    expect(game.paddleX()).toBe(start);
  });

  it('se met en pause avec Échap et reprend', () => {
    game.get('reflexes-start').click();
    key('keydown', 'Escape');
    const frozen = game.get('reflexes-hud').textContent;
    game.tick(5000);

    expect(game.get('reflexes-hud').textContent).toBe(frozen);
    expect(game.get('reflexes-status').textContent).toContain('En pause');
    expect(game.get('reflexes-pause').textContent).toBe('Reprendre');

    key('keyup', 'Escape');
    key('keydown', 'Escape');
    game.tick(5000);
    expect(game.get('reflexes-hud').textContent).not.toBe(frozen);
    expect(game.get('reflexes-status').textContent).toBe('Reprise.');
  });

  it.each([
    ['le bouton', () => game.get('reflexes-pause').click()],
    ['la perte du focus', () => window.dispatchEvent(new Event('blur'))],
    [
      'l’onglet caché',
      () => {
        vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
        document.dispatchEvent(new Event('visibilitychange'));
      },
    ],
  ])('se met en pause par %s', (_, act) => {
    game.get('reflexes-start').click();
    act();

    expect(game.get('reflexes-pause').textContent).toBe('Reprendre');
  });

  it('ne se met pas en pause quand l’onglet redevient visible ou hors partie', () => {
    window.dispatchEvent(new Event('blur'));
    key('keydown', 'Escape');
    expect(game.get('reflexes-status').textContent).toBe('');

    game.get('reflexes-start').click();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(game.get('reflexes-pause').textContent).toBe('Pause');
  });

  it('offre une issue de secours : passer le test sans jouer, sans rien envoyer', () => {
    game.get('reflexes-skip').click();

    expect(game.get('reflexes-status').textContent).toBe('Test passé sans jouer : aucun score envoyé à Star Command.');
    expect(game.store.getState().vigilance.reflexes).toBeNull();
    expect(game.get('reflexes-restart').closest('div')?.hidden).toBe(false);
  });

  it('rejoue une nouvelle partie depuis le résultat', () => {
    game.get('reflexes-skip').click();
    game.get('reflexes-restart').click();

    expect(game.get('reflexes-hud').textContent).toMatch(/^30 s/);
    expect(game.get('reflexes-field').closest('section')?.hidden).toBe(false);
  });

  it('s’arrête et n’écoute plus le clavier une fois démonté', () => {
    game.get('reflexes-start').click();
    game.cleanup();

    expect(game.stopLoop).toHaveBeenCalled();
    expect(key('keydown', 'ArrowLeft')).toBe(true);
  });
});

describe('écran réflexes réel', () => {
  it('se lance avec la vraie boucle et le vrai canvas', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const root = document.createElement('div');
    const cleanup = screen.mount(root, {
      store: createMemoryStore({ now: () => AT_14H }),
      mission: MISSION,
      rng: () => 0.5,
      now: () => AT_14H,
    });
    root.querySelector<HTMLElement>('[data-testid="reflexes-start"]')?.click();
    cleanup();
    vi.unstubAllGlobals();

    expect(root.querySelector('[data-testid="reflexes-hud"]')?.textContent).toMatch(/^30 s/);
  });
});
