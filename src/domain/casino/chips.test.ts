import { describe, expect, it } from 'vitest';
import { MISSION } from '../mission';
import { CHIP_KINDS, CHIP_LABELS, earnForTask, placeBet, settleBet, startingChips } from './chips';

describe('startingChips', () => {
  it('compte la marge au-dessus de la réserve, un jeton par 5 points', () => {
    expect(startingChips(MISSION.gauges)).toEqual({ eau: 3, energie: 6 });
  });

  it('ne donne aucun jeton sous la réserve', () => {
    expect(startingChips({ energy: 10, water: 40, shelter: 50 })).toEqual({ eau: 0, energie: 0 });
  });
});

describe('earnForTask', () => {
  it('rapporte un jeton de chaque sorte par tâche faite', () => {
    expect(earnForTask({ eau: 3, energie: 0 })).toEqual({ eau: 4, energie: 1 });
  });
});

describe('placeBet', () => {
  const stack = { eau: 3, energie: 6 };

  it('retire la mise de la bonne pile', () => {
    expect(placeBet(stack, { kind: 'energie', amount: 4 })).toEqual({ eau: 3, energie: 2 });
  });

  it.each([
    ['plus que la pile', 4],
    ['zéro', 0],
    ['négative', -1],
    ['non entière', 1.5],
  ])('refuse une mise %s', (_, amount) => {
    expect(placeBet(stack, { kind: 'eau', amount })).toBeNull();
  });
});

describe('settleBet', () => {
  const afterBet = { eau: 1, energie: 6 };
  const bet = { kind: 'eau', amount: 2 } as const;

  it.each([
    [true, { eau: 5, energie: 6 }],
    [false, afterBet],
  ])('gagné = %s', (won, expected) => {
    expect(settleBet(afterBet, bet, won)).toEqual(expected);
  });
});

describe('CHIP_LABELS', () => {
  it('nomme chaque sorte de jeton sans symbole d’argent', () => {
    CHIP_KINDS.forEach((kind) => expect(CHIP_LABELS[kind]).toMatch(/^[A-ZÉ][a-zé]+$/));
  });
});
