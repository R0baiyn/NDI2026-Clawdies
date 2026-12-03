/**
 * Modèle de risque d'un raid (composante IA du défi CGI) : additif et
 * explicable. Chaque issue dangereuse a une probabilité égale à la somme de
 * ses facteurs, chacun nommé et chiffré ; « rien à signaler » prend le reste.
 */
import type { Mission, PackItemId } from './mission';
import type { OutingDuration, OutingMode } from './state';

export interface OutingPlan {
  readonly duration: OutingDuration;
  readonly mode: OutingMode;
}

export const RISK_OUTCOMES = ['coup-de-chaleur', 'orage', 'panne-radio', 'rien'] as const;
export type RiskOutcome = (typeof RISK_OUTCOMES)[number];

export const RISK_OUTCOME_LABELS: Readonly<Record<RiskOutcome, string>> = {
  'coup-de-chaleur': 'Coup de chaleur',
  orage: 'Orage',
  'panne-radio': 'Panne radio',
  rien: 'Rien à signaler',
};

export interface RiskFactor {
  /** Ce qui fait monter le risque, en quelques mots. */
  readonly label: string;
  /** Part de probabilité apportée, entre 0 et 1. */
  readonly weight: number;
}

export interface RiskAssessment {
  readonly outcome: RiskOutcome;
  readonly probability: number;
  readonly factors: readonly RiskFactor[];
}

export const OUTING_HOURS: Readonly<Record<OutingDuration, number>> = {
  '2h': 2,
  'demi-journee': 6,
  '4j': 96,
};

export const OUTING_LABELS: Readonly<Record<OutingDuration, string>> = {
  '2h': '2 heures',
  'demi-journee': '6 heures',
  '4j': '4 jours',
};

/** Besoins d'un raid, par jour de 24 h. */
export const WATER_LITRES_PER_DAY = 6;
export const RADIO_PERCENT_PER_DAY = 20;
export const BATTERY_PERCENT_PER_DAY = 15;
/** Eau portée en plus par le robot mule QrX16. */
export const MULE_WATER_LITRES = 20;

/** Risque présent quoi qu'on fasse, pour chaque issue dangereuse. */
export const BASE_RISK = 0.01;
export const BASE_RISK_LABEL = 'Risque de fond';
/** Au-delà de cette température de l'air, le coup de chaleur monte par degré. */
export const HEAT_AIR_THRESHOLD = 35;
export const HEAT_RISK_PER_DEGREE = 0.012;
/** Sous cette hydratation, le coup de chaleur monte par point manquant. */
export const HYDRATION_THRESHOLD = 80;
export const HEAT_RISK_PER_HYDRATION_POINT = 0.005;
export const NO_SCARF_RISK = 0.05;
export const ON_FOOT_RISK = 0.03;
/** Poids d'un manque total d'eau, de radio ou de batterie. */
export const WATER_SHORTFALL_RISK = 0.3;
export const RADIO_SHORTFALL_RISK = 0.4;
export const BATTERY_SHORTFALL_RISK = 0.2;
/** Part du risque d'orage prévu (en %) qui devient un risque pour le raid. */
export const STORM_EXPOSURE = 0.3;
/** Plafond de la somme des issues dangereuses. */
export const MAX_HAZARD = 0.95;

const DAY_HOURS = 24;

export function packLevel(mission: Mission, id: PackItemId): number {
  return mission.pack.find((item) => item.id === id)?.level ?? 0;
}

function perDay(plan: OutingPlan, amountPerDay: number): number {
  return Math.ceil((OUTING_HOURS[plan.duration] * amountPerDay) / DAY_HOURS);
}

export const waterNeeded = (plan: OutingPlan): number => perDay(plan, WATER_LITRES_PER_DAY);
export const radioNeeded = (plan: OutingPlan): number => perDay(plan, RADIO_PERCENT_PER_DAY);
export const batteryNeeded = (plan: OutingPlan): number => perDay(plan, BATTERY_PERCENT_PER_DAY);

export function waterAvailable(mission: Mission, plan: OutingPlan): number {
  return packLevel(mission, 'eau') + (plan.mode === 'qrx16' ? MULE_WATER_LITRES : 0);
}

