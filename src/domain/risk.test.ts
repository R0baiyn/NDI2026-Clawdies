import { describe, expect, it } from 'vitest';
import { MISSION, type HourlyForecast, type Mission, type PackItemId } from './mission';
import {
  assessRisks,
  BASE_RISK,
  BASE_RISK_LABEL,
  hazardProbability,
  MAX_HAZARD,
  NO_SCARF_RISK,
  ON_FOOT_RISK,
  RISK_OUTCOMES,
  waterAvailable,
  waterNeeded,
  radioNeeded,
  batteryNeeded,
  packLevel,
  frNumber,
  type OutingPlan,
  type RiskOutcome,
} from './risk';
import { OUTING_DURATIONS, OUTING_MODES } from './state';

/** Mission au ciel uniforme : mêmes prévisions à toute heure. */
function calmMission(weather: Partial<HourlyForecast> = {}, levels: Partial<Record<PackItemId, number>> = {}): Mission {
  return {
    ...MISSION,
    forecast: MISSION.forecast.map((h) => ({ ...h, airTemp: 30, stormRisk: 0, ...weather })),
    physiology: { ...MISSION.physiology, hydration: 90 },
    pack: MISSION.pack.map((item) => ({ ...item, level: levels[item.id] ?? (item.unit === 'ok' ? 1 : 100) })),
  };
}

const SHORT: OutingPlan = { duration: '2h', mode: 'qrx16' };

function probabilityOf(mission: Mission, plan: OutingPlan, outcome: RiskOutcome, hour = 10): number {
  return assessRisks(mission, plan, hour).find((a) => a.outcome === outcome)?.probability ?? Number.NaN;
}

function labelsOf(mission: Mission, plan: OutingPlan, outcome: RiskOutcome): string[] {
  return (assessRisks(mission, plan, 10).find((a) => a.outcome === outcome)?.factors ?? []).map((f) => f.label);
}

const ALL_PLANS = OUTING_DURATIONS.flatMap((duration) => OUTING_MODES.map((mode) => ({ duration, mode })));
const HOURS = [0, 6, 14, 17, 23];

