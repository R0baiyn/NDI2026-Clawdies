/**
 * Roulette des risques : chaque secteur a la taille de la probabilité calculée
 * par `assessRisks`. La relancer, ou simuler cent raids, rend le risque tangible.
 */
import { RISK_OUTCOME_LABELS, RISK_OUTCOMES, type RiskAssessment, type RiskOutcome } from '../risk';
import type { Rng } from '../rng';

export interface WheelSector {
  readonly outcome: RiskOutcome;
  readonly label: string;
  readonly probability: number;
  /** Bornes du secteur sur la roue, entre 0 et 1 (début inclus, fin exclue). */
  readonly start: number;
  readonly end: number;
}

/** Nombre de raids simulés par défaut pour l'écran des fréquences. */
export const DEFAULT_RAID_COUNT = 100;

/** Secteurs dans l'ordre des évaluations, bout à bout de 0 à 1. */
export function buildWheel(assessments: readonly RiskAssessment[]): WheelSector[] {
  let start = 0;
  return assessments.map(({ outcome, probability }) => {
    const sector = { outcome, label: RISK_OUTCOME_LABELS[outcome], probability, start, end: start + probability };
    start = sector.end;
    return sector;
  });
}

/** Issue d'un lancer : le secteur où tombe le tirage du `Rng`. */
export function spin(sectors: readonly WheelSector[], rng: Rng): WheelSector {
  const draw = rng();
  // Le dernier secteur rattrape les arrondis qui laisseraient `end` un peu sous 1.
  return sectors.find((sector) => draw < sector.end) ?? sectors[sectors.length - 1];
}

/** Nombre d'occurrences de chaque issue sur `count` raids simulés. */
export function simulateRaids(sectors: readonly WheelSector[], rng: Rng, count = DEFAULT_RAID_COUNT): Record<RiskOutcome, number> {
  const counts = Object.fromEntries(RISK_OUTCOMES.map((outcome) => [outcome, 0])) as Record<RiskOutcome, number>;
  for (let raid = 0; raid < count; raid++) {
    counts[spin(sectors, rng).outcome]++;
  }
  return counts;
}

/** Lignes lisibles : « Coup de chaleur : 34 sur 100 raids comme celui-ci ». */
export function describeFrequencies(counts: Readonly<Record<RiskOutcome, number>>): string[] {
  const total = RISK_OUTCOMES.reduce((sum, outcome) => sum + counts[outcome], 0);
  return RISK_OUTCOMES.map((outcome) => `${RISK_OUTCOME_LABELS[outcome]} : ${counts[outcome]} sur ${total} raids comme celui-ci`);
}
