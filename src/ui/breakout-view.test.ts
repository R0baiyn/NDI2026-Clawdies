// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGame, type Brick, type Game } from '../domain/breakout';
import { MISSION } from '../domain/mission';
import {
  animationFrameLoop,
  BREAK_EFFECT_MS,
  brickLabel,
  createBreakoutView,
  readPalette,
  type Canvas2D,
  type Palette,
} from './breakout-view';

const PALETTE: Palette = {
  bg: 'bg',
  text: 'text',
  muted: 'muted',
  accent: 'accent',
  onAccent: 'on-accent',
  warn: 'warn',
  danger: 'danger',
  info: 'info',
};

type Call = [name: string, ...args: unknown[]];

/** Faux contexte 2D : enregistre chaque appel avec la couleur et l'opacité du moment. */
function fakeContext(width = 400): { context: Canvas2D; calls: Call[] } {
  const calls: Call[] = [];
  const state: Record<string, unknown> = { canvas: { width, height: width }, globalAlpha: 1 };
  const context = new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => calls.push([key, target.fillStyle, target.globalAlpha, ...args]);
    },
    set(target, key: string, value) {
      target[key] = value;
      return true;
    },
  }) as unknown as Canvas2D;
  return { context, calls };
}

const named = (calls: Call[], name: string): Call[] => calls.filter(([call]) => call === name);
/** Un éclat : un quart de brique en largeur, une demie en hauteur (terrain à l'échelle 4). */
const isShard = (call: Call): boolean => call[1] === 'danger' && call[6] === 10;
const game = createGame(MISSION, () => 0.5);
const brick = (id: string): Brick => {
  const found = game.bricks.find((item) => item.id === id);
  if (!found) throw new Error(id);
  return found;
};
const without = (from: Game, id: string): Game => ({ ...from, bricks: from.bricks.filter((item) => item.id !== id) });

describe('étiquettes des briques', () => {
  it.each([
    ['heure-14', '14h 70°'],
    ['heure-3', '3h 15°'],
    ['tache-citerne', 'citerne'],
  ])('%s porte « %s »', (id, label) => {
    expect(brickLabel(brick(id), MISSION)).toBe(label);
  });

  it('arrondit la température du sol au degré', () => {
    const forecast = MISSION.forecast.map((hour) => (hour.hour === 14 ? { ...hour, groundTemp: 61.6 } : hour));

    expect(brickLabel(brick('heure-14'), { ...MISSION, forecast })).toBe('14h 62°');
  });

  it('se contente de l’heure quand la prévision manque', () => {
    expect(brickLabel(brick('heure-14'), { ...MISSION, forecast: [] })).toBe('14h');
  });
});

describe('dessin de la partie', () => {
  it('dessine chaque brique avec son étiquette, la raquette et la balle, à l’échelle', () => {
    const { context, calls } = fakeContext(200);
    createBreakoutView(context, { mission: MISSION, palette: PALETTE, reducedMotion: false }).draw(game, 16);

    const labels = named(calls, 'fillText').map((call) => call[3]);
    expect(labels).toHaveLength(game.bricks.length);
    expect(labels).toContain('14h 70°');
    expect(labels).toContain('journal');
    const [, color, , x, y] = named(calls, 'arc')[0] ?? [];
    expect(color).toBe('text');
    expect([x, y]).toEqual([game.ball.x * 2, game.ball.y * 2]);
  });

  it.each([
    ['heure-3', 'accent'],
    ['heure-9', 'warn'],
    ['heure-14', 'danger'],
    ['tache-citerne', 'info'],
  ])('teinte %s selon sa dureté ou sa nature (%s)', (id, color) => {
    const { context, calls } = fakeContext();
    const target = brick(id);
    createBreakoutView(context, { mission: MISSION, palette: PALETTE, reducedMotion: false }).draw(game, 16);

    const fill = named(calls, 'fillRect').find((call) => call[3] === target.x * 4 && call[4] === target.y * 4);
    expect(fill?.[1]).toBe(color);
  });

  it('fait voler des éclats et secoue le terrain quand une brique casse, puis les efface', () => {
    const { context, calls } = fakeContext();
    const view = createBreakoutView(context, { mission: MISSION, palette: PALETTE, reducedMotion: false });
    view.draw(game, 16);
    calls.length = 0;
    view.draw(without(game, 'heure-14'), 16);

    expect(named(calls, 'translate')).toHaveLength(1);
    expect(named(calls, 'fillRect').filter(isShard)).toHaveLength(4);

    calls.length = 0;
    view.draw(without(game, 'heure-14'), BREAK_EFFECT_MS);
    expect(named(calls, 'translate')).toHaveLength(0);
    expect(named(calls, 'fillRect').some(isShard)).toBe(false);
  });

  it('avec prefers-reduced-motion : ni secousse ni éclats, un contour qui s’efface sur place', () => {
    const { context, calls } = fakeContext();
    const view = createBreakoutView(context, { mission: MISSION, palette: PALETTE, reducedMotion: true });
    view.draw(game, 16);
    view.draw(without(game, 'heure-14'), 16);

    expect(named(calls, 'translate')).toHaveLength(0);
    expect(named(calls, 'fillRect').some(isShard)).toBe(false);
    expect(named(calls, 'strokeRect')).toHaveLength(1);
  });
});

describe('palette et boucle', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('lit les couleurs dans les jetons CSS', () => {
    const element = document.createElement('div');
    element.style.setProperty('--color-accent', ' #8e3e14 ');
    document.body.append(element);

    expect(readPalette(element).accent).toBe('#8e3e14');
  });

  it('donne à chaque image le temps écoulé, borné à 100 ms, et s’arrête', () => {
    const ticks: FrameRequestCallback[] = [];
    const cancel = vi.fn();
    vi.stubGlobal('requestAnimationFrame', (tick: FrameRequestCallback) => ticks.push(tick));
    vi.stubGlobal('cancelAnimationFrame', cancel);
    const frames: number[] = [];
    const stop = animationFrameLoop((dt) => frames.push(dt));
    for (const time of [1000, 1016, 5000]) ticks.at(-1)?.(time);
    stop();

    expect(frames).toEqual([0, 16, 100]);
    expect(cancel).toHaveBeenCalledWith(4);
  });
});