describe('assessRisks', () => {
  it.each(ALL_PLANS.flatMap((plan) => HOURS.map((hour) => [plan.duration, plan.mode, hour] as const)))(
    'raid %s en mode %s à %i h : les probabilités font 1',
    (duration, mode, hour) => {
      const assessments = assessRisks(MISSION, { duration, mode }, hour);

      expect(assessments.map((a) => a.outcome)).toEqual([...RISK_OUTCOMES]);
      expect(assessments.reduce((total, a) => total + a.probability, 0)).toBeCloseTo(1, 10);
      assessments.forEach((a) => expect(a.probability).toBeGreaterThanOrEqual(0));
    },
  );

  it('chaque probabilité de danger est la somme de ses facteurs', () => {
    assessRisks(MISSION, { duration: '2h', mode: 'pied' }, 14)
      .filter((a) => a.outcome !== 'rien')
      .forEach((a) => expect(a.factors.reduce((t, f) => t + f.weight, 0)).toBeCloseTo(a.probability, 2));
  });

  it('un ciel calme et un paquetage plein ne laissent que le risque de fond', () => {
    const assessments = assessRisks(calmMission(), SHORT, 10);

    expect(hazardProbability(assessments)).toBeCloseTo(3 * BASE_RISK, 10);
    expect(assessments[0]?.factors).toEqual([{ label: BASE_RISK_LABEL, weight: BASE_RISK }]);
  });

  it.each([
    [35, 0],
    [36, 0.012],
    [47, 0.144],
  ])('air à %i °C : le coup de chaleur monte de %f', (airTemp, rise) => {
    expect(probabilityOf(calmMission({ airTemp }), SHORT, 'coup-de-chaleur')).toBeCloseTo(BASE_RISK + rise, 10);
  });

  it.each([
    [80, 0],
    [70, 0.05],
  ])('hydratation à %i %% : le coup de chaleur monte de %f', (hydration, rise) => {
    const mission = { ...calmMission(), physiology: { ...MISSION.physiology, hydration } };

    expect(probabilityOf(mission, SHORT, 'coup-de-chaleur')).toBeCloseTo(BASE_RISK + rise, 10);
  });

  it.each([
    ['sans foulard', calmMission({}, { foulard: 0 }), SHORT, NO_SCARF_RISK, 'Pas de foulard'],
    ['à pied', calmMission(), { duration: '2h', mode: 'pied' } as OutingPlan, ON_FOOT_RISK, 'Raid à pied'],
    ['avec moitié de l’eau', calmMission({}, { eau: 12 }), { duration: '4j', mode: 'pied' } as OutingPlan, 0.03 + 0.15, 'Eau : 12 L pour 24 L'],
  ])('%s : le coup de chaleur monte et le dit', (_, mission, plan, rise, label) => {
    expect(probabilityOf(mission, plan, 'coup-de-chaleur')).toBeCloseTo(BASE_RISK + rise, 10);
    expect(labelsOf(mission, plan, 'coup-de-chaleur')).toContain(label);
  });

  it.each([
    [0, 0],
    [40, 0.12],
    [100, 0.3],
  ])("orage prévu à %i %% : l'orage monte de %f", (stormRisk, rise) => {
    expect(probabilityOf(calmMission({ stormRisk }), SHORT, 'orage')).toBeCloseTo(BASE_RISK + rise, 10);
  });

  it("l'orage ne compte que s'il tombe pendant le raid", () => {
    const mission = { ...calmMission(), forecast: calmMission().forecast.map((h) => (h.hour === 17 ? { ...h, stormRisk: 100 } : h)) };

    expect(probabilityOf(mission, SHORT, 'orage', 10)).toBeCloseTo(BASE_RISK, 10);
    expect(probabilityOf(mission, SHORT, 'orage', 16)).toBeCloseTo(BASE_RISK + 0.3, 10);
    expect(probabilityOf(mission, { duration: '4j', mode: 'qrx16' }, 'orage', 18)).toBeCloseTo(BASE_RISK + 0.3, 10);
  });

  it.each([
    [80, 0],
    [40, 0.2],
    [0, 0.4],
  ])('radio à %i %% pour 4 jours : la panne radio monte de %f', (radio, rise) => {
    expect(probabilityOf(calmMission({}, { radio }), { duration: '4j', mode: 'qrx16' }, 'panne-radio')).toBeCloseTo(BASE_RISK + rise, 10);
  });

  it('batterie à 30 % pour 4 jours : la panne radio monte de moitié du poids batterie', () => {
    expect(probabilityOf(calmMission({}, { batterie: 30 }), { duration: '4j', mode: 'qrx16' }, 'panne-radio')).toBeCloseTo(BASE_RISK + 0.1, 10);
  });

  it('les dangers sont plafonnés et la somme reste 1', () => {
    const mission = { ...calmMission({ airTemp: 60, stormRisk: 100 }, { eau: 0, radio: 0, batterie: 0, foulard: 0 }), physiology: { ...MISSION.physiology, hydration: 0 } };
    const assessments = assessRisks(mission, { duration: '4j', mode: 'pied' }, 0);

    expect(hazardProbability(assessments)).toBeCloseTo(MAX_HAZARD, 10);
    expect(assessments.at(-1)?.probability).toBeCloseTo(1 - MAX_HAZARD, 10);
  });
});

describe('besoins du raid', () => {
  it.each([
    ['2h', 1, 2, 2],
    ['demi-journee', 2, 5, 4],
    ['4j', 24, 80, 60],
  ] as const)('raid %s : %i L d’eau, %i %% de radio, %i %% de batterie', (duration, water, radio, battery) => {
    const plan: OutingPlan = { duration, mode: 'pied' };

    expect([waterNeeded(plan), radioNeeded(plan), batteryNeeded(plan)]).toEqual([water, radio, battery]);
  });

  it('QrX16 porte 20 L de plus', () => {
    expect(waterAvailable(MISSION, { duration: '2h', mode: 'pied' })).toBe(6);
    expect(waterAvailable(MISSION, { duration: '2h', mode: 'qrx16' })).toBe(26);
  });

  it('un équipement absent du paquetage compte pour 0', () => {
    expect(packLevel({ ...MISSION, pack: [] }, 'radio')).toBe(0);
  });
});

describe('frNumber', () => {
  it.each([
    [41.9, '41,9'],
    [47, '47'],
  ])('%f s’écrit %s', (value, text) => {
    expect(frNumber(value)).toBe(text);
  });
});
