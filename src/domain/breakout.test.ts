import { describe, expect, it } from 'vitest';
import {
  BALL_RADIUS,
  BALL_SPEED,
  FIELD,
  GAME_DURATION_MS,
  PADDLE_WIDTH,
  PADDLE_Y,
  createGame,
  reflexScore,
  step,
  type Ball,
  type Brick,
  type Game,
} from './breakout';
import { MISSION } from './mission';
import type { Rng } from './rng';

const STRAIGHT: Rng = () => 0.5;
const STILL = { move: 0 };

/** Petit générateur à graine : rejouable, sans `Math.random()`. */
function seededRng(seed: number): Rng {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

function brick(overrides: Partial<Brick> = {}): Brick {
  return { id: 'b', kind: 'hour', x: 40, y: 40, w: 20, h: 5, hp: 1, maxHp: 1, ...overrides };
}

/** Partie sur mesure : une brique loin de la balle, la balle où l'on veut. */
function arena(ball: Partial<Ball>, overrides: Partial<Game> = {}): Game {
  const game = createGame(MISSION, STRAIGHT);
  return {
    ...game,
    bricks: [brick({ hp: 99, maxHp: 99 })],
    totalBricks: 1,
    ball: { x: 50, y: 20, vx: 0, vy: 0, ...ball },
    ...overrides,
  };
}

describe('createGame', () => {
  const game = createGame(MISSION, STRAIGHT);

  it('pose une brique par heure et une par tâche en retard', () => {
    expect(game.bricks).toHaveLength(24 + MISSION.tasks.length);
    expect(game.totalBricks).toBe(game.bricks.length);
    expect(game.bricks.filter((b) => b.kind === 'hour')).toHaveLength(24);
    expect(game.status).toBe('playing');
  });

  it.each([
    [14, 3],
    [8, 2],
    [2, 1],
  ])("la brique de %ih a %i coups : plus l'heure est chaude, plus elle est dure", (hour, hp) => {
    expect(game.bricks.find((b) => b.id === `heure-${hour}`)?.hp).toBe(hp);
  });

  it('ne pose que les tâches en retard demandées', () => {
    const partial = createGame(MISSION, STRAIGHT, { lateTaskIds: ['citerne', 'toile'] });

    expect(partial.bricks.filter((b) => b.kind === 'task').map((b) => b.id)).toEqual([
      'tache-citerne',
      'tache-toile',
    ]);
    expect(createGame(MISSION, STRAIGHT, { lateTaskIds: [] }).bricks).toHaveLength(24);
  });

  it('range les briques dans le terrain, sans se chevaucher', () => {
    for (const [index, a] of game.bricks.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x + a.w).toBeLessThanOrEqual(FIELD);
      expect(a.y + a.h).toBeLessThan(PADDLE_Y);
      for (const b of game.bricks.slice(index + 1)) {
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart).toBe(true);
      }
    }
  });

  it.each([
    [0, -1],
    [0.5, 0],
    [0.999, 1],
  ])('avec un tirage de %f, la balle part vers la %i (gauche -1, droite 1)', (draw, side) => {
    const { ball } = createGame(MISSION, () => draw);

    expect(Math.sign(Math.round(ball.vx * 1000) / 1000)).toBe(side);
    expect(ball.vy).toBeLessThan(0);
    expect(Math.hypot(ball.vx, ball.vy)).toBeCloseTo(BALL_SPEED);
  });
});

describe('rebonds sur les bords', () => {
  const r = BALL_RADIUS;
  it.each([
    ['gauche', { x: r + 0.2, y: 20, vx: -50, vy: 0 }, 'vx', 1],
    ['droit', { x: FIELD - r - 0.2, y: 20, vx: 50, vy: 0 }, 'vx', -1],
    ['haut', { x: 50, y: r + 0.2, vx: 0, vy: -50 }, 'vy', 1],
  ] as const)('bord %s', (_edge, ball, axis, sign) => {
    const next = step(arena(ball), STILL, 100);

    expect(Math.sign(next.ball[axis])).toBe(sign);
    expect(Math.abs(next.ball[axis])).toBe(50);
    expect(next.ball.x).toBeGreaterThanOrEqual(r);
    expect(next.ball.x).toBeLessThanOrEqual(FIELD - r);
    expect(next.ball.y).toBeGreaterThanOrEqual(r);
  });
});

