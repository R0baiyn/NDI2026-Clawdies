/**
 * Jetons de la table : ce sont les marges d'eau et d'énergie du camp, au-dessus
 * d'une réserve intouchable. Ils se gagnent en faisant les tâches et se misent
 * sur la table. Aucune monnaie, rien ne s'achète.
 */
import type { CampGauges } from '../mission';

export const CHIP_KINDS = ['eau', 'energie'] as const;
export type ChipKind = (typeof CHIP_KINDS)[number];
export type ChipStack = Readonly<Record<ChipKind, number>>;

export const CHIP_LABELS: Readonly<Record<ChipKind, string>> = { eau: 'Eau', energie: 'Énergie' };

/** Part de chaque jauge du camp gardée en réserve : seule la marge au-dessus se mise. */
export const RESERVE_PERCENT = 40;
/** Un jeton vaut ces points de marge. */
export const PERCENT_PER_CHIP = 5;
/** Jetons gagnés de chaque sorte par tâche faite. */
export const TASK_REWARD = 1;
/** Une mise gagnante rend la mise et autant en plus. */
export const WIN_MULTIPLIER = 2;

export interface Bet {
  readonly kind: ChipKind;
  readonly amount: number;
}

const margin = (percent: number): number => Math.max(0, Math.floor((percent - RESERVE_PERCENT) / PERCENT_PER_CHIP));

/** Jetons de départ d'après les jauges d'eau et d'énergie du camp. */
export function startingChips(gauges: CampGauges): ChipStack {
  return { eau: margin(gauges.water), energie: margin(gauges.energy) };
}

/** Une tâche faite rapporte des jetons de chaque sorte. */
export function earnForTask(stack: ChipStack): ChipStack {
  return { eau: stack.eau + TASK_REWARD, energie: stack.energie + TASK_REWARD };
}

/** Retire la mise de la pile ; `null` si elle n'est pas un entier positif couvert par la pile. */
export function placeBet(stack: ChipStack, bet: Bet): ChipStack | null {
  if (!Number.isInteger(bet.amount) || bet.amount <= 0 || bet.amount > stack[bet.kind]) return null;
  return { ...stack, [bet.kind]: stack[bet.kind] - bet.amount };
}

/** Après le coup : une mise gagnante revient multipliée, une perdue reste sur la table. */
export function settleBet(stack: ChipStack, bet: Bet, won: boolean): ChipStack {
  return won ? { ...stack, [bet.kind]: stack[bet.kind] + bet.amount * WIN_MULTIPLIER } : stack;
}
