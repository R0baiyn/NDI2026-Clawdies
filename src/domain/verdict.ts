/**
 * Verdict de raid : « est-ce que je pars ? ». Lit le modèle de risque à
 * l'heure demandée et dans les 23 heures suivantes.
 */
import type { Mission } from './mission';
import {
  assessRisks,
  BASE_RISK_LABEL,
  hazardProbability,
  RISK_OUTCOME_LABELS,
  type OutingPlan,
} from './risk';

export const RAID_DECISIONS = ['PARTIR', 'ATTENDRE', 'RENTRER'] as const;
export type RaidDecision = (typeof RAID_DECISIONS)[number];

/** Probabilité d'incident jusqu'à laquelle on part. */
export const GO_MAX_RISK = 0.3;
/** Probabilité d'incident à partir de laquelle on rentre sans attendre. */
export const RETURN_MIN_RISK = 0.5;
export const MAX_REASONS = 2;

export interface RaidVerdict {
  readonly decision: RaidDecision;
  /** Probabilité d'un incident pendant le raid, entre 0 et 1. */
  readonly risk: number;
  /** Les raisons les plus fortes, deux au plus. */
  readonly reasons: readonly string[];
  /** Prochaine heure (0 à 23) où partir est favorable, ou `null` si aucune dans les 24 h. */
  readonly nextWindow: number | null;
}

const riskAt = (mission: Mission, plan: OutingPlan, hour: number): number =>
  hazardProbability(assessRisks(mission, plan, hour));

function nextWindow(mission: Mission, plan: OutingPlan, hour: number): number | null {
  for (let offset = 0; offset < 24; offset++) {
    const candidate = (hour + offset) % 24;
    if (riskAt(mission, plan, candidate) <= GO_MAX_RISK) return candidate;
  }
  return null;
}

function strongestReasons(mission: Mission, plan: OutingPlan, hour: number): string[] {
  return assessRisks(mission, plan, hour)
    .flatMap((a) => a.factors.map((f) => ({ ...f, text: `${RISK_OUTCOME_LABELS[a.outcome]} : ${f.label}` })))
    .filter((f) => f.label !== BASE_RISK_LABEL)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, MAX_REASONS)
    .map((f) => f.text);
}

function decide(risk: number, window: number | null): RaidDecision {
  if (risk <= GO_MAX_RISK) return 'PARTIR';
  return risk >= RETURN_MIN_RISK || window === null ? 'RENTRER' : 'ATTENDRE';
}

/** Verdict pour un raid qui partirait à `hour` (0 à 23). */
export function decideRaid(mission: Mission, plan: OutingPlan, hour: number): RaidVerdict {
  const risk = riskAt(mission, plan, hour);
  const window = nextWindow(mission, plan, hour);
  return {
    decision: decide(risk, window),
    risk,
    reasons: strongestReasons(mission, plan, hour),
    nextWindow: window,
  };
}