describe('raquette', () => {
  it.each([
    ['au centre', 0, 0],
    ['à droite', 9, 1],
    ['à gauche', -9, -1],
  ])('renvoie la balle %s', (_where, offset, side) => {
    const game = arena({ x: 50 + offset, y: PADDLE_Y - 2, vx: 0, vy: 40 });

    const next = step(game, STILL, 100);

    expect(next.ball.vy).toBeLessThan(0);
    expect(Math.sign(Math.round(next.ball.vx))).toBe(side);
    expect(Math.hypot(next.ball.vx, next.ball.vy)).toBeCloseTo(BALL_SPEED);
    expect(next.returnTimes).toHaveLength(1);
    expect(next.lost).toBe(0);
  });

  it.each([
    ['gauche', -1, PADDLE_WIDTH / 2],
    ['droite', 1, FIELD - PADDLE_WIDTH / 2],
  ])('se déplace vers la %s et reste dans le terrain', (_side, move, edge) => {
    const next = step(arena({}), { move }, 5000);

    expect(next.paddleX).toBe(edge);
  });

  it.each([
    ['trop grande', 5, 1],
    ['absente', Number.NaN, 0],
  ])('entrée %s : bornée ou ignorée', (_label, move, factor) => {
    const next = step(arena({}), { move }, 100);

    expect(next.paddleX).toBeCloseTo(50 + factor * 9);
  });

  it('laisse tomber la balle à côté : balle perdue, une nouvelle part de la raquette', () => {
    const game = arena({ x: 10, y: FIELD + 1, vx: 0, vy: 60 }, { paddleX: 80 });

    const next = step(game, STILL, 10);

    expect(next.lost).toBe(1);
    expect(next.returnTimes).toHaveLength(0);
    expect(next.ball.y).toBe(PADDLE_Y - BALL_RADIUS);
    expect(next.ball.vy).toBeLessThan(0);
    expect(next.ball.x).toBe(80);
  });

  it('alterne le côté de la nouvelle balle à chaque perte', () => {
    const lose = (lost: number) =>
      step(arena({ x: 10, y: FIELD + 1, vx: 0, vy: 60 }, { paddleX: 80, lost }), STILL, 10).ball.vx;

    expect(lose(0)).toBeGreaterThan(0);
    expect(lose(1)).toBeLessThan(0);
  });
});

describe('briques', () => {
  /** Balle sous une brique à `hp` coups, qui la touche en montant. */
  const below = (hp: number, game: Partial<Game> = {}): Game =>
    arena({ x: 50, y: 47, vx: 0, vy: -40 }, { bricks: [brick({ hp, maxHp: 3 })], totalBricks: 1, ...game });

  it('casse une brique à un coup et renvoie la balle vers le bas', () => {
    const next = step(below(1), STILL, 100);

    expect(next.bricks).toHaveLength(0);
    expect(next.broken).toBe(1);
    expect(next.ball.vy).toBeGreaterThan(0);
    expect(next.status).toBe('won');
  });

  it('casse une brique dure en plusieurs coups', () => {
    let game = below(3);
    for (const expectedHp of [2, 1]) {
      game = step(game, STILL, 100);
      expect(game.bricks[0]?.hp).toBe(expectedHp);
      expect(game.broken).toBe(0);
      game = { ...game, ball: { x: 50, y: 47, vx: 0, vy: -40 } };
    }

    game = step(game, STILL, 100);

    expect(game.bricks).toHaveLength(0);
    expect(game.broken).toBe(1);
  });

  it.each([
    ['le dessous', { x: 50, y: 47, vx: 0, vy: -40 }, 'vy', 1],
    ['le dessus', { x: 50, y: 38, vx: 0, vy: 40 }, 'vy', -1],
    ['le flanc gauche', { x: 38, y: 42, vx: 40, vy: 0 }, 'vx', -1],
    ['le flanc droit', { x: 62, y: 42, vx: -40, vy: 0 }, 'vx', 1],
  ] as const)('rebondit sur %s', (_side, ball, axis, sign) => {
    const next = step(arena(ball, { bricks: [brick({ hp: 9, maxHp: 9 })] }), STILL, 100);

    expect(Math.sign(next.ball[axis])).toBe(sign);
  });

  it('ne casse qu’une brique par pas', () => {
    const twins = [brick({ id: 'a', x: 30 }), brick({ id: 'b', x: 30 })];

    const next = step(
      arena({ x: 40, y: 47, vx: 0, vy: -40 }, { bricks: twins, totalBricks: 2 }),
      STILL,
      100,
    );

    expect(next.broken).toBe(1);
    expect(next.bricks).toHaveLength(1);
  });

  it.each([1000, 2500, 29_000])('la balle ne traverse jamais le mur, même avec dtMs = %i', (dtMs) => {
    const wall = Array.from({ length: 5 }, (_, i) => brick({ id: `m${i}`, x: i * 20, w: 20, hp: 99, maxHp: 99 }));
    let game = arena({ x: 50, y: 60, vx: 30, vy: -50 }, { bricks: wall, totalBricks: 5 });

    while (game.status === 'playing') {
      game = step(game, STILL, dtMs);
      expect(game.ball.y).toBeGreaterThan(45);
    }

    expect(game.bricks.some((b) => b.hp < 99)).toBe(true);
  });
});

