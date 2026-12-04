/**
 * Test de réflexes : un casse-briques de 30 secondes dont les briques sont les
 * données du jour (une par heure de prévision, une par tâche en retard).
 * Règles pures : ni horloge ni hasard ici, le temps arrive par `dtMs` et le
 * hasard par un `Rng` (une seule fois, pour l'angle de la première balle).
 * Unités abstraites : le terrain fait 100 sur 100, l'interface fait l'échelle.
 */
import type { Mission } from './mission';
import type { Rng } from './rng';

export const FIELD = 100;
export const GAME_DURATION_MS = 30_000;
export const BALL_RADIUS = 1.5;
/** Vitesse de la balle, en unités par seconde (constante tout au long de la partie). */
export const BALL_SPEED = 55;
export const PADDLE_SPEED = 90;
export const PADDLE_WIDTH = 20;
export const PADDLE_HEIGHT = 2;
/** Ordonnée du haut de la raquette. */
export const PADDLE_Y = 93;

const BRICK_COLUMNS = 8;
const BRICK_WIDTH = 12;
const BRICK_HEIGHT = 5;
const BRICK_TOP = 8;
const BRICK_PITCH_X = FIELD / BRICK_COLUMNS;
const BRICK_PITCH_Y = BRICK_HEIGHT + 1;

/** Plus petit pas de simulation : la balle avance de 0,55 au plus, moins que son rayon. */
const MAX_SUBSTEP_MS = 10;
const DEGREE = Math.PI / 180;
const MAX_BOUNCE_ANGLE = 60 * DEGREE;
const FIRST_SERVE_SPREAD = 70 * DEGREE;
const NEW_SERVE_ANGLE = 20 * DEGREE;

/** Briques cassées 60 %, balles perdues 20 % (nulles à 5 pertes), régularité 20 %. */
const WEIGHT_BROKEN = 0.6;
const WEIGHT_LOST = 0.2;
const WEIGHT_REGULARITY = 0.2;
const LOST_BALLS_FOR_ZERO = 5;

export type BrickKind = 'hour' | 'task';
export type GameStatus = 'playing' | 'won' | 'timeout';

export interface Brick {
  /** `heure-14` ou `tache-citerne` : sert de clé à l'interface. */
  readonly id: string;
  readonly kind: BrickKind;
  /** Coin haut gauche et taille, en unités du terrain. */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Coups restants avant de casser. */
  readonly hp: number;
  /** Coups au départ, pour teinter la brique selon sa dureté. */
  readonly maxHp: number;
}

export interface Ball {
  readonly x: number;
  readonly y: number;
  /** Vitesse en unités par seconde ; l'axe y descend. */
  readonly vx: number;
  readonly vy: number;
}

export interface Game {
  readonly bricks: readonly Brick[];
  /** Abscisse du centre de la raquette. */
  readonly paddleX: number;
  readonly ball: Ball;
  readonly elapsedMs: number;
  readonly status: GameStatus;
  readonly totalBricks: number;
  readonly broken: number;
  readonly lost: number;
  /** Instants (ms de jeu) où la raquette a renvoyé la balle. */
  readonly returnTimes: readonly number[];
}

export interface Input {
  /** Raquette : de -1 (pleine vitesse à gauche) à 1 (pleine vitesse à droite). */
  readonly move: number;
}

export interface GameOptions {
  /** Tâches en retard, une brique chacune ; par défaut toutes celles de la mission. */
  readonly lateTaskIds?: readonly string[];
  /** Briques déjà placées : les composants du site, mesurés par l'écran. */
  readonly bricks?: readonly Brick[];
}

/** Dureté d'une brique d'heure d'après la température du sol : 1, 2 ou 3 coups. */
function hardness(groundTemp: number): number {
  if (groundTemp >= 55) return 3;
  return groundTemp >= 35 ? 2 : 1;
}

function placeBrick(index: number, id: string, kind: BrickKind, hp: number): Brick {
  return {
    id,
    kind,
    x: (index % BRICK_COLUMNS) * BRICK_PITCH_X + (BRICK_PITCH_X - BRICK_WIDTH) / 2,
    y: BRICK_TOP + Math.floor(index / BRICK_COLUMNS) * BRICK_PITCH_Y,
    w: BRICK_WIDTH,
    h: BRICK_HEIGHT,
    hp,
    maxHp: hp,
  };
}

