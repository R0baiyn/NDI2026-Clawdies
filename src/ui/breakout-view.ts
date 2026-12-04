/**
 * Dessin du casse-briques sur un canvas, à partir de l'état du domaine (`Game`).
 * Adaptateur fin : aucune règle de jeu ici, tout vient de `step`. Le terrain
 * abstrait (100 × 100) est mis à l'échelle du canvas ; les couleurs viennent des jetons CSS.
 */
import {
  BALL_RADIUS,
  FIELD,
  PADDLE_HEIGHT,
  PADDLE_WIDTH,
  PADDLE_Y,
  type Brick,
  type Game,
} from '../domain/breakout';
import type { Mission } from '../domain/mission';

/** Le sous-ensemble du contexte 2D utilisé : un faux suffit dans les tests. */
export type Canvas2D = Pick<
  CanvasRenderingContext2D,
  | 'canvas'
  | 'save'
  | 'restore'
  | 'translate'
  | 'clearRect'
  | 'fillRect'
  | 'strokeRect'
  | 'fillText'
  | 'beginPath'
  | 'arc'
  | 'fill'
  | 'fillStyle'
  | 'strokeStyle'
  | 'globalAlpha'
  | 'font'
  | 'textAlign'
  | 'textBaseline'
  | 'lineWidth'
>;

export interface Palette {
  readonly bg: string;
  readonly text: string;
  readonly muted: string;
  readonly accent: string;
  readonly onAccent: string;
  readonly warn: string;
  readonly danger: string;
  readonly info: string;
}

const TOKENS: Readonly<Record<keyof Palette, string>> = {
  bg: '--color-surface',
  text: '--color-text',
  muted: '--color-muted',
  accent: '--color-accent',
  onAccent: '--color-on-accent',
  warn: '--color-warn',
  danger: '--color-danger',
  info: '--color-info',
};

/** Lit la palette dans les jetons CSS du thème courant (jour, nuit, fatigue). */
export function readPalette(element: Element): Palette {
  const style = getComputedStyle(element);
  const entries = Object.entries(TOKENS).map(([key, token]) => [key, style.getPropertyValue(token).trim()]);
  return Object.fromEntries(entries) as unknown as Palette;
}

/** Étiquette d'une brique : l'heure et la température du sol, ou la tâche en retard. */
export function brickLabel(brick: Brick, mission: Mission): string {
  const [, key = ''] = /^[a-z]+-(.+)$/.exec(brick.id) ?? [];
  if (brick.kind === 'task') return key;
  const forecast = mission.forecast.find((hour) => String(hour.hour) === key);
  return forecast ? `${key}h ${Math.round(forecast.groundTemp)}°` : `${key}h`;
}

/** Durée de l'effet de casse, en ms. */
export const BREAK_EFFECT_MS = 400;
/** Amplitude de la secousse, en unités du terrain. */
const SHAKE = 0.8;
const SHARDS = 4;
const SHARD_FALL = 12;

interface Debris {
  readonly brick: Brick;
  ageMs: number;
}

export interface ViewOptions {
  readonly mission: Mission;
  readonly palette: Palette;
  /** `prefers-reduced-motion` : ni secousse ni éclats, seulement un contour qui s'efface. */
  readonly reducedMotion: boolean;
  /** Les briques sont les composants déjà à l'écran : on ne dessine que la balle et la raquette. */
  readonly showBricks?: boolean;
}

export interface BreakoutView {
  /** Dessine la partie ; `dtMs` fait vieillir les effets de casse. */
  draw(game: Game, dtMs: number): void;
}

function brickColor(brick: Brick, palette: Palette): string {
  if (brick.kind === 'task') return palette.info;
  if (brick.hp >= 3) return palette.danger;
  return brick.hp === 2 ? palette.warn : palette.accent;
}

export function createBreakoutView(context: Canvas2D, { mission, palette, reducedMotion, showBricks = true }: ViewOptions): BreakoutView {
  const scale = context.canvas.width / FIELD;
  let previous: readonly Brick[] = [];
  let debris: Debris[] = [];

  const rect = (x: number, y: number, w: number, h: number): void =>
    context.fillRect(x * scale, y * scale, w * scale, h * scale);

  function drawBrick(brick: Brick): void {
    context.fillStyle = brickColor(brick, palette);
    rect(brick.x, brick.y, brick.w, brick.h);
    context.fillStyle = palette.onAccent;
    context.fillText(
      brickLabel(brick, mission),
      (brick.x + brick.w / 2) * scale,
      (brick.y + brick.h / 2) * scale,
      brick.w * scale,
    );
  }

  function drawDebris({ brick, ageMs }: Debris): void {
    const progress = ageMs / BREAK_EFFECT_MS;
    context.globalAlpha = 1 - progress;
    if (reducedMotion) {
      context.strokeStyle = brickColor(brick, palette);
      context.strokeRect(brick.x * scale, brick.y * scale, brick.w * scale, brick.h * scale);
    } else {
      context.fillStyle = brickColor(brick, palette);
      const width = brick.w / SHARDS;
      for (let shard = 0; shard < SHARDS; shard++) {
        rect(brick.x + shard * width, brick.y + progress * SHARD_FALL * (1 + (shard % 2)), width - 0.5, brick.h / 2);
      }
    }
    context.globalAlpha = 1;
  }

  return {
    draw(game, dtMs) {
      const remaining = new Set(game.bricks.map((brick) => brick.id));
      const broken = previous.filter((brick) => !remaining.has(brick.id));
      previous = game.bricks;
      debris = [
        ...debris.map((item) => ({ ...item, ageMs: item.ageMs + dtMs })),
        ...broken.map((brick) => ({ brick, ageMs: 0 })),
      ].filter((item) => item.ageMs < BREAK_EFFECT_MS);
      const shaking = !reducedMotion && debris.some((item) => item.ageMs < BREAK_EFFECT_MS / 4);

      context.save();
      context.clearRect(0, 0, context.canvas.width, context.canvas.height);
      if (showBricks) {
        context.fillStyle = palette.bg;
        rect(0, 0, FIELD, FIELD);
      }
      if (shaking && showBricks) context.translate(SHAKE * scale, -SHAKE * scale);
      context.font = `700 ${Math.round(2.6 * scale)}px Bahnschrift, 'Arial Narrow', sans-serif`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.lineWidth = Math.max(1, scale / 2);
      if (showBricks) {
        game.bricks.forEach(drawBrick);
        debris.forEach(drawDebris);
      }
      context.fillStyle = palette.text;
      rect(game.paddleX - PADDLE_WIDTH / 2, PADDLE_Y, PADDLE_WIDTH, PADDLE_HEIGHT);
      context.beginPath();
      context.arc(game.ball.x * scale, game.ball.y * scale, BALL_RADIUS * scale, 0, 2 * Math.PI);
      context.fill();
      context.restore();
    },
  };
}

/** Boucle d'animation : appelle `frame` avec le temps écoulé ; renvoie l'arrêt. */
export type AnimationLoop = (frame: (dtMs: number) => void) => () => void;

/** Boucle réelle, sur `requestAnimationFrame` (pas d'à-coup après un onglet caché : 100 ms au plus). */
export const animationFrameLoop: AnimationLoop = (frame) => {
  let last: number | null = null;
  let id = requestAnimationFrame(function tick(time) {
    frame(last === null ? 0 : Math.min(100, time - last));
    last = time;
    id = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(id);
};
