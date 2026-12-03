/**
 * Partie de cartes contre le croupier, et score de vigilance.
 *
 * Règles : une main compte `HAND_ROUNDS` tours. À chaque tour, le croupier tire
 * une carte de 1 à 10 et annonce sa valeur, vraie ou bluffée (toujours plus
 * haute). L'explorateur le croit ou le défie : il a juste s'il défie un bluff
 * ou croit une annonce vraie.
 *
 * L'IA, en une phrase : le croupier bluffe d'autant moins que vous le défiez
 * souvent, et un peu plus quand vous hésitez.
 */
import { randomInt, type Rng } from '../rng';

export const MIN_CARD = 1;
export const MAX_CARD = 10;
export const HAND_ROUNDS = 5;

/** Taux de bluff contre un joueur qui ne défie jamais. */
export const MAX_BLUFF = 0.6;
/** Le croupier garde toujours une part de bluff, et n'en abuse jamais. */
export const MIN_BLUFF = 0.1;
export const BLUFF_CAP = 0.7;
/** Au-delà de ce temps de réaction moyen, le joueur hésite et le croupier en profite. */
export const HESITANT_MS = 3000;
export const HESITATION_BONUS = 0.1;
/** Tours fictifs « une fois sur deux » : le croupier ne juge pas sur un seul coup. */
export const PRIOR_ROUNDS = 2;

/** Réaction notée au maximum en deçà, à zéro au-delà de `SLOW_MS`. */
export const FAST_MS = 1000;
export const SLOW_MS = 5000;
/** Part de la justesse dans le score de vigilance ; la vitesse fait le reste. */
export const ACCURACY_WEIGHT = 0.7;

/** Ce que le croupier a retenu du joueur. */
export interface DealerMemory {
  readonly rounds: number;
  readonly challenges: number;
  readonly totalReactionMs: number;
}

export const FRESH_MEMORY: DealerMemory = { rounds: 0, challenges: 0, totalReactionMs: 0 };

export interface Round {
  readonly card: number;
  readonly announced: number;
  readonly bluff: boolean;
}

export interface Decision {
  readonly challenge: boolean;
  /** Temps de réaction mesuré par l'interface, en millisecondes. */
  readonly reactionMs: number;
}

export interface RoundResult {
  readonly correct: boolean;
  readonly reactionMs: number;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** Part estimée des tours où le joueur défie, à partir de 50 % sans historique. */
export function challengeRate(memory: DealerMemory): number {
  return (memory.challenges + PRIOR_ROUNDS / 2) / (memory.rounds + PRIOR_ROUNDS);
}

/** Taux de bluff choisi par le croupier contre ce joueur. */
export function bluffRate(memory: DealerMemory): number {
  const hesitant = memory.rounds > 0 && memory.totalReactionMs / memory.rounds > HESITANT_MS;
  const rate = MAX_BLUFF * (1 - challengeRate(memory)) + (hesitant ? HESITATION_BONUS : 0);
  return clamp(rate, MIN_BLUFF, BLUFF_CAP);
}

/** Un tour : la carte, puis le bluff éventuel (impossible sur la plus haute carte). */
export function dealRound(memory: DealerMemory, rng: Rng): Round {
  const card = randomInt(rng, MIN_CARD, MAX_CARD);
  const bluff = card < MAX_CARD && rng() < bluffRate(memory);
  const announced = bluff ? randomInt(rng, card + 1, MAX_CARD) : card;
  return { card, announced, bluff };
}

export function judge(round: Round, decision: Decision): RoundResult {
  return { correct: decision.challenge === round.bluff, reactionMs: decision.reactionMs };
}

/** Le croupier note la décision du joueur pour les tours suivants. */
export function remember(memory: DealerMemory, decision: Decision): DealerMemory {
  return {
    rounds: memory.rounds + 1,
    challenges: memory.challenges + (decision.challenge ? 1 : 0),
    totalReactionMs: memory.totalReactionMs + Math.max(0, decision.reactionMs),
  };
}

/** Vitesse d'une réaction, de 1 (rapide) à 0 (lente). */
const speed = (reactionMs: number): number => clamp((SLOW_MS - reactionMs) / (SLOW_MS - FAST_MS), 0, 1);

/** Score de vigilance entier de 0 à 100 (justesse et vitesse), `null` sans aucun tour joué. */
export function vigilanceScore(results: readonly RoundResult[]): number | null {
  if (results.length === 0) return null;
  const mean = (values: number[]): number => values.reduce((total, v) => total + v, 0) / values.length;
  const accuracy = mean(results.map((r) => (r.correct ? 1 : 0)));
  const quickness = mean(results.map((r) => speed(r.reactionMs)));
  return Math.round(100 * (ACCURACY_WEIGHT * accuracy + (1 - ACCURACY_WEIGHT) * quickness));
}
