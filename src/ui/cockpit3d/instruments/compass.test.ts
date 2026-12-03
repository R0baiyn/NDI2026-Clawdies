import { describe, expect, it } from 'vitest';
import { instrumentProblems } from './check';
import { compass, DISTANCE_STEPS_KM, litSteps } from './compass';
import { toRadians } from './geometry';

const instrument = compass({ id: 'lastRaid', label: 'Dernier raid', position: [0, 0, 0], radius: 0.07 });
const steps = DISTANCE_STEPS_KM.map((_, index) => `step${index + 1}`);

describe('compas', () => {
  it('compte douze pièces, sans commande, et respecte le contrat', () => {
    expect(instrument.spec.parts).toHaveLength(7 + DISTANCE_STEPS_KM.length);
    expect(instrument.controls).toEqual([]);
    const values = [null, { heading: 0, distanceKm: 0 }, { heading: 359.9, distanceKm: 4.4 }, { heading: 180, distanceKm: 99 }];
    expect(instrumentProblems(instrument, values)).toEqual([]);
  });

  it('tourne la rose pour que le cap arrive en haut (rotation antihoraire de la valeur du cap)', () => {
    expect(instrument.pose({ heading: 90, distanceKm: 1 }).rose.rotation?.[2]).toBeCloseTo(toRadians(90));
    expect(instrument.pose({ heading: 0, distanceKm: 1 }).rose.rotation?.[2]).toBe(0);
    expect(instrument.pose(null).rose.rotation?.[2]).toBe(0);
  });

  it.each([
    [0, 0],
    [0.4, 0],
    [0.5, 1],
    [4.4, 3],
    [10, 5],
    [400, 5],
  ])('allume la rampe selon la distance : %s km → %s voyants', (distanceKm, lit) => {
    expect(litSteps(distanceKm)).toBe(lit);
    const pose = instrument.pose({ heading: 10, distanceKm });
    expect(steps.map((name) => pose[name].glow)).toEqual(steps.map((_, index) => (index < lit ? 1 : 0)));
  });

  it('éteint la rampe sans trajet connu', () => {
    const pose = instrument.pose(null);
    expect(steps.every((name) => pose[name].glow === 0)).toBe(true);
  });

  it('imprime la rose (lettres N E S O, un trait tous les 10°) et l’échelle en kilomètres', () => {
    const rose = instrument.spec.parts.find((part) => part.name === 'rose')?.material.face ?? [];
    expect(rose.filter((mark) => mark.kind === 'tick')).toHaveLength(36);
    expect(rose.flatMap((mark) => (mark.kind === 'text' ? [mark.text] : []))).toEqual(['N', 'E', 'S', 'O']);
    const plate = instrument.spec.parts.find((part) => part.name === 'plate')?.material.face ?? [];
    expect(plate.flatMap((mark) => (mark.kind === 'text' ? [mark.text] : []))).toEqual(['0,5', '1', '2', '5', '10', 'KM']);
  });

  it('dit le cap, le point cardinal et la distance', () => {
    expect(instrument.describe({ heading: 93, distanceKm: 4.43 })).toBe('Dernier raid : cap 93° est, à 4,4 km.');
    expect(instrument.describe(null)).toBe('Dernier raid : aucun trajet connu.');
  });
});