/** Part manquante, de 0 (assez) à 1 (rien). */
function shortfall(available: number, needed: number): number {
  return Math.min(1, Math.max(0, 1 - available / needed));
}

/** Nombre écrit à la française : virgule décimale. */
export const frNumber = (value: number): string => String(value).replace('.', ',');

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

/** Prévisions des heures couvertes par le raid, depuis l'heure de départ (au plus 24). */
function windowForecast(mission: Mission, plan: OutingPlan, hour: number) {
  const span = Math.min(DAY_HOURS, OUTING_HOURS[plan.duration]);
  return Array.from({ length: span }, (_, offset) => mission.forecast[(hour + offset) % DAY_HOURS]);
}

function factor(label: string, weight: number): RiskFactor[] {
  return weight > 0 ? [{ label, weight: round3(weight) }] : [];
}

function hazardFactors(mission: Mission, plan: OutingPlan, hour: number): Record<RiskOutcome, RiskFactor[]> {
  const forecast = windowForecast(mission, plan, hour);
  const maxAir = Math.max(...forecast.map((h) => h.airTemp));
  const maxStorm = Math.max(...forecast.map((h) => h.stormRisk));
  const { hydration } = mission.physiology;
  const water = waterAvailable(mission, plan);
  const radio = packLevel(mission, 'radio');
  const battery = packLevel(mission, 'batterie');
  const base = factor(BASE_RISK_LABEL, BASE_RISK);
  return {
    'coup-de-chaleur': [
      ...base,
      ...factor(`Air à ${frNumber(maxAir)} °C`, (maxAir - HEAT_AIR_THRESHOLD) * HEAT_RISK_PER_DEGREE),
      ...factor(`Hydratation à ${hydration} %`, (HYDRATION_THRESHOLD - hydration) * HEAT_RISK_PER_HYDRATION_POINT),
      ...factor('Pas de foulard', packLevel(mission, 'foulard') > 0 ? 0 : NO_SCARF_RISK),
      ...factor('Raid à pied', plan.mode === 'pied' ? ON_FOOT_RISK : 0),
      ...factor(`Eau : ${water} L pour ${waterNeeded(plan)} L`, shortfall(water, waterNeeded(plan)) * WATER_SHORTFALL_RISK),
    ],
    orage: [...base, ...factor(`Orage prévu à ${maxStorm} %`, (maxStorm / 100) * STORM_EXPOSURE)],
    'panne-radio': [
      ...base,
      ...factor(`Radio à ${radio} %`, shortfall(radio, radioNeeded(plan)) * RADIO_SHORTFALL_RISK),
      ...factor(`Batterie à ${battery} %`, shortfall(battery, batteryNeeded(plan)) * BATTERY_SHORTFALL_RISK),
    ],
    rien: [],
  };
}

const sum = (factors: readonly RiskFactor[]): number => factors.reduce((total, f) => total + f.weight, 0);

/**
 * Probabilité de chaque issue d'un raid qui part à `hour` (0 à 23), dans
 * l'ordre de `RISK_OUTCOMES`. La somme vaut 1 ; si les dangers dépassent
 * `MAX_HAZARD`, leurs probabilités sont réduites dans la même proportion.
 */
export function assessRisks(mission: Mission, plan: OutingPlan, hour: number): RiskAssessment[] {
  const factors = hazardFactors(mission, plan, hour);
  const hazards = RISK_OUTCOMES.filter((outcome) => outcome !== 'rien');
  const rawTotal = hazards.reduce((total, outcome) => total + sum(factors[outcome]), 0);
  const scale = rawTotal > MAX_HAZARD ? MAX_HAZARD / rawTotal : 1;
  const assessments = hazards.map((outcome) => ({
    outcome,
    probability: sum(factors[outcome]) * scale,
    factors: factors[outcome],
  }));
  const hazardTotal = assessments.reduce((total, a) => total + a.probability, 0);
  return [...assessments, { outcome: 'rien', probability: 1 - hazardTotal, factors: [] }];
}

/** Probabilité totale d'un incident : tout sauf « rien à signaler ». */
export function hazardProbability(assessments: readonly RiskAssessment[]): number {
  return assessments.filter((a) => a.outcome !== 'rien').reduce((total, a) => total + a.probability, 0);
}