function launch(x: number, angle: number): Ball {
  return {
    x,
    y: PADDLE_Y - BALL_RADIUS,
    vx: BALL_SPEED * Math.sin(angle),
    vy: -BALL_SPEED * Math.cos(angle),
  };
}

export function createGame(mission: Mission, rng: Rng, options: GameOptions = {}): Game {
  const late = options.lateTaskIds ?? mission.tasks.map((task) => task.id);
  const specs: [string, BrickKind, number][] = [
    ...mission.forecast.map((hour): [string, BrickKind, number] => [
      `heure-${hour.hour}`,
      'hour',
      hardness(hour.groundTemp),
    ]),
    ...mission.tasks
      .filter((task) => late.includes(task.id))
      .map((task): [string, BrickKind, number] => [`tache-${task.id}`, 'task', 1]),
  ];
  const bricks = options.bricks ? [...options.bricks] : specs.map(([id, kind, hp], index) => placeBrick(index, id, kind, hp));
  return {
    bricks,
    paddleX: FIELD / 2,
    ball: launch(FIELD / 2, (rng() - 0.5) * FIRST_SERVE_SPREAD),
    elapsedMs: 0,
    status: 'playing',
    totalBricks: bricks.length,
    broken: 0,
    lost: 0,
    returnTimes: [],
  };
}

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** Copie de travail d'un pas : modifiée sur place, jamais exposée. */
interface Run {
  bricks: Brick[];
  paddleX: number;
  ball: Mutable<Ball>;
  elapsedMs: number;
  broken: number;
  lost: number;
  returnTimes: number[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function bounceOnWalls(ball: Mutable<Ball>): void {
  if (ball.x < BALL_RADIUS) {
    ball.x = BALL_RADIUS;
    ball.vx = Math.abs(ball.vx);
  } else if (ball.x > FIELD - BALL_RADIUS) {
    ball.x = FIELD - BALL_RADIUS;
    ball.vx = -Math.abs(ball.vx);
  }
  if (ball.y < BALL_RADIUS) {
    ball.y = BALL_RADIUS;
    ball.vy = Math.abs(ball.vy);
  }
}

function bounceOnPaddle(run: Run): void {
  const { ball } = run;
  const halfWidth = PADDLE_WIDTH / 2;
  const touches =
    ball.vy > 0 &&
    ball.y + BALL_RADIUS >= PADDLE_Y &&
    ball.y - BALL_RADIUS <= PADDLE_Y + PADDLE_HEIGHT &&
    Math.abs(ball.x - run.paddleX) <= halfWidth + BALL_RADIUS;
  if (!touches) return;
  // Plus la balle touche loin du centre, plus elle repart de travers.
  const offset = clamp((ball.x - run.paddleX) / halfWidth, -1, 1);
  Object.assign(ball, launch(ball.x, offset * MAX_BOUNCE_ANGLE));
  run.returnTimes.push(run.elapsedMs);
}

/** Rebond sur l'axe où la balle est le plus loin du centre de la brique (en demi-côtés). */
function bounceOnBrick(ball: Mutable<Ball>, brick: Brick): void {
  const dx = ball.x - (brick.x + brick.w / 2);
  const dy = ball.y - (brick.y + brick.h / 2);
  if (Math.abs(dx) / brick.w > Math.abs(dy) / brick.h) {
    const side = dx < 0 ? -1 : 1;
    ball.vx = side * Math.abs(ball.vx);
    ball.x = brick.x + brick.w / 2 + side * (brick.w / 2 + BALL_RADIUS);
  } else {
    const side = dy < 0 ? -1 : 1;
    ball.vy = side * Math.abs(ball.vy);
    ball.y = brick.y + brick.h / 2 + side * (brick.h / 2 + BALL_RADIUS);
  }
}

function overlapsBrick(ball: Ball, brick: Brick): boolean {
  const nearestX = clamp(ball.x, brick.x, brick.x + brick.w);
  const nearestY = clamp(ball.y, brick.y, brick.y + brick.h);
  return (ball.x - nearestX) ** 2 + (ball.y - nearestY) ** 2 < BALL_RADIUS ** 2;
}

/** Une seule brique touchée par pas : la première du mur. */
function hitBrick(run: Run): void {
  const index = run.bricks.findIndex((brick) => overlapsBrick(run.ball, brick));
  const brick = run.bricks[index];
  if (!brick) return;
  bounceOnBrick(run.ball, brick);
  if (brick.hp > 1) {
    run.bricks[index] = { ...brick, hp: brick.hp - 1 };
  } else {
    run.bricks.splice(index, 1);
    run.broken += 1;
  }
}

/** Balle perdue : une nouvelle part de la raquette, d'un côté puis de l'autre. */
function loseBall(run: Run): void {
  run.lost += 1;
  const side = run.lost % 2 === 0 ? -1 : 1;
  run.ball = launch(run.paddleX, side * NEW_SERVE_ANGLE);
}

function advance(run: Run, move: number, seconds: number): void {
  const halfWidth = PADDLE_WIDTH / 2;
  run.paddleX = clamp(run.paddleX + move * PADDLE_SPEED * seconds, halfWidth, FIELD - halfWidth);
  run.ball.x += run.ball.vx * seconds;
  run.ball.y += run.ball.vy * seconds;
  bounceOnWalls(run.ball);
  if (run.ball.y - BALL_RADIUS > FIELD) {
    loseBall(run);
    return;
  }
  bounceOnPaddle(run);
  hitBrick(run);
}

function statusOf(bricks: readonly Brick[], elapsedMs: number): GameStatus {
  if (bricks.length === 0) return 'won';
  return elapsedMs >= GAME_DURATION_MS ? 'timeout' : 'playing';
}

/**
 * Fait avancer la partie de `dtMs` avec une entrée constante. Le pas est
 * découpé en tranches de 10 ms au plus : la balle ne traverse jamais une brique,
 * quel que soit `dtMs`. Ne modifie pas `game` ; une partie finie est rendue telle quelle.
 */
export function step(game: Game, input: Input, dtMs: number): Game {
  if (game.status !== 'playing' || !Number.isFinite(dtMs) || dtMs <= 0) return game;
  const remaining = GAME_DURATION_MS - game.elapsedMs;
  const timeUp = dtMs >= remaining;
  const duration = timeUp ? remaining : dtMs;
  const move = Number.isFinite(input.move) ? clamp(input.move, -1, 1) : 0;
  const run: Run = {
    bricks: [...game.bricks],
    paddleX: game.paddleX,
    ball: { ...game.ball },
    elapsedMs: game.elapsedMs,
    broken: game.broken,
    lost: game.lost,
    returnTimes: [...game.returnTimes],
  };
  const slices = Math.ceil(duration / MAX_SUBSTEP_MS);
  const sliceMs = duration / slices;
  for (let slice = 1; slice <= slices && run.bricks.length > 0; slice++) {
    run.elapsedMs = game.elapsedMs + sliceMs * slice;
    advance(run, move, sliceMs / 1000);
  }
  if (timeUp && run.bricks.length > 0) run.elapsedMs = GAME_DURATION_MS;
  return {
    ...game,
    bricks: run.bricks,
    paddleX: run.paddleX,
    ball: run.ball,
    elapsedMs: run.elapsedMs,
    status: statusOf(run.bricks, run.elapsedMs),
    broken: run.broken,
    lost: run.lost,
    returnTimes: run.returnTimes,
  };
}

/** Régularité des renvois, de 0 à 1 : 1 moins la variation des écarts entre deux renvois. */
function regularity(returnTimes: readonly number[]): number {
  const gaps = returnTimes.slice(1).map((time, index) => time - (returnTimes[index] ?? 0));
  if (gaps.length < 2) return 0;
  const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  if (mean <= 0) return 0;
  const variance = gaps.reduce((sum, gap) => sum + (gap - mean) ** 2, 0) / gaps.length;
  return clamp(1 - Math.sqrt(variance) / mean, 0, 1);
}

/** Score de réflexes, entier de 0 à 100, d'après la partie en cours ou finie. */
export function reflexScore(game: Game): number {
  const brokenShare = game.totalBricks === 0 ? 0 : game.broken / game.totalBricks;
  const keptBalls = 1 - Math.min(game.lost, LOST_BALLS_FOR_ZERO) / LOST_BALLS_FOR_ZERO;
  const score =
    WEIGHT_BROKEN * brokenShare + WEIGHT_LOST * keptBalls + WEIGHT_REGULARITY * regularity(game.returnTimes);
  return Math.round(100 * score);
}
