import { describe, expect, it } from 'vitest';
import { MISSION } from '../mission';
import { assessRisks, RISK_OUTCOMES, type RiskAssessment } from '../risk';
import type { Rng } from '../rng';
import { buildWheel, describeFrequencies, simulateRaids, spin } from './wheel';

const ASSESSMENTS = assessRisks(MISSION, { duration: '2h', mode: 'pied' }, 14);
const SECTORS = buildWheel(ASSESSMENTS);

/** Générateur congruentiel déterministe, pour des simulations rejouables. */
function seededRng(seed: number): Rng {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 2 ** 32;
    return state / 2 ** 32;
  };
}

const simple: RiskAssessment[] = [
  { outcome: 'coup-de-chaleur', probability: 0.2, factors: [] },
  { outcome: 'orage', probability: 0.1, factors: [] },
  { outcome: 'panne-radio', probability: 0.1, factors: [] },
  { outcome: 'rien', probability: 0.6, factors: [] },
];

describe('buildWheel', () => {
  it('donne des secteurs de somme 1, bout à bout de 0 à 1', () => {
    const total = SECTORS.reduce((sum, s) => sum + s.probability, 0);

    expect(total).toBeCloseTo(1, 10);
    expect(SECTORS[0].start).toBe(0);
    expect(SECTORS.at(-1)?.end).toBeCloseTo(1, 10);
    SECTORS.slice(1).forEach((sector, i) => expect(sector.start).toBe(SECTORS[i].end));
  });

  it('garde la taille de chaque probabilité et son libellé', () => {
    expect(buildWheel(simple).map((s) => [s.label, s.end - s.start])).toEqual([
      ['Coup de chaleur', 0.2],
      ['Orage', expect.closeTo(0.1, 10)],
      ['Panne radio', expect.closeTo(0.1, 10)],
      ['Rien à signaler', expect.closeTo(0.6, 10)],
    ]);
  });
});

describe('spin', () => {
  it.each([
    [0, 'coup-de-chaleur'],
    [0.19, 'coup-de-chaleur'],
    [0.2, 'orage'],
    [0.35, 'panne-radio'],
    [0.5, 'rien'],
    [0.999, 'rien'],
  ] as const)('un tirage de %f tombe sur %s', (draw, outcome) => {
    expect(spin(buildWheel(simple), () => draw).outcome).toBe(outcome);
  });

  it('rattrape un tirage au-delà d’une somme arrondie sous 1', () => {
    const short = buildWheel(simple.map((a) => ({ ...a, probability: a.probability - 0.001 })));

    expect(spin(short, () => 0.9999).outcome).toBe('rien');
  });
});

describe('simulateRaids', () => {
  it('compte exactement le nombre de raids demandé, 100 par défaut', () => {
    const counts = simulateRaids(SECTORS, seededRng(1));

    expect(RISK_OUTCOMES.reduce((sum, o) => sum + counts[o], 0)).toBe(100);
  });

  it('est déterministe avec un Rng fixe', () => {
    expect(simulateRaids(SECTORS, seededRng(7), 50)).toEqual(simulateRaids(SECTORS, seededRng(7), 50));
  });

  it('converge vers les probabilités sur beaucoup de raids', () => {
    const count = 20_000;
    const counts = simulateRaids(SECTORS, seededRng(42), count);

    SECTORS.forEach((sector) => expect(counts[sector.outcome] / count).toBeCloseTo(sector.probability, 1));
  });
});

describe('describeFrequencies', () => {
  it('écrit une ligne par issue, rapportée au total', () => {
    const lines = describeFrequencies({ 'coup-de-chaleur': 34, orage: 6, 'panne-radio': 2, rien: 58 });

    expect(lines).toEqual([
      'Coup de chaleur : 34 sur 100 raids comme celui-ci',
      'Orage : 6 sur 100 raids comme celui-ci',
      'Panne radio : 2 sur 100 raids comme celui-ci',
      'Rien à signaler : 58 sur 100 raids comme celui-ci',
    ]);
  });
});
