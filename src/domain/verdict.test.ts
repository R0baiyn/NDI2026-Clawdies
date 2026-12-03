import { describe, expect, it } from 'vitest';
import { MISSION, type Mission } from './mission';
import type { OutingPlan } from './risk';
import { OUTING_DURATIONS, OUTING_MODES } from './state';
import { decideRaid, MAX_REASONS } from './verdict';

const HOT_HOURS = [8, 9, 10, 11, 12];

/** Paquetage plein, bien hydraté, sans orage ; l'air vaut `hotAir` aux heures chaudes, 30 °C sinon. */
function missionWith(hotAir: number, hotHours: readonly number[] = HOT_HOURS, radio = 100): Mission {
  return {
    ...MISSION,
    forecast: MISSION.forecast.map((h) => ({ ...h, airTemp: hotHours.includes(h.hour) ? hotAir : 30, stormRisk: 0 })),
    physiology: { ...MISSION.physiology, hydration: 90 },
    pack: MISSION.pack.map((item) => ({ ...item, level: item.unit === 'ok' ? 1 : 100 })).map((item) =>
      item.id === 'radio' ? { ...item, level: radio } : item,
    ),
  };
}

const ALL_HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const SHORT: OutingPlan = { duration: '2h', mode: 'qrx16' };

describe('decideRaid', () => {
  it.each([
    ['chaleur supportable partout', missionWith(50, ALL_HOURS), 'PARTIR', 10],
    ['chaleur forte maintenant, fraîcheur à 13 h', missionWith(65), 'ATTENDRE', 13],
    ['chaleur forte toute la journée', missionWith(65, ALL_HOURS), 'RENTRER', null],
    ['chaleur extrême maintenant, même si 13 h est fraîche', missionWith(80), 'RENTRER', 13],
  ] as const)('%s à 10 h : %s, fenêtre %s', (_, mission, decision, window) => {
    const verdict = decideRaid(mission, SHORT, 10);

    expect(verdict.decision).toBe(decision);
    expect(verdict.nextWindow).toBe(window);
  });

  it.each([
    [57, 'PARTIR'],
    [58, 'RENTRER'],
    [74, 'RENTRER'],
  ] as const)('air à %i °C toute la journée : %s', (air, decision) => {
    expect(decideRaid(missionWith(air, ALL_HOURS), SHORT, 10).decision).toBe(decision);
  });

  it('la fenêtre favorable fait le tour de minuit', () => {
    const hotEvening = [20, 21, 22, 23, 0];

    expect(decideRaid(missionWith(65, hotEvening), SHORT, 22).nextWindow).toBe(1);
  });

  it.each(OUTING_DURATIONS.flatMap((duration) => OUTING_MODES.map((mode) => [duration, mode] as const)))(
    'raid %s en mode %s : jamais plus de deux raisons, jamais le risque de fond',
    (duration, mode) => {
      ALL_HOURS.forEach((hour) => {
        const { reasons } = decideRaid(MISSION, { duration, mode }, hour);

        expect(reasons.length).toBeLessThanOrEqual(MAX_REASONS);
        reasons.forEach((reason) => expect(reason).not.toContain('Risque de fond'));
      });
    },
  );

  it('les raisons sont les facteurs les plus forts, nommés par leur issue', () => {
    expect(decideRaid(MISSION, { duration: '4j', mode: 'pied' }, 14).reasons).toEqual([
      'Coup de chaleur : Eau : 6 L pour 24 L',
      'Coup de chaleur : Air à 47 °C',
    ]);
  });

  it('sans aucun danger, aucune raison', () => {
    expect(decideRaid(missionWith(30), SHORT, 10).reasons).toEqual([]);
  });

  it('radio à 18 % pour 4 jours : on ne part pas, et la radio est une raison', () => {
    const verdict = decideRaid(missionWith(30, [], 18), { duration: '4j', mode: 'qrx16' }, 6);

    expect(verdict.decision).toBe('RENTRER');
    expect(verdict.reasons).toContain('Panne radio : Radio à 18 %');
  });
});