describe('fin de partie', () => {
  it('s’arrête à 30 secondes pile, même si le pas dépasse', () => {
    const game = arena({ x: 50, y: 20, vx: 0, vy: 0 });

    const next = step(game, STILL, GAME_DURATION_MS + 5000);

    expect(next.elapsedMs).toBe(GAME_DURATION_MS);
    expect(next.status).toBe('timeout');
  });

  it('reste en jeu avant 30 secondes', () => {
    const next = step(arena({}), STILL, 1000);

    expect(next.elapsedMs).toBeCloseTo(1000);
    expect(next.status).toBe('playing');
  });

  it('rend une partie finie telle quelle, ainsi qu’un pas nul ou invalide', () => {
    const over = step(arena({}), STILL, GAME_DURATION_MS);

    expect(step(over, { move: 1 }, 100)).toBe(over);
    const game = arena({});
    for (const dtMs of [0, -5, Number.NaN]) {
      expect(step(game, STILL, dtMs)).toBe(game);
    }
  });

  it('ne modifie jamais la partie reçue', () => {
    const game = arena({ x: 50, y: 47, vx: 0, vy: -40 }, { bricks: [brick()], totalBricks: 1 });
    const snapshot = structuredClone(game);

    step(game, { move: 1 }, 100);

    expect(game).toEqual(snapshot);
  });
});

describe('score de réflexes', () => {
  const scored = (overrides: Partial<Game>): number =>
    reflexScore({ ...createGame(MISSION, STRAIGHT), ...overrides });

  const steady = [1000, 2000, 3000, 4000];

  it.each([
    ['rien de cassé, rien de perdu, aucun renvoi', { broken: 0, lost: 0, returnTimes: [] }, 20],
    ['mur vide, aucune balle perdue, renvois réguliers', { broken: 31, lost: 0, returnTimes: steady }, 100],
    ['mur vide sans assez de renvois pour juger la régularité', { broken: 31, lost: 0, returnTimes: [1000] }, 80],
    ['moitié du mur', { broken: 15.5, lost: 0, returnTimes: [] }, 50],
    ['une balle perdue', { broken: 0, lost: 1, returnTimes: [] }, 16],
    ['cinq balles perdues ou plus', { broken: 0, lost: 9, returnTimes: [] }, 0],
    ['renvois un peu irréguliers', { broken: 0, lost: 5, returnTimes: [0, 800, 2000, 3000] }, 17],
    ['renvois en dents de scie', { broken: 0, lost: 5, returnTimes: [1000, 1100, 5000, 5100] }, 0],
    ['renvois au même instant', { broken: 0, lost: 5, returnTimes: [5, 5, 5] }, 0],
    ['aucune brique au départ', { totalBricks: 0, lost: 5 }, 0],
  ])('%s', (_label, overrides, expected) => {
    expect(scored({ totalBricks: 31, ...overrides })).toBe(expected);
  });

  it('reste entre 0 et 100', () => {
    for (const lost of [0, 3, 50]) {
      const score = scored({ broken: 31, lost, returnTimes: steady });

      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    }
  });
});

describe('partie complète', () => {
  /** Raquette qui suit la balle, avec un léger retard : une entrée qui ne dépend que de l'état. */
  function play(rng: Rng): Game {
    let game = createGame(MISSION, rng);
    while (game.status === 'playing') {
      const gap = game.ball.x - game.paddleX;
      game = step(game, { move: Math.abs(gap) < 1 ? 0 : Math.sign(gap) * 0.7 }, 16);
    }
    return game;
  }

  it('rejouée avec les mêmes entrées, donne exactement la même partie et le même score', () => {
    const first = play(seededRng(7));
    const second = play(seededRng(7));

    expect(second).toEqual(first);
    expect(reflexScore(second)).toBe(reflexScore(first));
  });

  it('se termine, avec un score valide et des briques cassées', () => {
    const game = play(seededRng(7));

    expect(['won', 'timeout']).toContain(game.status);
    expect(game.elapsedMs).toBeLessThanOrEqual(GAME_DURATION_MS);
    expect(game.broken).toBeGreaterThan(0);
    expect(game.returnTimes.length).toBeGreaterThan(2);
    expect(reflexScore(game)).toBeGreaterThan(20);
  });

  it('un joueur immobile marque moins qu’un joueur attentif', () => {
    let idle = createGame(MISSION, seededRng(7));
    while (idle.status === 'playing') idle = step(idle, STILL, 16);

    expect(reflexScore(idle)).toBeLessThan(reflexScore(play(seededRng(7))));
  });
});
