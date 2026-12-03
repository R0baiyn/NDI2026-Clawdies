import { describe, expect, it } from 'vitest';
import type { Rng } from '../rng';
import {
  BLUFF_CAP,
  bluffRate,
  challengeRate,
  dealRound,
  type Decision,
  type DealerMemory,
  FRESH_MEMORY,
  HAND_ROUNDS,
  judge,
  MAX_BLUFF,
  MAX_CARD,
  MIN_BLUFF,
  remember,
  vigilanceScore,
} from './dealer';

/** Rejoue une suite de tirages fixée. */
function sequence(...draws: number[]): Rng {
  let i = 0;
  return () => draws[i++ % draws.length];
}

function playerWho(decision: Decision, rounds = 20): DealerMemory {
  return Array.from({ length: rounds }).reduce<DealerMemory>((memory) => remember(memory, decision), FRESH_MEMORY);
}

const ALWAYS_CHALLENGES = playerWho({ challenge: true, reactionMs: 1000 });
const NEVER_CHALLENGES = playerWho({ challenge: false, reactionMs: 1000 });
const HESITANT_BELIEVER = playerWho({ challenge: false, reactionMs: 6000 });

describe('challengeRate', () => {
  it.each([
    ['sans historique', FRESH_MEMORY, 0.5],
    ['joueur qui défie toujours', ALWAYS_CHALLENGES, 21 / 22],
    ['joueur qui croit toujours', NEVER_CHALLENGES, 1 / 22],
  ] as const)('%s : %f', (_, memory, rate) => {
    expect(challengeRate(memory)).toBeCloseTo(rate, 10);
  });
});

describe('bluffRate (adversaire adaptatif)', () => {
  it('bluffe moins contre un joueur qui défie toujours que contre un joueur qui croit tout', () => {
    expect(bluffRate(ALWAYS_CHALLENGES)).toBeLessThan(bluffRate(FRESH_MEMORY));
    expect(bluffRate(FRESH_MEMORY)).toBeLessThan(bluffRate(NEVER_CHALLENGES));
  });

  it('commence à mi-chemin, sans historique', () => {
    expect(bluffRate(FRESH_MEMORY)).toBeCloseTo(MAX_BLUFF / 2, 10);
  });

  it('bluffe davantage contre un joueur qui hésite', () => {
    expect(bluffRate(HESITANT_BELIEVER)).toBeGreaterThan(bluffRate(NEVER_CHALLENGES));
  });

  it.each([ALWAYS_CHALLENGES, NEVER_CHALLENGES, HESITANT_BELIEVER, FRESH_MEMORY])('reste entre les bornes', (memory) => {
    expect(bluffRate(memory)).toBeGreaterThanOrEqual(MIN_BLUFF);
    expect(bluffRate(memory)).toBeLessThanOrEqual(BLUFF_CAP);
  });

  it('fait bluffer réellement moins souvent sur une longue partie', () => {
    // Tirages régulièrement espacés dans [0, 1) : chaque taux est échantillonné sans biais.
    const evenDraws = Array.from({ length: 997 }, (_, i) => i / 997);
    const bluffs = (memory: DealerMemory): number => {
      const rng = sequence(...evenDraws);
      return Array.from({ length: 2000 }, () => dealRound(memory, rng)).filter((r) => r.bluff).length;
    };

    expect(bluffs(ALWAYS_CHALLENGES)).toBeLessThan(bluffs(NEVER_CHALLENGES) / 2);
  });
});

describe('dealRound', () => {
  it('annonce la vraie carte quand le croupier ne bluffe pas', () => {
    expect(dealRound(FRESH_MEMORY, sequence(0.35, 0.99))).toEqual({ card: 4, announced: 4, bluff: false });
  });

  it('annonce une carte plus haute quand il bluffe', () => {
    expect(dealRound(FRESH_MEMORY, sequence(0.35, 0, 0.99))).toEqual({ card: 4, announced: MAX_CARD, bluff: true });
  });

  it('ne peut pas bluffer sur la plus haute carte', () => {
    expect(dealRound(NEVER_CHALLENGES, sequence(0.99, 0))).toEqual({ card: MAX_CARD, announced: MAX_CARD, bluff: false });
  });

  it('est déterministe avec un Rng fixe', () => {
    const play = () => Array.from({ length: HAND_ROUNDS }, () => dealRound(FRESH_MEMORY, sequence(0.1, 0.7, 0.2, 0.05, 0.5)));

    expect(play()).toEqual(play());
  });
});

describe('judge', () => {
  const truth = { card: 6, announced: 6, bluff: false };
  const bluff = { card: 3, announced: 8, bluff: true };

  it.each([
    ['défier un bluff', bluff, true, true],
    ['croire un bluff', bluff, false, false],
    ['croire une annonce vraie', truth, false, true],
    ['défier une annonce vraie', truth, true, false],
  ] as const)('%s : juste = %s', (_, round, challenge, correct) => {
    expect(judge(round, { challenge, reactionMs: 1200 })).toEqual({ correct, reactionMs: 1200 });
  });
});

describe('remember', () => {
  it('compte les tours, les défis et le temps de réaction (jamais négatif)', () => {
    const memory = remember(remember(FRESH_MEMORY, { challenge: true, reactionMs: 2000 }), { challenge: false, reactionMs: -5 });

    expect(memory).toEqual({ rounds: 2, challenges: 1, totalReactionMs: 2000 });
  });
});

describe('vigilanceScore', () => {
  it('vaut null sans aucun tour joué', () => {
    expect(vigilanceScore([])).toBeNull();
  });

  it.each([
    ['tout juste et rapide', true, 500, 100],
    ['tout juste et lent', true, 9000, 70],
    ['tout faux et rapide', false, 1000, 30],
    ['tout faux et lent', false, 5000, 0],
    ['tout juste, à mi-vitesse', true, 3000, 85],
  ] as const)('%s : %i', (_, correct, reactionMs, score) => {
    expect(vigilanceScore([{ correct, reactionMs }, { correct, reactionMs }])).toBe(score);
  });

  it('mélange justesse et vitesse et reste un entier de 0 à 100', () => {
    const score = vigilanceScore([
      { correct: true, reactionMs: 1500 },
      { correct: false, reactionMs: 4200 },
      { correct: true, reactionMs: 800 },
    ]);

    expect(Number.isInteger(score)).toBe(true);
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });
});
